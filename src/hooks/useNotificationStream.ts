import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import { NotificationPreferences, SmartNotificationItem } from '../types/onnorokom';

interface UseNotificationStreamOptions {
  enabled: boolean;
  token: string;
  onNewNotification?: (item: SmartNotificationItem) => void;
}

export function playNotificationChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 350);
  } catch {
    // Audio playback may be restricted prior to user interaction
  }
}

export function useNotificationStream({
  enabled,
  token,
  onNewNotification,
}: UseNotificationStreamOptions) {
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [latestNotifications, setLatestNotifications] = useState<SmartNotificationItem[]>([]);
  const [connected, setConnected] = useState<boolean>(false);
  const prefsRef = useRef<NotificationPreferences>({
    desktopSound: false,
    muteLowPriority: false,
    disabledTypes: [],
    emailDigest: false,
    updatedAt: '',
  });
  const onNewRef = useRef(onNewNotification);
  onNewRef.current = onNewNotification;

  const refreshPrefs = useCallback(async () => {
    if (!enabled) return;
    try {
      const res = await apiRequest<{ preferences?: NotificationPreferences }>(
        '/api/notifications/preferences',
        { token: token || undefined },
      );
      if (res.preferences) {
        prefsRef.current = res.preferences;
      }
    } catch {
      // Ignore preference fetch failures
    }
  }, [enabled, token]);

  const refreshUnread = useCallback(async () => {
    if (!enabled) return;
    try {
      const res = await apiRequest<{
        notifications: SmartNotificationItem[];
        unreadCount?: number;
      }>('/api/notifications?limit=10', { token: token || undefined });
      const items = Array.isArray(res.notifications) ? res.notifications : [];
      setLatestNotifications(items.slice(0, 6));
      if (typeof res.unreadCount === 'number') {
        setUnreadCount(res.unreadCount);
      } else {
        setUnreadCount(items.filter((n) => !n.isRead && !n.is_read).length);
      }
    } catch {
      // Silent retry on next cycle
    }
  }, [enabled, token]);

  useEffect(() => {
    if (!enabled) {
      setUnreadCount(0);
      setLatestNotifications([]);
      setConnected(false);
      return;
    }

    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let abortCtrl: AbortController | null = null;
    let backoffMs = 2000;

    void refreshUnread();
    void refreshPrefs();

    const startStream = async () => {
      if (cancelled) return;
      abortCtrl = new AbortController();

      try {
        const headers: Record<string, string> = {
          Accept: 'text/event-stream',
        };
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }

        const resp = await fetch('/api/notifications/stream', {
          method: 'GET',
          headers,
          credentials: 'include',
          signal: abortCtrl.signal,
        });

        if (!resp.ok || !resp.body) {
          throw new Error(`Stream unavailable (${resp.status})`);
        }

        setConnected(true);
        backoffMs = 2000;

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            if (!frame.trim() || frame.startsWith(':')) continue;
            let eventName = 'message';
            const dataLines: string[] = [];

            for (const line of frame.split('\n')) {
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trim());
              }
            }

            if (dataLines.length === 0) continue;
            try {
              const payload = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
              if (eventName === 'connected' || eventName === 'unread_sync') {
                if (typeof payload.unreadCount === 'number') {
                  setUnreadCount(payload.unreadCount);
                }
              } else if (eventName === 'notification') {
                const notif = payload.notification as SmartNotificationItem | undefined;
                if (notif && typeof notif.id === 'number') {
                  setLatestNotifications((prev) => [
                    notif,
                    ...prev.filter((item) => item.id !== notif.id),
                  ].slice(0, 6));
                  if (!notif.isRead) {
                    setUnreadCount((c) => c + 1);
                  }
                  const prefs = prefsRef.current;
                  const mutedByPriority = prefs.muteLowPriority && notif.priority === 'Normal';
                  if (prefs.desktopSound && !mutedByPriority) {
                    playNotificationChime();
                    if (
                      typeof window !== 'undefined' &&
                      'Notification' in window &&
                      window.Notification.permission === 'granted'
                    ) {
                      try {
                        new window.Notification(notif.title, {
                          body: notif.body.slice(0, 140),
                        });
                      } catch {
                        // Ignore browser popup restriction
                      }
                    }
                  }
                  onNewRef.current?.(notif);
                }
              }
            } catch {
              // Ignore malformed SSE payload chunk
            }
          }
        }
      } catch {
        // Stream disconnected or aborted
      } finally {
        if (!cancelled) {
          setConnected(false);
          reconnectTimer = setTimeout(() => {
            backoffMs = Math.min(30_000, Math.round(backoffMs * 1.5));
            void startStream();
          }, backoffMs);
        }
      }
    };

    void startStream();

    // Reliable 15s polling fallback whenever SSE is disconnected (or light sync every 15s)
    pollTimer = setInterval(() => {
      void refreshUnread();
    }, 15_000);

    return () => {
      cancelled = true;
      setConnected(false);
      abortCtrl?.abort();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [enabled, token, refreshUnread, refreshPrefs]);

  return {
    unreadCount,
    setUnreadCount,
    latestNotifications,
    connected,
    refreshUnread,
    refreshPrefs,
  };
}
