import type { Express, Response } from 'express';
import { db, writeAuditLog } from './db.ts';
import {
  applyNotificationRetentionPolicy,
  broadcastUnreadSync,
  canUserSeeNotification,
  createSmartNotification,
  evaluateOverduePaymentAlerts,
  getNotificationSettings,
  getTeacherScope,
  mapNotificationDto,
  saveNotificationSettings,
  subscribeSseClient,
  type SmartNotificationDTO,
  type SmartNotificationRow,
} from './notificationService.ts';
import {
  getUserByToken,
  parseCookieToken,
  requireApproved,
  requireAuth,
  requireRole,
  type AuthenticatedRequest,
  type AuthUser,
} from './security.ts';

function fetchVisibleNotificationsForUser(user: AuthUser): {
  items: SmartNotificationDTO[];
  unreadCount: number;
} {
  const settings = getNotificationSettings();
  const teacherScope = user.role === 'teacher' ? getTeacherScope(user) : undefined;

  const rows = db
    .prepare(
      `SELECT n.*,
              nus.is_read AS user_is_read,
              nus.read_at AS user_read_at,
              nus.is_archived AS user_is_archived,
              nus.archived_at AS user_archived_at,
              nus.is_deleted AS user_is_deleted
       FROM notifications n
       LEFT JOIN notification_user_states nus
         ON nus.notification_id = n.id AND nus.user_id = ?
       ORDER BY n.id DESC
       LIMIT 350`,
    )
    .all(user.id) as unknown as SmartNotificationRow[];

  const visible: SmartNotificationDTO[] = [];
  let unreadCount = 0;

  for (const row of rows) {
    if (Number(row.user_is_deleted || 0) === 1) continue;
    if (!canUserSeeNotification(user, row, settings, teacherScope)) continue;
    const dto = mapNotificationDto(row, user.role);
    if (!dto.isArchived && !dto.isRead) {
      unreadCount += 1;
    }
    visible.push(dto);
  }

  return { items: visible, unreadCount };
}

function resolveNotificationStreamUser(req: AuthenticatedRequest): AuthUser | null {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return getUserByToken(bearer);
  }
  const cookieTok = parseCookieToken(req);
  if (cookieTok) return getUserByToken(cookieTok);
  return null;
}

function matchesNotificationCategoryFilter(itemCategory: string, filterCategory: string): boolean {
  if (!filterCategory || filterCategory === 'all') return true;
  if (filterCategory === 'student') {
    return ['student', 'enrollment'].includes(itemCategory);
  }
  if (filterCategory === 'classes_routine') {
    return ['routine', 'attendance', 'enrollment'].includes(itemCategory);
  }
  if (filterCategory === 'messages_support') {
    return ['message', 'support', 'appointment'].includes(itemCategory);
  }
  if (filterCategory === 'system_security') {
    return ['system', 'student', 'attendance', 'enrollment', 'routine'].includes(itemCategory);
  }
  return itemCategory === filterCategory;
}

