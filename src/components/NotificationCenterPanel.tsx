import { useEffect, useState } from 'react';
import {
  Archive,
  ArrowUpRight,
  Bell,
  Check,
  CheckCheck,
  Filter,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  ShieldAlert,
  Trash2,
  UserCheck,
  Volume2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { playNotificationChime } from '../hooks/useNotificationStream';
import {
  Language,
  NotificationGlobalSettings,
  NotificationPreferences,
  SmartNotificationItem,
  SmartNotificationPriority,
} from '../types/onnorokom';

interface NotificationCenterPanelProps {
  lang: Language;
  token: string;
  role: string;
  onUnreadChange: (count: number) => void;
  onNavigateTarget: (item: SmartNotificationItem) => void;
  onPrefsUpdated?: () => void;
  onNotify: (msg: string) => void;
  onError: (err: unknown) => void;
  refreshSignal?: number;
}

const TYPE_LABELS: { type: string; bn: string; en: string }[] = [
  { type: 'admission_new', bn: 'নতুন অনলাইন ভর্তি আবেদন', en: 'New Online Admission' },
  { type: 'admission_pending_review', bn: 'ভর্তি রিভিউ অপেক্ষমাণ', en: 'Admission Awaiting Review' },
  { type: 'admission_decision', bn: 'ভর্তি অনুমোদন/ছবি রিভিউ', en: 'Admission Decision & Photo' },
  { type: 'homework_created', bn: 'নতুন হোমওয়ার্ক নির্ধারিত', en: 'New Homework Assigned' },
  { type: 'homework_submitted', bn: 'নতুন হোমওয়ার্ক জমা ও পুনঃজমা', en: 'Homework Submitted / Resubmitted' },
  { type: 'homework_late', bn: 'দেরিতে হোমওয়ার্ক জমা', en: 'Late Homework Submission' },
  { type: 'homework_graded', bn: 'হোমওয়ার্ক মূল্যায়ন', en: 'Homework Graded' },
  { type: 'homework_revision', bn: 'হোমওয়ার্ক সংশোধন অনুরোধ', en: 'Homework Revision Requested' },
  { type: 'exam_created', bn: 'নতুন পরীক্ষা প্রকাশিত', en: 'New Exam Created / Published' },
  { type: 'exam_started', bn: 'পরীক্ষায় অংশগ্রহণ', en: 'Exam Started' },
  { type: 'exam_submitted', bn: 'পরীক্ষা জমা / অটো-সাবমিট', en: 'Exam Submitted / Auto-Submitted' },
  { type: 'exam_results_published', bn: 'ফলাফল প্রকাশ', en: 'Exam Results Published' },
  { type: 'exam_absent', bn: 'পরীক্ষায় অনুপস্থিতি সতর্কতা', en: 'Student Absent in Exam' },
  { type: 'payment_received', bn: 'পেমেন্ট জমা / যাচাই', en: 'Payment Verification' },
  { type: 'payment_overdue', bn: 'বকেয়া ফি সতর্কতা', en: 'Overdue Fee Alerts' },
  { type: 'student_account_activity', bn: 'শিক্ষার্থী নিবন্ধন ও প্রোফাইল', en: 'Student Registration / Profile' },
  { type: 'attendance_alert', bn: 'উপস্থিতি ও অনুপস্থিতি সতর্কতা', en: 'Attendance Anomaly Alerts' },
  { type: 'chat_message', bn: 'চ্যাট বার্তা', en: 'Campus Chat Messages' },
  { type: 'support_ticket', bn: 'সাপোর্ট টিকেট / অভিযোগ', en: 'Support Tickets & Complaints' },
  { type: 'appointment_request', bn: 'কাউন্সেলিং অ্যাপয়েন্টমেন্ট', en: 'Counseling Appointments' },
  { type: 'enrollment_request', bn: 'ভর্তি / ওয়ার্কশপ / রুটিন অনুরোধ', en: 'Enrollment / Routine Requests' },
  { type: 'system_security', bn: 'সিস্টেম ও নিরাপত্তা সতর্কতা', en: 'System & Security Alerts' },
  { type: 'routine_update', bn: 'ক্লাস রুটিন ও ব্যাচ আপডেট', en: 'Class Routine & Batch Updates' },
  { type: 'notice_published', bn: 'নতুন প্রাতিষ্ঠানিক নোটিশ', en: 'Official Notice Published' },
];

export function NotificationCenterPanel({
  lang,
  token,
  role,
  onUnreadChange,
  onNavigateTarget,
  onPrefsUpdated,
  onNotify,
  onError,
  refreshSignal = 0,
}: NotificationCenterPanelProps) {
  const isBn = lang === 'bn';
  const isAdmin = role === 'super_admin';

  const [statusTab, setStatusTab] = useState<'all' | 'unread' | 'read' | 'archived'>('all');
  const [category, setCategory] = useState<string>('all');
  const [priority, setPriority] = useState<string>('all');
  const [search, setSearch] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [total, setTotal] = useState<number>(0);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
  const [items, setItems] = useState<SmartNotificationItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [browserPermission, setBrowserPermission] = useState<string>(
    typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported',
  );
  const [prefs, setPrefs] = useState<NotificationPreferences>({
    desktopSound: false,
    muteLowPriority: false,
    disabledTypes: [],
    emailDigest: false,
    updatedAt: '',
  });
  const [globalSettings, setGlobalSettings] = useState<NotificationGlobalSettings | null>(null);
  const [assignableUsers, setAssignableUsers] = useState<
    { id: number; full_name: string; role: string; student_id_code: string }[]
  >([]);
  const [savingSettings, setSavingSettings] = useState<boolean>(false);

  const fetchNotifications = async (targetPage = 1, append = false) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        tab: statusTab,
        category,
        priority,
        search: search.trim(),
        page: String(targetPage),
        limit: '20',
      });
      const res = await apiRequest<{
        notifications: SmartNotificationItem[];
        unreadCount: number;
        total: number;
        page: number;
        hasMore: boolean;
        categoryCounts: Record<string, number>;
      }>(`/api/notifications?${qs.toString()}`, { token });

      setItems((prev) => (append ? [...prev, ...(res.notifications || [])] : res.notifications || []));
      setUnreadCount(res.unreadCount || 0);
      setTotal(res.total || 0);
      setPage(res.page || targetPage);
      setHasMore(Boolean(res.hasMore));
      setCategoryCounts(res.categoryCounts || {});
      onUnreadChange(res.unreadCount || 0);
    } catch (err) {
      onError(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchNotifications(1, false);
  }, [statusTab, category, priority, refreshSignal]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchNotifications(1, false);
    }, 260);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    apiRequest<{ preferences: NotificationPreferences }>('/api/notifications/preferences', { token })
      .then((res) => {
        if (res.preferences) setPrefs(res.preferences);
      })
      .catch(() => {});

    if (isAdmin) {
      apiRequest<{
        settings: NotificationGlobalSettings;
        assignableUsers: { id: number; full_name: string; role: string; student_id_code: string }[];
      }>('/api/admin/notifications/settings', { token })
        .then((res) => {
          setGlobalSettings(res.settings);
          setAssignableUsers(res.assignableUsers || []);
        })
        .catch(() => {});
    }
  }, [token, isAdmin]);

  const handleMarkReadToggle = async (item: SmartNotificationItem) => {
    try {
      const res = await apiRequest<{ ok: boolean; unreadCount: number }>(
        `/api/notifications/${item.id}/read`,
        {
          method: 'PUT',
          token,
          body: { isRead: !item.isRead },
        },
      );
      setUnreadCount(res.unreadCount);
      onUnreadChange(res.unreadCount);
      await fetchNotifications(1, false);
    } catch (err) {
      onError(err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await apiRequest<{ ok: boolean; unreadCount: number }>(
        '/api/notifications/read-all',
        {
          method: 'PUT',
          token,
          body: { category: category === 'all' ? 'all' : category },
        },
      );
      setUnreadCount(res.unreadCount);
      onUnreadChange(res.unreadCount);
      onNotify(
        isBn
          ? 'সকল প্রদর্শিত নোটিফিকেশন পঠিত হিসেবে চিহ্নিত হয়েছে।'
          : 'Notifications marked as read.',
      );
      await fetchNotifications(1, false);
    } catch (err) {
      onError(err);
    }
  };

  const handleArchiveAllRead = async () => {
    try {
      const res = await apiRequest<{ ok: boolean; archivedCount: number; unreadCount: number }>(
        '/api/notifications/archive-read',
        {
          method: 'PUT',
          token,
          body: { category: category === 'all' ? 'all' : category },
        },
      );
      setUnreadCount(res.unreadCount);
      onUnreadChange(res.unreadCount);
      onNotify(
        isBn
          ? `${res.archivedCount}টি পঠিত নোটিফিকেশন আর্কাইভ করা হয়েছে।`
          : `${res.archivedCount} read notifications archived.`,
      );
      await fetchNotifications(1, false);
    } catch (err) {
      onError(err);
    }
  };

  const handleArchiveOrRestore = async (item: SmartNotificationItem) => {
    try {
      const endpoint = item.isArchived
        ? `/api/notifications/${item.id}/restore`
        : `/api/notifications/${item.id}/archive`;
      const res = await apiRequest<{ ok: boolean; unreadCount: number }>(endpoint, {
        method: 'PUT',
        token,
      });
      setUnreadCount(res.unreadCount);
      onUnreadChange(res.unreadCount);
      onNotify(
        item.isArchived
          ? isBn
            ? 'নোটিফিকেশন আর্কাইভ থেকে পুনরুদ্ধার হয়েছে।'
            : 'Notification restored.'
          : isBn
            ? 'নোটিফিকেশন আর্কাইভ করা হয়েছে।'
            : 'Notification archived.',
      );
      await fetchNotifications(1, false);
    } catch (err) {
      onError(err);
    }
  };

  const handleDelete = async (item: SmartNotificationItem, permanent = false) => {
    try {
      const res = await apiRequest<{ ok: boolean; unreadCount: number }>(
        `/api/notifications/${item.id}${permanent ? '?hard=1' : ''}`,
        { method: 'DELETE', token },
      );
      setUnreadCount(res.unreadCount);
      onUnreadChange(res.unreadCount);
      onNotify(isBn ? 'নোটিফিকেশন অপসারণ করা হয়েছে।' : 'Notification removed.');
      await fetchNotifications(1, false);
    } catch (err) {
      onError(err);
    }
  };

  const handleAssign = async (notifId: number, assigneeUserId: number | null) => {
    try {
      await apiRequest(`/api/notifications/${notifId}/assign`, {
        method: 'PUT',
        token,
        body: { assigneeUserId },
      });
      onNotify(isBn ? 'দায়িত্বশীল টিচার/স্টাফ আপডেট হয়েছে।' : 'Notification assignment updated.');
      await fetchNotifications(1, false);
    } catch (err) {
      onError(err);
    }
  };

  const handleScanOverdue = async () => {
    try {
      const res = await apiRequest<{ ok: boolean; unreadCount: number; archivedByRetention: number }>(
        '/api/admin/notifications/scan',
        { method: 'POST', token },
      );
      setUnreadCount(res.unreadCount);
      onUnreadChange(res.unreadCount);
      onNotify(
        isBn
          ? `বকেয়া ফি ও রিটেনশন স্ক্যান সম্পন্ন (আর্কাইভ: ${res.archivedByRetention})।`
          : `Overdue & retention scan completed (${res.archivedByRetention} archived).`,
      );
      await fetchNotifications(1, false);
    } catch (err) {
      onError(err);
    }
  };

  const handleSavePrefs = async () => {
    setSavingSettings(true);
    try {
      await apiRequest('/api/notifications/preferences', {
        method: 'PUT',
        token,
        body: prefs,
      });
      if (isAdmin && globalSettings) {
        await apiRequest('/api/admin/notifications/settings', {
          method: 'PUT',
          token,
          body: globalSettings,
        });
      }
      onNotify(
        isBn
          ? 'নোটিফিকেশন সেটিংস ও পছন্দসমূহ সংরক্ষিত হয়েছে।'
          : 'Notification preferences and settings saved.',
      );
      onPrefsUpdated?.();
      await fetchNotifications(1, false);
    } catch (err) {
      onError(err);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRequestBrowserPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserPermission('unsupported');
      return;
    }
    try {
      const result = await window.Notification.requestPermission();
      setBrowserPermission(result);
      if (result === 'granted') {
        onNotify(
          isBn
            ? 'ব্রাউজার ডেস্কটপ নোটিফিকেশন অনুমতি সক্রিয় হয়েছে।'
            : 'Browser desktop notification permission granted.',
        );
      }
    } catch {
      // Ignore permission rejection
    }
  };

  const priorityBadgeClass = (p: SmartNotificationPriority) => {
    if (p === 'Urgent') {
      return 'bg-red-100 text-red-800 border-red-300 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800';
    }
    if (p === 'Important') {
      return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800';
    }
    return 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  };

  const categoryChips: { id: string; countKey?: string; bn: string; en: string }[] = [
    { id: 'all', bn: 'সব নোটিফিকেশন', en: 'All Notifications' },
    { id: 'admission', bn: 'ভর্তি আবেদন', en: 'Admission' },
    { id: 'homework', bn: 'হোমওয়ার্ক', en: 'Homework' },
    { id: 'exam', bn: 'পরীক্ষা', en: 'Exams' },
    { id: 'student', countKey: 'student_group', bn: 'শিক্ষার্থী', en: 'Students' },
    { id: 'classes_routine', bn: 'ক্লাস ও রুটিন', en: 'Classes & Routine' },
    { id: 'messages_support', bn: 'বার্তা ও সাপোর্ট', en: 'Messages' },
    ...(isAdmin || globalSettings?.teacherCanViewPayments
      ? [{ id: 'payment', bn: 'পেমেন্ট (শুধু অ্যাডমিন)', en: 'Payments (Admin Only)' }]
      : []),
    ...(isAdmin || globalSettings?.teacherCanViewSystemSecurity
      ? [{ id: 'system', bn: 'সিস্টেম ও নিরাপত্তা', en: 'System' }]
      : []),
  ];

  const actionLabel = (item: SmartNotificationItem): string => {
    switch (item.actionTab) {
      case 'admissions':
        return isBn ? 'আবেদন দেখুন / অনুমোদন' : 'Review Application';
      case 'lms':
        return isBn ? 'জমা / গ্রেড খুলুন' : 'Open Submission / Grade';
      case 'exams_certs':
        return isBn ? 'পরীক্ষা / ফলাফল দেখুন' : 'Review Exam / Result';
      case 'finance':
        return isBn ? 'পেমেন্ট যাচাই করুন' : 'Verify Payment';
      case 'users':
        return isBn ? 'প্রোফাইল / অ্যাকাউন্ট দেখুন' : 'Inspect User / Account';
      case 'attendance':
        return isBn ? 'উপস্থিতি দেখুন' : 'Open Attendance';
      case 'routine':
        return isBn ? 'ক্লাস রুটিন দেখুন' : 'Open Class Routine';
      case 'ops_admin':
        return isBn ? 'টিকেট / অপারেশন খুলুন' : 'Open Support / Ops';
      case 'chat':
        return isBn ? 'চ্যাট দেখুন' : 'Open Chat';
      default:
        return isBn ? 'বিস্তারিত দেখুন' : 'Open Section';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 flex items-center justify-center text-sky-700 dark:text-sky-300 shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-[#0B2447] dark:text-white">
                  {isBn ? 'স্মার্ট নোটিফিকেশন সেন্টার' : 'Smart Notification Center'}
                </h2>
                <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-sky-600 text-white font-mono">
                  {unreadCount} {isBn ? 'অপঠিত' : 'Unread'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAdmin
                  ? isBn
                    ? 'প্রতিষ্ঠানব্যাপী ভর্তি, পরীক্ষা, হোমওয়ার্ক, পেমেন্ট, উপস্থিতি ও নিরাপত্তা সতর্কতা রিয়েল-টাইমে দেখুন।'
                    : 'Real-time institution-wide alerts across admissions, exams, homework, payments, attendance & security.'
                  : isBn
                    ? 'আপনার নির্ধারিত কোর্স, ব্যাচ ও শিক্ষার্থীদের কার্যক্রম সংক্রান্ত লাইভ নোটিফিকেশন।'
                    : 'Real-time notifications scoped strictly to your assigned courses, batches & students.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => void fetchNotifications(1, false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
            </button>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B2447] hover:bg-sky-700 text-white font-semibold cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>{isBn ? 'সব পঠিত করুন' : 'Mark All Read'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleArchiveAllRead}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>{isBn ? 'পঠিত আর্কাইভ' : 'Archive Read'}</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={handleScanOverdue}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 font-semibold cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>{isBn ? 'বকেয়া ফি স্ক্যান' : 'Scan Overdue Fees'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border cursor-pointer ${
                showSettings
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{isBn ? 'পছন্দ ও সেটিংস' : 'Preferences'}</span>
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          {/* Status tabs */}
          <div className="md:col-span-5 flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
            {(
              [
                { id: 'all', bn: 'সব', en: 'All' },
                { id: 'unread', bn: 'অপঠিত', en: 'Unread' },
                { id: 'read', bn: 'পঠিত', en: 'Read' },
                { id: 'archived', bn: 'আর্কাইভ', en: 'Archived' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setStatusTab(t.id)}
                className={`flex-1 min-w-[68px] py-1.5 px-2.5 rounded-md font-semibold cursor-pointer transition-colors ${
                  statusTab === t.id
                    ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {isBn ? t.bn : t.en}
              </button>
            ))}
          </div>

          {/* Priority filter */}
          <div className="md:col-span-3 flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              aria-label="Filter by priority"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="all">{isBn ? 'সব গুরুত্ব (Priority)' : 'All Priorities'}</option>
              <option value="Urgent">{isBn ? 'জরুরি (Urgent)' : 'Urgent'}</option>
              <option value="Important">{isBn ? 'গুরুত্বপূর্ণ (Important)' : 'Important'}</option>
              <option value="Normal">{isBn ? 'সাধারণ (Normal)' : 'Normal'}</option>
            </select>
          </div>

          {/* Search box */}
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isBn
                  ? 'শিক্ষার্থীর নাম, আইডি, ব্যাচ বা শিরোনাম খুঁজুন...'
                  : 'Search student, ID, batch or title...'
              }
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        {/* Category Filter Buttons */}
        <div className="flex flex-wrap gap-1.5">
          {categoryChips.map((chip) => {
            const countVal = chip.countKey
              ? categoryCounts[chip.countKey] || categoryCounts[chip.id] || 0
              : categoryCounts[chip.id] || 0;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setCategory(chip.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                  category === chip.id
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100'
                }`}
              >
                {isBn ? chip.bn : chip.en}
                {chip.id !== 'all' && countVal > 0 ? ` (${countVal})` : ''}
              </button>
            );
          })}
        </div>
      </div>

      {/* Collapsible Preferences & Admin Global Notification Settings */}
      {showSettings && (
        <div className="bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-800 rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-bold text-[#0B2447] dark:text-white">
              {isBn
                ? 'নোটিফিকেশন পছন্দ ও অ্যাডমিন নিয়ন্ত্রণ সেটিংস'
                : 'Personal Preferences & Admin Notification Rules'}
            </h3>
            <button
              type="button"
              disabled={savingSettings}
              onClick={handleSavePrefs}
              className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
            >
              {savingSettings
                ? isBn
                  ? 'সংরক্ষণ হচ্ছে...'
                  : 'Saving...'
                : isBn
                  ? 'সেটিংস সংরক্ষণ করুন'
                  : 'Save Settings'}
            </button>
          </div>

          {/* Personal Preferences: Sound & Browser Alerts */}
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.desktopSound}
                onChange={(e) => setPrefs((p) => ({ ...p, desktopSound: e.target.checked }))}
              />
              <span>
                {isBn ? 'নতুন নোটিফিকেশনে সাউন্ড অ্যালার্ট চালু রাখুন' : 'Enable live notification sound chime'}
              </span>
            </label>
            <button
              type="button"
              onClick={() => playNotificationChime()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-sky-600" />
              <span>{isBn ? 'শব্দ পরীক্ষা করুন' : 'Test Sound'}</span>
            </button>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.muteLowPriority}
                onChange={(e) => setPrefs((p) => ({ ...p, muteLowPriority: e.target.checked }))}
              />
              <span>
                {isBn
                  ? 'সাধারণ (Normal) গুরুত্বের শব্দ মিউট রাখুন'
                  : 'Mute sound for Normal priority alerts'}
              </span>
            </label>
            {browserPermission !== 'unsupported' && (
              <button
                type="button"
                onClick={() => void handleRequestBrowserPermission()}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border cursor-pointer ${
                  browserPermission === 'granted'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border-sky-300 bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-300'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                <span>
                  {browserPermission === 'granted'
                    ? isBn
                      ? 'ব্রাউজার নোটিফিকেশন সক্রিয়'
                      : 'Browser Alerts Enabled'
                    : browserPermission === 'denied'
                      ? isBn
                        ? 'ব্রাউজার নোটিফিকেশন ব্লক করা'
                        : 'Browser Alerts Blocked'
                      : isBn
                        ? 'ব্রাউজার নোটিফিকেশন অনুমতি দিন'
                        : 'Enable Browser Notifications'}
                </span>
              </button>
            )}
          </div>

          {/* Super Admin Global Controls */}
          {isAdmin && globalSettings && (
            <div className="space-y-4 pt-3 border-t border-slate-100 dark:border-slate-800">
              {/* Master ON/OFF Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                <div>
                  <div className="font-bold text-[#0B2447] dark:text-white">
                    {isBn ? 'নোটিফিকেশন সিস্টেম মাস্টার সুইচ (ON / OFF)' : 'Master Notification System Switch (ON / OFF)'}
                  </div>
                  <div className="text-slate-500">
                    {isBn
                      ? 'বন্ধ করলে নতুন কার্যক্রম থেকে কোনো নতুন নোটিফিকেশন তৈরি হবে না (পুরাতন রেকর্ড সংরক্ষিত থাকবে)।'
                      : 'Pause creation of new notifications institution-wide while keeping existing logs intact.'}
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={globalSettings.notificationsEnabled !== false}
                    onChange={(e) =>
                      setGlobalSettings((g) => (g ? { ...g, notificationsEnabled: e.target.checked } : g))
                    }
                  />
                  <span>
                    {globalSettings.notificationsEnabled !== false
                      ? isBn
                        ? 'চালু (ON)'
                        : 'Enabled (ON)'
                      : isBn
                        ? 'বন্ধ (OFF)'
                        : 'Paused (OFF)'}
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">
                    {isBn ? 'অটো-আর্কাইভ রিটেনশন (দিন)' : 'Retention Days'}
                  </label>
                  <input
                    type="number"
                    min={7}
                    max={365}
                    value={globalSettings.retentionDays}
                    onChange={(e) =>
                      setGlobalSettings((g) => (g ? { ...g, retentionDays: Number(e.target.value) } : g))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    {isBn ? 'বকেয়া ফি সতর্কতা (দিন পর)' : 'Overdue Fee Threshold (Days)'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={globalSettings.overdueFeeDays}
                    onChange={(e) =>
                      setGlobalSettings((g) => (g ? { ...g, overdueFeeDays: Number(e.target.value) } : g))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    {isBn ? 'টানা অনুপস্থিতি সীমা' : 'Consecutive Absence Alert'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={globalSettings.consecutiveAbsenceThreshold}
                    onChange={(e) =>
                      setGlobalSettings((g) =>
                        g ? { ...g, consecutiveAbsenceThreshold: Number(e.target.value) } : g,
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    {isBn ? 'ন্যূনতম উপস্থিতি % সতর্কতা' : 'Low Attendance % Alert'}
                  </label>
                  <input
                    type="number"
                    min={20}
                    max={95}
                    value={globalSettings.lowAttendancePctThreshold}
                    onChange={(e) =>
                      setGlobalSettings((g) =>
                        g ? { ...g, lowAttendancePctThreshold: Number(e.target.value) } : g,
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={globalSettings.teacherCanViewPayments}
                    onChange={(e) =>
                      setGlobalSettings((g) =>
                        g ? { ...g, teacherCanViewPayments: e.target.checked } : g,
                      )
                    }
                  />
                  <span>
                    {isBn
                      ? 'প্রশিক্ষকদের নিজ ব্যাচের পেমেন্ট নোটিফিকেশন দেখার অনুমতি দিন'
                      : 'Allow Teachers to see payment alerts for their assigned batches'}
                  </span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={globalSettings.teacherCanViewSystemSecurity}
                    onChange={(e) =>
                      setGlobalSettings((g) =>
                        g ? { ...g, teacherCanViewSystemSecurity: e.target.checked } : g,
                      )
                    }
                  />
                  <span>
                    {isBn
                      ? 'প্রশিক্ষকদের সিস্টেম নোটিফিকেশন দেখার অনুমতি দিন'
                      : 'Allow Teachers to view general system notices'}
                  </span>
                </label>
              </div>

              {/* Future Delivery Channel Readiness (Email / SMS / WhatsApp) */}
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2 text-xs">
                <div className="font-bold text-slate-700 dark:text-slate-300">
                  {isBn
                    ? 'ভবিষ্যৎ ডেলিভারি চ্যানেল প্রস্তুতি (Email / SMS / WhatsApp Gateway Flags):'
                    : 'External Delivery Channel Readiness (Email / SMS / WhatsApp):'}
                </div>
                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(globalSettings.channels?.emailEnabled)}
                      onChange={(e) =>
                        setGlobalSettings((g) =>
                          g
                            ? {
                                ...g,
                                channels: {
                                  emailEnabled: e.target.checked,
                                  smsEnabled: Boolean(g.channels?.smsEnabled),
                                  whatsappEnabled: Boolean(g.channels?.whatsappEnabled),
                                  providerNote: g.channels?.providerNote || '',
                                },
                              }
                            : g,
                        )
                      }
                    />
                    <span>Email Channel</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(globalSettings.channels?.smsEnabled)}
                      onChange={(e) =>
                        setGlobalSettings((g) =>
                          g
                            ? {
                                ...g,
                                channels: {
                                  emailEnabled: Boolean(g.channels?.emailEnabled),
                                  smsEnabled: e.target.checked,
                                  whatsappEnabled: Boolean(g.channels?.whatsappEnabled),
                                  providerNote: g.channels?.providerNote || '',
                                },
                              }
                            : g,
                        )
                      }
                    />
                    <span>SMS Channel</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(globalSettings.channels?.whatsappEnabled)}
                      onChange={(e) =>
                        setGlobalSettings((g) =>
                          g
                            ? {
                                ...g,
                                channels: {
                                  emailEnabled: Boolean(g.channels?.emailEnabled),
                                  smsEnabled: Boolean(g.channels?.smsEnabled),
                                  whatsappEnabled: e.target.checked,
                                  providerNote: g.channels?.providerNote || '',
                                },
                              }
                            : g,
                        )
                      }
                    />
                    <span>WhatsApp Channel</span>
                  </label>
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  {isBn ? 'কোন কোন কার্যক্রমে নোটিফিকেশন তৈরি হবে (ON/OFF):' : 'Enable / Disable Notification Triggers:'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                  {TYPE_LABELS.map((tl) => {
                    const checked = globalSettings.enabledTypes?.[tl.type] !== false;
                    return (
                      <label
                        key={tl.type}
                        className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setGlobalSettings((g) =>
                              g
                                ? {
                                    ...g,
                                    enabledTypes: {
                                      ...g.enabledTypes,
                                      [tl.type]: e.target.checked,
                                    },
                                  }
                                : g,
                            )
                          }
                        />
                        <span className="truncate">{isBn ? tl.bn : tl.en}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Notification Cards List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            {isBn
              ? `মোট ${total}টি নোটিফিকেশন (প্রদর্শিত ${items.length}টি)`
              : `Showing ${items.length} of ${total} notifications`}
          </span>
        </div>

        {items.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
            <Bell className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              {isBn
                ? 'এই ফিল্টারে কোনো নোটিফিকেশন পাওয়া যায়নি।'
                : 'No notifications match the selected filters.'}
            </p>
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className={`bg-white dark:bg-slate-900 border rounded-xl p-4 sm:p-5 space-y-3 transition-colors ${
                item.isRead
                  ? 'border-slate-200 dark:border-slate-800 opacity-90'
                  : 'border-sky-300 dark:border-sky-700 shadow-xs bg-sky-50/30 dark:bg-sky-950/15'
              }`}
            >
              {/* Top Row: Badges + Time */}
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 text-[11px] font-bold rounded ${
                      item.isRead
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        : 'bg-sky-600 text-white'
                    }`}
                  >
                    {item.isRead ? (isBn ? 'পঠিত' : 'Read') : isBn ? 'অপঠিত' : 'Unread'}
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[11px] font-bold rounded border ${priorityBadgeClass(item.priority)}`}
                  >
                    {item.priority}
                  </span>
                  <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 uppercase">
                    {item.category}
                  </span>
                  {item.statusLabel && (
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      {item.statusLabel}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-mono text-slate-500">{item.createdAt}</span>
              </div>

              {/* Title + Description */}
              <div className="space-y-1">
                <h3 className="text-sm sm:text-base font-bold text-[#0B2447] dark:text-white">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.body}
                </p>
              </div>

              {/* Structured Rich Metadata */}
              {(item.studentName ||
                item.studentIdCode ||
                item.applicationId ||
                item.courseId ||
                item.batchCode ||
                item.teacherName ||
                item.assignedToName) && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-lg px-3 py-2">
                  {item.studentName && (
                    <span>
                      <strong>{isBn ? 'শিক্ষার্থী:' : 'Student:'}</strong> {item.studentName}
                    </span>
                  )}
                  {(item.studentIdCode || item.applicationId) && (
                    <span className="font-mono">
                      <strong>{item.applicationId ? 'App ID:' : 'ID:'}</strong>{' '}
                      {item.applicationId || item.studentIdCode}
                    </span>
                  )}
                  {(item.courseId || item.batchCode) && (
                    <span>
                      <strong>{isBn ? 'কোর্স/ব্যাচ:' : 'Course/Batch:'}</strong>{' '}
                      {[item.courseId, item.batchCode].filter(Boolean).join(' · ')}
                    </span>
                  )}
                  {item.teacherName && (
                    <span>
                      <strong>{isBn ? 'প্রশিক্ষক:' : 'Teacher:'}</strong> {item.teacherName}
                    </span>
                  )}
                  {item.assignedToName && (
                    <span className="text-sky-700 dark:text-sky-400">
                      <strong>{isBn ? 'দায়িত্বপ্রাপ্ত:' : 'Assigned:'}</strong> {item.assignedToName}
                    </span>
                  )}
                </div>
              )}

              {/* Actions Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => onNavigateTarget(item)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B2447] hover:bg-sky-700 text-white font-semibold cursor-pointer"
                  >
                    <span>{actionLabel(item)}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleMarkReadToggle(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {item.isRead
                        ? isBn
                          ? 'অপঠিত করুন'
                          : 'Mark Unread'
                        : isBn
                          ? 'পঠিত করুন'
                          : 'Mark Read'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleArchiveOrRestore(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {item.isArchived ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{isBn ? 'পুনরুদ্ধার' : 'Restore'}</span>
                      </>
                    ) : (
                      <>
                        <Archive className="w-3.5 h-3.5" />
                        <span>{isBn ? 'আর্কাইভ' : 'Archive'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDelete(item, false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isBn ? 'মুছুন' : 'Dismiss'}</span>
                  </button>
                </div>

                {/* Admin Assign to Teacher / Staff */}
                {isAdmin && assignableUsers.length > 0 && (
                  <div className="flex items-center gap-1.5 text-xs">
                    <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                    <select
                      value={item.assignedToUserId ?? ''}
                      onChange={(e) =>
                        void handleAssign(item.id, e.target.value ? Number(e.target.value) : null)
                      }
                      aria-label="Assign notification"
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    >
                      <option value="">{isBn ? 'টিচার/স্টাফ নির্ধারণ...' : 'Assign follow-up...'}</option>
                      {assignableUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.full_name} ({u.role})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {hasMore && (
          <div className="pt-2 text-center">
            <button
              type="button"
              disabled={loading}
              onClick={() => void fetchNotifications(page + 1, true)}
              className="px-5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              {loading
                ? isBn
                  ? 'লোড হচ্ছে...'
                  : 'Loading...'
                : isBn
                  ? 'আরো নোটিফিকেশন লোড করুন'
                  : 'Load More Notifications'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