export function registerNotificationRoutes(app: Express): void {
  // Real-time Server-Sent Events (SSE) stream for live notifications
  app.get('/api/notifications/stream', (req: AuthenticatedRequest, res: Response) => {
    const user = resolveNotificationStreamUser(req);
    if (!user || user.approvalStatus === 'suspended' || user.approvalStatus === 'rejected') {
      res.status(401).json({ error: 'Authentication required for notification stream.' });
      return;
    }
    if (user.role !== 'super_admin' && user.approvalStatus !== 'approved') {
      res.status(403).json({ error: 'Account approval pending.' });
      return;
    }

    if (user.role === 'super_admin') {
      evaluateOverduePaymentAlerts(false);
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const initial = fetchVisibleNotificationsForUser(user);
    res.write(
      `event: connected\ndata: ${JSON.stringify({ unreadCount: initial.unreadCount, serverTime: new Date().toISOString() })}\n\n`,
    );

    const unsubscribe = subscribeSseClient(user, res);
    const heartbeat = setInterval(() => {
      try {
        res.write(': heartbeat\n\n');
      } catch {
        clearInterval(heartbeat);
        unsubscribe();
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });

  // Paginated, filterable, role-scoped notification inbox (backward compatible with legacy Trainee panel)
  app.get('/api/notifications', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.role === 'super_admin') {
      evaluateOverduePaymentAlerts(false);
    }

    const filterTab = String(req.query.tab || 'all').toLowerCase(); // all | unread | read | archived
    const category = String(req.query.category || 'all').toLowerCase();
    const priority = String(req.query.priority || 'all');
    const search = String(req.query.search || '').trim().toLowerCase();
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.max(5, Math.min(100, Number(req.query.limit || 25)));

    const { items, unreadCount } = fetchVisibleNotificationsForUser(user);

    const categoryCounts: Record<string, number> = {};
    for (const item of items) {
      if (!item.isArchived) {
        categoryCounts[item.category] = (categoryCounts[item.category] || 0) + 1;
        if (['student', 'enrollment'].includes(item.category)) {
          categoryCounts.student_group = (categoryCounts.student_group || 0) + 1;
        }
        if (['routine', 'attendance', 'enrollment'].includes(item.category)) {
          categoryCounts.classes_routine = (categoryCounts.classes_routine || 0) + 1;
        }
        if (['message', 'support', 'appointment'].includes(item.category)) {
          categoryCounts.messages_support = (categoryCounts.messages_support || 0) + 1;
        }
      }
    }

    const filtered = items.filter((item) => {
      if (filterTab === 'archived') {
        if (!item.isArchived) return false;
      } else {
        if (item.isArchived) return false;
        if (filterTab === 'unread' && item.isRead) return false;
        if (filterTab === 'read' && !item.isRead) return false;
      }

      if (!matchesNotificationCategoryFilter(item.category, category)) {
        return false;
      }

      if (priority && priority !== 'all' && item.priority !== priority) {
        return false;
      }

      if (search) {
        const hay = [
          item.title,
          item.body,
          item.studentName,
          item.studentIdCode,
          item.applicationId,
          item.batchCode,
          item.courseId,
          item.teacherName,
          item.assignedToName,
          item.statusLabel,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(search)) return false;
      }

      return true;
    });

    const total = filtered.length;
    const startIdx = (page - 1) * limit;
    const paged = filtered.slice(startIdx, startIdx + limit);

    res.json({
      notifications: paged,
      unreadCount,
      total,
      page,
      limit,
      hasMore: startIdx + paged.length < total,
      categoryCounts,
    });
  });

  // Personal Notification Preferences
  app.get('/api/notifications/preferences', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
    const row = db
      .prepare('SELECT * FROM notification_preferences WHERE user_id = ?')
      .get(req.user!.id) as
      | {
          desktop_sound: number;
          mute_low_priority: number;
          disabled_types_json: string;
          email_digest: number;
          updated_at: string;
        }
      | undefined;

    let disabledTypes: string[] = [];
    if (row?.disabled_types_json) {
      try {
        disabledTypes = JSON.parse(row.disabled_types_json);
      } catch {
        disabledTypes = [];
      }
    }

    res.json({
      preferences: {
        desktopSound: Boolean(row?.desktop_sound),
        muteLowPriority: Boolean(row?.mute_low_priority),
        disabledTypes: Array.isArray(disabledTypes) ? disabledTypes : [],
        emailDigest: Boolean(row?.email_digest),
        updatedAt: row?.updated_at || '',
      },
    });
  });

  app.put('/api/notifications/preferences', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const desktopSound = body.desktopSound ? 1 : 0;
    const muteLowPriority = body.muteLowPriority ? 1 : 0;
    const emailDigest = body.emailDigest ? 1 : 0;
    const disabledTypes = Array.isArray(body.disabledTypes)
      ? body.disabledTypes.map((x: unknown) => String(x))
      : [];

    db.prepare(
      `INSERT INTO notification_preferences (user_id, desktop_sound, mute_low_priority, disabled_types_json, email_digest, updated_at)
       VALUES (?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET
         desktop_sound = excluded.desktop_sound,
         mute_low_priority = excluded.mute_low_priority,
         disabled_types_json = excluded.disabled_types_json,
         email_digest = excluded.email_digest,
         updated_at = datetime('now')`,
    ).run(req.user!.id, desktopSound, muteLowPriority, JSON.stringify(disabledTypes), emailDigest);

    res.json({ ok: true });
  });

  // Mark All Read (scoped cleanly to current user's visible notifications)
  app.put('/api/notifications/read-all', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const category = String(req.body?.category || req.query.category || 'all').toLowerCase();
    const { items } = fetchVisibleNotificationsForUser(user);
    const nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ');

    const upsert = db.prepare(
      `INSERT INTO notification_user_states (notification_id, user_id, is_read, read_at)
       VALUES (?, ?, 1, ?)
       ON CONFLICT(notification_id, user_id) DO UPDATE SET
         is_read = 1,
         read_at = CASE WHEN notification_user_states.read_at = '' THEN excluded.read_at ELSE notification_user_states.read_at END`,
    );

    let updated = 0;
    for (const item of items) {
      if (item.isArchived || item.isRead) continue;
      if (!matchesNotificationCategoryFilter(item.category, category)) continue;
      upsert.run(item.id, user.id, nowIso);
      if (item.targetUserId === user.id) {
        db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(item.id);
      }
      updated += 1;
    }

    const refreshed = fetchVisibleNotificationsForUser(user);
    broadcastUnreadSync(user.id, refreshed.unreadCount);
    res.json({ ok: true, updated, unreadCount: refreshed.unreadCount });
  });

  // Archive All Read Notifications for current user (or global if Super Admin sets global=true)
  app.put('/api/notifications/archive-read', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const category = String(req.body?.category || req.query.category || 'all').toLowerCase();
    const globalMode = user.role === 'super_admin' && req.body?.global === true;
    const { items } = fetchVisibleNotificationsForUser(user);
    const nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ');

    const upsert = db.prepare(
      `INSERT INTO notification_user_states (notification_id, user_id, is_archived, archived_at, is_read, read_at)
       VALUES (?, ?, 1, ?, 1, ?)
       ON CONFLICT(notification_id, user_id) DO UPDATE SET
         is_archived = 1,
         archived_at = excluded.archived_at,
         is_read = 1`,
    );

    let archivedCount = 0;
    for (const item of items) {
      if (item.isArchived || !item.isRead) continue;
      if (!matchesNotificationCategoryFilter(item.category, category)) continue;
      if (globalMode) {
        db.prepare('UPDATE notifications SET is_global_archived = 1 WHERE id = ?').run(item.id);
      } else {
        upsert.run(item.id, user.id, nowIso, item.readAt || nowIso);
      }
      archivedCount += 1;
    }

    if (globalMode && archivedCount > 0) {
      writeAuditLog({
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'NOTIFICATIONS_ARCHIVE_READ_GLOBAL',
        targetType: 'notification',
        targetId: 'bulk',
        details: `Archived ${archivedCount} read notifications`,
      });
    }

    const refreshed = fetchVisibleNotificationsForUser(user);
    broadcastUnreadSync(user.id, refreshed.unreadCount);
    res.json({ ok: true, archivedCount, unreadCount: refreshed.unreadCount });
  });

  // Mark Single Notification Read / Unread
  app.put('/api/notifications/:id/read', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
    const notifId = Number(req.params.id);
    const notif = db
      .prepare('SELECT * FROM notifications WHERE id = ?')
      .get(notifId) as SmartNotificationRow | undefined;
    if (!notif) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }

    const settings = getNotificationSettings();
    if (!canUserSeeNotification(req.user!, notif, settings)) {
      res.status(403).json({ error: 'Access denied for this notification.' });
      return;
    }

    const markRead = req.body?.isRead === false ? 0 : 1;
    const nowIso = markRead ? new Date().toISOString().slice(0, 19).replace('T', ' ') : '';

    db.prepare(
      `INSERT INTO notification_user_states (notification_id, user_id, is_read, read_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(notification_id, user_id) DO UPDATE SET is_read = excluded.is_read, read_at = excluded.read_at`,
    ).run(notifId, req.user!.id, markRead, nowIso);

    if (notif.target_user_id === req.user!.id || req.user!.role === 'super_admin') {
      db.prepare('UPDATE notifications SET is_read = ? WHERE id = ?').run(markRead, notifId);
    }

    const refreshed = fetchVisibleNotificationsForUser(req.user!);
    broadcastUnreadSync(req.user!.id, refreshed.unreadCount);
    res.json({ ok: true, isRead: Boolean(markRead), unreadCount: refreshed.unreadCount });
  });

  // Archive / Restore Notification
  app.put('/api/notifications/:id/archive', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
    const notifId = Number(req.params.id);
    const notif = db
      .prepare('SELECT * FROM notifications WHERE id = ?')
      .get(notifId) as SmartNotificationRow | undefined;
    if (!notif) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }

    const settings = getNotificationSettings();
    if (!canUserSeeNotification(req.user!, notif, settings)) {
      res.status(403).json({ error: 'Access denied for this notification.' });
      return;
    }

    const nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const globalMode = req.user!.role === 'super_admin' && req.body?.global === true;
    if (globalMode) {
      db.prepare('UPDATE notifications SET is_global_archived = 1 WHERE id = ?').run(notifId);
      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'NOTIFICATION_ARCHIVED_GLOBAL',
        targetType: 'notification',
        targetId: String(notifId),
      });
    } else {
      db.prepare(
        `INSERT INTO notification_user_states (notification_id, user_id, is_archived, archived_at, is_read, read_at)
         VALUES (?, ?, 1, ?, 1, ?)
         ON CONFLICT(notification_id, user_id) DO UPDATE SET is_archived = 1, archived_at = excluded.archived_at, is_read = 1`,
      ).run(notifId, req.user!.id, nowIso, nowIso);
    }

    const refreshed = fetchVisibleNotificationsForUser(req.user!);
    broadcastUnreadSync(req.user!.id, refreshed.unreadCount);
    res.json({ ok: true, unreadCount: refreshed.unreadCount });
  });

  app.put('/api/notifications/:id/restore', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
    const notifId = Number(req.params.id);
    const notif = db
      .prepare('SELECT * FROM notifications WHERE id = ?')
      .get(notifId) as SmartNotificationRow | undefined;
    if (!notif) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }

    const settings = getNotificationSettings();
    if (!canUserSeeNotification(req.user!, notif, settings)) {
      res.status(403).json({ error: 'Access denied for this notification.' });
      return;
    }

    if (req.user!.role === 'super_admin') {
      db.prepare('UPDATE notifications SET is_global_archived = 0 WHERE id = ?').run(notifId);
      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'NOTIFICATION_RESTORED',
        targetType: 'notification',
        targetId: String(notifId),
      });
    }
    db.prepare(
      `INSERT INTO notification_user_states (notification_id, user_id, is_archived, archived_at)
       VALUES (?, ?, 0, '')
       ON CONFLICT(notification_id, user_id) DO UPDATE SET is_archived = 0, archived_at = ''`,
    ).run(notifId, req.user!.id);

    const refreshed = fetchVisibleNotificationsForUser(req.user!);
    broadcastUnreadSync(req.user!.id, refreshed.unreadCount);
    res.json({ ok: true, unreadCount: refreshed.unreadCount });
  });

  // Delete Notification (per-user dismiss, or permanent global delete when Admin passes ?hard=1)
  app.delete('/api/notifications/:id', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
    const notifId = Number(req.params.id);
    const notif = db
      .prepare('SELECT * FROM notifications WHERE id = ?')
      .get(notifId) as SmartNotificationRow | undefined;
    if (!notif) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }

    const settings = getNotificationSettings();
    if (!canUserSeeNotification(req.user!, notif, settings)) {
      res.status(403).json({ error: 'Access denied for this notification.' });
      return;
    }

    const hardDelete = req.user!.role === 'super_admin' && req.query.hard === '1';
    if (hardDelete) {
      db.prepare('DELETE FROM notifications WHERE id = ?').run(notifId);
      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'NOTIFICATION_DELETED_HARD',
        targetType: 'notification',
        targetId: String(notifId),
        details: notif.title,
      });
    } else {
      db.prepare(
        `INSERT INTO notification_user_states (notification_id, user_id, is_deleted, is_read)
         VALUES (?, ?, 1, 1)
         ON CONFLICT(notification_id, user_id) DO UPDATE SET is_deleted = 1, is_read = 1`,
      ).run(notifId, req.user!.id);
    }

    const refreshed = fetchVisibleNotificationsForUser(req.user!);
    broadcastUnreadSync(req.user!.id, refreshed.unreadCount);
    res.json({ ok: true, unreadCount: refreshed.unreadCount });
  });

  // Super Admin: Assign notification to a Teacher / Staff member for follow-up
  app.put('/api/notifications/:id/assign', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    const notifId = Number(req.params.id);
    const targetUserId = req.body?.assigneeUserId ? Number(req.body.assigneeUserId) : null;
    const notif = db
      .prepare('SELECT * FROM notifications WHERE id = ?')
      .get(notifId) as SmartNotificationRow | undefined;
    if (!notif) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }

    let assigneeName = '';
    if (targetUserId !== null) {
      const targetUser = db
        .prepare("SELECT id, full_name, role FROM users WHERE id = ? AND role IN ('teacher', 'super_admin', 'staff') AND approval_status = 'approved'")
        .get(targetUserId) as { id: number; full_name: string; role: string } | undefined;
      if (!targetUser) {
        res.status(404).json({ error: 'Approved Teacher/Staff assignee not found.' });
        return;
      }
      assigneeName = targetUser.full_name;
    }

    db.prepare('UPDATE notifications SET assigned_to_user_id = ?, assigned_to_name = ? WHERE id = ?').run(
      targetUserId,
      assigneeName,
      notifId,
    );

    if (targetUserId && targetUserId !== req.user!.id) {
      createSmartNotification({
        notifType: 'system_security',
        category: 'general',
        priority: 'Important',
        targetRole: 'teacher',
        targetUserId,
        title: `আপনাকে দায়িত্ব দেওয়া হয়েছে: ${notif.title}`,
        body: `${req.user!.fullName} একটি নোটিফিকেশন ফলো-আপের জন্য আপনাকে নির্ধারণ করেছেন: ${notif.body}`,
        courseId: notif.course_id,
        batchCode: notif.batch_code,
        studentUserId: notif.student_user_id,
        studentName: notif.student_name,
        studentIdCode: notif.student_id_code,
        relatedEntityType: notif.related_entity_type,
        relatedEntityId: notif.related_entity_id,
        actionTab: notif.action_tab || 'notifications',
        statusLabel: 'Assigned',
        dedupeKey: `notif_assign:${notifId}:${targetUserId}`,
        dedupeWindowMinutes: 5,
      });
    }

    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'NOTIFICATION_ASSIGNED',
      targetType: 'notification',
      targetId: String(notifId),
      details: assigneeName ? `Assigned to ${assigneeName}` : 'Unassigned',
    });

    res.json({ ok: true, assignedToUserId: targetUserId, assignedToName: assigneeName });
  });

  // Super Admin: Global Notification Center Settings, Permissions & Retention
  app.get('/api/admin/notifications/settings', requireAuth, requireRole('super_admin'), (_req, res) => {
    const teachers = db
      .prepare("SELECT id, full_name, role, student_id_code FROM users WHERE role IN ('teacher', 'super_admin') AND approval_status = 'approved' ORDER BY id ASC")
      .all();
    res.json({
      settings: getNotificationSettings(),
      assignableUsers: teachers,
    });
  });

  app.put('/api/admin/notifications/settings', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    const saved = saveNotificationSettings(req.body || {}, req.user!);
    let archivedByRetention = 0;
    if (req.body?.runRetentionNow) {
      archivedByRetention = applyNotificationRetentionPolicy(saved.retentionDays);
    }
    res.json({ ok: true, settings: saved, archivedByRetention });
  });

  // Super Admin: On-demand overdue fee & retention scan
  app.post('/api/admin/notifications/scan', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    evaluateOverduePaymentAlerts(true);
    const settings = getNotificationSettings();
    const archivedByRetention = applyNotificationRetentionPolicy(settings.retentionDays);
    const refreshed = fetchVisibleNotificationsForUser(req.user!);
    res.json({ ok: true, unreadCount: refreshed.unreadCount, archivedByRetention });
  });
}
