import type { Response } from 'express';
import { db, writeAuditLog } from './db.ts';
import type { AuthUser, UserRole } from './security.ts';

export type SmartNotificationType =
  | 'admission_new'
  | 'admission_pending_review'
  | 'admission_decision'
  | 'homework_created'
  | 'homework_submitted'
  | 'homework_late'
  | 'homework_graded'
  | 'homework_revision'
  | 'exam_created'
  | 'exam_started'
  | 'exam_submitted'
  | 'exam_results_published'
  | 'exam_absent'
  | 'payment_received'
  | 'payment_overdue'
  | 'student_account_activity'
  | 'attendance_alert'
  | 'chat_message'
  | 'support_ticket'
  | 'appointment_request'
  | 'enrollment_request'
  | 'system_security'
  | 'routine_update'
  | 'notice_published'
  | 'general';

export type SmartNotificationCategory =
  | 'admission'
  | 'homework'
  | 'exam'
  | 'payment'
  | 'student'
  | 'attendance'
  | 'message'
  | 'support'
  | 'appointment'
  | 'enrollment'
  | 'system'
  | 'routine'
  | 'general';

export type SmartNotificationPriority = 'Normal' | 'Important' | 'Urgent';

export type SmartNotificationTargetRole =
  | 'all'
  | 'super_admin'
  | 'teacher'
  | 'trainee'
  | 'admin_and_teacher';

export interface NotificationChannelConfig {
  emailEnabled: boolean;
  smsEnabled: boolean;
  whatsappEnabled: boolean;
  providerNote: string;
}

export interface NotificationGlobalSettings {
  notificationsEnabled: boolean;
  enabledTypes: Record<string, boolean>;
  defaultPriorities: Record<string, SmartNotificationPriority>;
  teacherCanViewPayments: boolean;
  teacherCanViewSystemSecurity: boolean;
  retentionDays: number;
  overdueFeeDays: number;
  consecutiveAbsenceThreshold: number;
  lowAttendancePctThreshold: number;
  channels: NotificationChannelConfig;
}

export const NOTIFICATION_TYPE_CATALOG: Array<{
  type: SmartNotificationType;
  category: SmartNotificationCategory;
  defaultPriority: SmartNotificationPriority;
  labelBn: string;
  labelEn: string;
}> = [
  { type: 'admission_new', category: 'admission', defaultPriority: 'Important', labelBn: 'নতুন অনলাইন ভর্তি আবেদন', labelEn: 'New Online Admission' },
  { type: 'admission_pending_review', category: 'admission', defaultPriority: 'Important', labelBn: 'অ্যাডমিন রিভিউয়ের অপেক্ষায় আবেদন', labelEn: 'Admission Awaiting Review' },
  { type: 'admission_decision', category: 'admission', defaultPriority: 'Normal', labelBn: 'ভর্তি অনুমোদন/বাতিল/সংশোধন', labelEn: 'Admission Decision & Photo Review' },
  { type: 'homework_created', category: 'homework', defaultPriority: 'Normal', labelBn: 'নতুন হোমওয়ার্ক / অ্যাসাইনমেন্ট', labelEn: 'New Homework Assigned' },
  { type: 'homework_submitted', category: 'homework', defaultPriority: 'Normal', labelBn: 'নতুন হোমওয়ার্ক জমা ও পুনঃজমা', labelEn: 'New Homework Submission / Resubmission' },
  { type: 'homework_late', category: 'homework', defaultPriority: 'Important', labelBn: 'দেরিতে হোমওয়ার্ক জমা', labelEn: 'Late Homework Submission' },
  { type: 'homework_graded', category: 'homework', defaultPriority: 'Normal', labelBn: 'হোমওয়ার্ক মূল্যায়ন সম্পন্ন', labelEn: 'Homework Graded / Reviewed' },
  { type: 'homework_revision', category: 'homework', defaultPriority: 'Important', labelBn: 'হোমওয়ার্ক সংশোধন অনুরোধ (Revision)', labelEn: 'Homework Revision Requested' },
  { type: 'exam_created', category: 'exam', defaultPriority: 'Normal', labelBn: 'নতুন পরীক্ষা প্রকাশিত', labelEn: 'New Exam Created / Published' },
  { type: 'exam_started', category: 'exam', defaultPriority: 'Normal', labelBn: 'অনলাইন পরীক্ষায় অংশগ্রহণ', labelEn: 'Student Started Online Exam' },
  { type: 'exam_submitted', category: 'exam', defaultPriority: 'Normal', labelBn: 'পরীক্ষা জমা / অটো-সাবমিট', labelEn: 'Student Submitted / Auto-Submitted Exam' },
  { type: 'exam_results_published', category: 'exam', defaultPriority: 'Normal', labelBn: 'পরীক্ষার ফলাফল প্রকাশ', labelEn: 'Exam Results Published' },
  { type: 'exam_absent', category: 'exam', defaultPriority: 'Important', labelBn: 'পরীক্ষায় অনুপস্থিতি সতর্কতা', labelEn: 'Student Absent in Exam' },
  { type: 'payment_received', category: 'payment', defaultPriority: 'Important', labelBn: 'নতুন পেমেন্ট / যাচাই অনুরোধ', labelEn: 'Payment Received / Verification' },
  { type: 'payment_overdue', category: 'payment', defaultPriority: 'Urgent', labelBn: 'বকেয়া ফি ও মেয়াদোত্তীর্ণ সতর্কতা', labelEn: 'Overdue Fee Alert' },
  { type: 'student_account_activity', category: 'student', defaultPriority: 'Normal', labelBn: 'নতুন নিবন্ধন ও প্রোফাইল আপডেট', labelEn: 'Student Registration & Profile Update' },
  { type: 'attendance_alert', category: 'attendance', defaultPriority: 'Important', labelBn: 'উপস্থিতি ও অনুপস্থিতি সতর্কতা', labelEn: 'Attendance & Absence Alerts' },
  { type: 'chat_message', category: 'message', defaultPriority: 'Normal', labelBn: 'নতুন চ্যাট বার্তা', labelEn: 'New Teacher/Student Chat Message' },
  { type: 'support_ticket', category: 'support', defaultPriority: 'Important', labelBn: 'অভিযোগ ও সাপোর্ট টিকেট', labelEn: 'Support Tickets & Complaints' },
  { type: 'appointment_request', category: 'appointment', defaultPriority: 'Normal', labelBn: 'কাউন্সেলিং অ্যাপয়েন্টমেন্ট', labelEn: 'Appointment Requests' },
  { type: 'enrollment_request', category: 'enrollment', defaultPriority: 'Normal', labelBn: 'নতুন কোর্স ভর্তি / ওয়ার্কশপ / রুটিন অনুরোধ', labelEn: 'Course Enrollment / Schedule Request' },
  { type: 'system_security', category: 'system', defaultPriority: 'Urgent', labelBn: 'সিস্টেম, ব্যাকআপ ও নিরাপত্তা সতর্কতা', labelEn: 'System & Security Alerts' },
  { type: 'routine_update', category: 'routine', defaultPriority: 'Normal', labelBn: 'ক্লাস রুটিন ও ব্যাচ আপডেট', labelEn: 'Class Routine & Batch Updates' },
  { type: 'notice_published', category: 'routine', defaultPriority: 'Normal', labelBn: 'নতুন প্রাতিষ্ঠানিক নোটিশ', labelEn: 'Official Notice Published' },
];

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationGlobalSettings = {
  notificationsEnabled: true,
  enabledTypes: Object.fromEntries(NOTIFICATION_TYPE_CATALOG.map((item) => [item.type, true])),
  defaultPriorities: Object.fromEntries(
    NOTIFICATION_TYPE_CATALOG.map((item) => [item.type, item.defaultPriority]),
  ) as Record<string, SmartNotificationPriority>,
  teacherCanViewPayments: false,
  teacherCanViewSystemSecurity: false,
  retentionDays: 90,
  overdueFeeDays: 14,
  consecutiveAbsenceThreshold: 2,
  lowAttendancePctThreshold: 75,
  channels: {
    emailEnabled: false,
    smsEnabled: false,
    whatsappEnabled: false,
    providerNote: '',
  },
};

export interface SmartNotificationRow {
  id: number;
  target_user_id: number | null;
  title: string;
  body: string;
  category: string;
  is_read: number;
  created_at: string;
  notif_type: string;
  priority: SmartNotificationPriority;
  target_role: SmartNotificationTargetRole;
  course_id: string;
  batch_code: string;
  teacher_user_id: number | null;
  teacher_name: string;
  student_user_id: number | null;
  student_name: string;
  student_id_code: string;
  application_id: string;
  related_entity_type: string;
  related_entity_id: string;
  action_tab: string;
  action_url: string;
  status_label: string;
  assigned_to_user_id: number | null;
  assigned_to_name: string;
  dedupe_key: string;
  metadata_json: string;
  is_global_archived: number;
  // User state overlay
  user_is_read?: number;
  user_read_at?: string;
  user_is_archived?: number;
  user_archived_at?: string;
  user_is_deleted?: number;
}

export interface SmartNotificationDTO {
  id: number;
  targetUserId: number | null;
  title: string;
  body: string;
  category: string;
  notifType: string;
  priority: SmartNotificationPriority;
  targetRole: string;
  courseId: string;
  batchCode: string;
  teacherUserId: number | null;
  teacherName: string;
  studentUserId: number | null;
  studentName: string;
  studentIdCode: string;
  applicationId: string;
  relatedEntityType: string;
  relatedEntityId: string;
  actionTab: string;
  actionUrl: string;
  statusLabel: string;
  assignedToUserId: number | null;
  assignedToName: string;
  isRead: boolean;
  is_read: number;
  isArchived: boolean;
  isGlobalArchived: boolean;
  readAt: string;
  createdAt: string;
  created_at: string;
  metadata: Record<string, unknown>;
}

interface SseClient {
  id: string;
  user: AuthUser;
  res: Response;
}

const sseClients = new Set<SseClient>();
let lastOverdueEvalAt = 0;

export function getNotificationSettings(): NotificationGlobalSettings {
  const row = db
    .prepare("SELECT value_json FROM cms_settings WHERE key = 'notification_settings'")
    .get() as { value_json: string } | undefined;
  if (!row) return DEFAULT_NOTIFICATION_SETTINGS;
  try {
    const parsed = JSON.parse(row.value_json) as Partial<NotificationGlobalSettings>;
    return {
      notificationsEnabled: parsed.notificationsEnabled !== false,
      enabledTypes: {
        ...DEFAULT_NOTIFICATION_SETTINGS.enabledTypes,
        ...(parsed.enabledTypes || {}),
      },
      defaultPriorities: {
        ...DEFAULT_NOTIFICATION_SETTINGS.defaultPriorities,
        ...(parsed.defaultPriorities || {}),
      },
      teacherCanViewPayments: Boolean(parsed.teacherCanViewPayments),
      teacherCanViewSystemSecurity: Boolean(parsed.teacherCanViewSystemSecurity),
      retentionDays: Math.max(7, Math.min(365, Number(parsed.retentionDays || 90))),
      overdueFeeDays: Math.max(1, Math.min(180, Number(parsed.overdueFeeDays || 14))),
      consecutiveAbsenceThreshold: Math.max(1, Math.min(30, Number(parsed.consecutiveAbsenceThreshold || 2))),
      lowAttendancePctThreshold: Math.max(10, Math.min(100, Number(parsed.lowAttendancePctThreshold || 75))),
      channels: {
        emailEnabled: Boolean(parsed.channels?.emailEnabled),
        smsEnabled: Boolean(parsed.channels?.smsEnabled),
        whatsappEnabled: Boolean(parsed.channels?.whatsappEnabled),
        providerNote: String(parsed.channels?.providerNote || '').slice(0, 300),
      },
    };
  } catch {
    return DEFAULT_NOTIFICATION_SETTINGS;
  }
}

export function saveNotificationSettings(
  next: Partial<NotificationGlobalSettings>,
  actor: AuthUser,
): NotificationGlobalSettings {
  const current = getNotificationSettings();
  const merged: NotificationGlobalSettings = {
    notificationsEnabled:
      next.notificationsEnabled !== undefined
        ? Boolean(next.notificationsEnabled)
        : current.notificationsEnabled,
    enabledTypes: {
      ...current.enabledTypes,
      ...(next.enabledTypes && typeof next.enabledTypes === 'object' ? next.enabledTypes : {}),
    },
    defaultPriorities: {
      ...current.defaultPriorities,
      ...(next.defaultPriorities && typeof next.defaultPriorities === 'object'
        ? next.defaultPriorities
        : {}),
    },
    teacherCanViewPayments:
      next.teacherCanViewPayments !== undefined
        ? Boolean(next.teacherCanViewPayments)
        : current.teacherCanViewPayments,
    teacherCanViewSystemSecurity:
      next.teacherCanViewSystemSecurity !== undefined
        ? Boolean(next.teacherCanViewSystemSecurity)
        : current.teacherCanViewSystemSecurity,
    retentionDays:
      next.retentionDays !== undefined
        ? Math.max(7, Math.min(365, Number(next.retentionDays || 90)))
        : current.retentionDays,
    overdueFeeDays:
      next.overdueFeeDays !== undefined
        ? Math.max(1, Math.min(180, Number(next.overdueFeeDays || 14)))
        : current.overdueFeeDays,
    consecutiveAbsenceThreshold:
      next.consecutiveAbsenceThreshold !== undefined
        ? Math.max(1, Math.min(30, Number(next.consecutiveAbsenceThreshold || 2)))
        : current.consecutiveAbsenceThreshold,
    lowAttendancePctThreshold:
      next.lowAttendancePctThreshold !== undefined
        ? Math.max(10, Math.min(100, Number(next.lowAttendancePctThreshold || 75)))
        : current.lowAttendancePctThreshold,
    channels: {
      emailEnabled:
        next.channels?.emailEnabled !== undefined
          ? Boolean(next.channels.emailEnabled)
          : current.channels.emailEnabled,
      smsEnabled:
        next.channels?.smsEnabled !== undefined
          ? Boolean(next.channels.smsEnabled)
          : current.channels.smsEnabled,
      whatsappEnabled:
        next.channels?.whatsappEnabled !== undefined
          ? Boolean(next.channels.whatsappEnabled)
          : current.channels.whatsappEnabled,
      providerNote:
        next.channels?.providerNote !== undefined
          ? String(next.channels.providerNote || '').slice(0, 300)
          : current.channels.providerNote,
    },
  };

  db.prepare(
    `INSERT INTO cms_settings (key, value_json, updated_at)
     VALUES ('notification_settings', ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
  ).run(JSON.stringify(merged));

  writeAuditLog({
    actorId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: 'NOTIFICATION_SETTINGS_UPDATED',
    targetType: 'cms_settings',
    targetId: 'notification_settings',
    details: `enabled=${merged.notificationsEnabled}, teacherPayments=${merged.teacherCanViewPayments}, teacherSecurity=${merged.teacherCanViewSystemSecurity}, retention=${merged.retentionDays}d`,
  });

  return merged;
}

export interface TeacherScope {
  batchCodes: Set<string>;
  courseIds: Set<string>;
  studentIds: Set<number>;
}

export function getTeacherScope(user: Pick<AuthUser, 'id' | 'fullName'>): TeacherScope {
  const batchCodes = new Set<string>();
  const courseIds = new Set<string>();
  const studentIds = new Set<number>();

  const cleanName = user.fullName.trim().toLowerCase();

  const batchRows = db
    .prepare("SELECT batch_code, course_id FROM batches WHERE LOWER(TRIM(instructor_name)) = ? AND status != 'cancelled'")
    .all(cleanName) as { batch_code: string; course_id: string }[];
  for (const b of batchRows) {
    if (b.batch_code) batchCodes.add(b.batch_code.toUpperCase());
    if (b.course_id) courseIds.add(b.course_id);
  }

  const schedRows = db
    .prepare(
      `SELECT DISTINCT batch_code, course_id
       FROM class_schedules
       WHERE is_archived = 0 AND (teacher_user_id = ? OR LOWER(TRIM(teacher_name)) = ?)`,
    )
    .all(user.id, cleanName) as { batch_code: string; course_id: string }[];
  for (const s of schedRows) {
    if (s.batch_code) batchCodes.add(s.batch_code.toUpperCase());
    if (s.course_id) courseIds.add(s.course_id);
  }

  if (batchCodes.size > 0 || courseIds.size > 0) {
    const enrRows = db
      .prepare("SELECT student_user_id, batch_code, course_id FROM enrollments WHERE status != 'dropped'")
      .all() as { student_user_id: number; batch_code: string; course_id: string }[];
    for (const e of enrRows) {
      if (
        batchCodes.has(String(e.batch_code || '').toUpperCase()) ||
        courseIds.has(String(e.course_id || ''))
      ) {
        studentIds.add(e.student_user_id);
      }
    }
  }

  return { batchCodes, courseIds, studentIds };
}

export function normalizeCategoryFromLegacy(row: { category?: string; notif_type?: string }): SmartNotificationCategory {
  const rawType = String(row.notif_type || '').trim();
  const catalogMatch = NOTIFICATION_TYPE_CATALOG.find((c) => c.type === rawType);
  if (catalogMatch) return catalogMatch.category;

  const rawCat = String(row.category || 'general').toLowerCase();
  if (rawCat === 'security') return 'system';
  if (rawCat === 'photo') return 'student';
  if (
    [
      'admission',
      'homework',
      'exam',
      'payment',
      'student',
      'attendance',
      'message',
      'support',
      'appointment',
      'enrollment',
      'system',
      'routine',
    ].includes(rawCat)
  ) {
    return rawCat as SmartNotificationCategory;
  }
  return 'general';
}

export function canUserSeeNotification(
  user: AuthUser,
  row: SmartNotificationRow,
  settings: NotificationGlobalSettings,
  teacherScope?: TeacherScope,
): boolean {
  const effectiveCategory = normalizeCategoryFromLegacy(row);
  const targetRole = (row.target_role || 'all') as SmartNotificationTargetRole;

  if (user.role === 'super_admin') {
    if (row.target_user_id === user.id || row.assigned_to_user_id === user.id) return true;
    if (targetRole === 'trainee' && row.target_user_id !== null) return false;
    return true;
  }

  if (user.role === 'teacher') {
    // Explicit personal target or assignment always allowed unless category blocked? Even assigned tasks should be visible.
    if (row.assigned_to_user_id === user.id || row.target_user_id === user.id) {
      return true;
    }

    // Block restricted categories unless explicitly allowed by Super Admin
    if (effectiveCategory === 'payment' && !settings.teacherCanViewPayments) {
      return false;
    }
    if (effectiveCategory === 'system' && !settings.teacherCanViewSystemSecurity) {
      return false;
    }

    // Admin-only notifications are never visible to Teachers
    if (targetRole === 'super_admin' || targetRole === 'trainee') {
      return false;
    }

    // Legacy rows before target_role existed: category 'security' or 'admission' default to admin-only
    if (!row.notif_type || row.notif_type === 'general') {
      if (['security', 'system', 'payment', 'admission', 'support', 'appointment'].includes(effectiveCategory)) {
        return false;
      }
    }

    if (row.teacher_user_id && row.teacher_user_id === user.id) return true;
    if (
      row.teacher_name &&
      row.teacher_name.trim().toLowerCase() === user.fullName.trim().toLowerCase()
    ) {
      return true;
    }

    const scope = teacherScope || getTeacherScope(user);
    if (row.batch_code && scope.batchCodes.has(row.batch_code.toUpperCase())) return true;
    if (row.course_id && scope.courseIds.has(row.course_id)) return true;
    if (row.student_user_id && scope.studentIds.has(row.student_user_id)) return true;

    // General teacher/all notices without specific batch/course/student binding
    if (
      !row.batch_code &&
      !row.course_id &&
      !row.student_user_id &&
      (targetRole === 'teacher' || targetRole === 'all')
    ) {
      return true;
    }

    return false;
  }

  // Trainee / Guardian / Staff — strictly own personal notifications or explicit trainee/notice broadcasts
  if (row.target_user_id !== null) {
    return row.target_user_id === user.id;
  }
  if (targetRole === 'trainee' || (targetRole === 'all' && row.notif_type === 'notice_published')) {
    if (row.student_user_id && row.student_user_id !== user.id) return false;
    return true;
  }
  return false;
}

export function mapNotificationDto(row: SmartNotificationRow, userRole: UserRole): SmartNotificationDTO {
  let metadata: Record<string, unknown> = {};
  try {
    metadata = row.metadata_json ? JSON.parse(row.metadata_json) : {};
  } catch {
    metadata = {};
  }

  const isRead =
    row.user_is_read !== undefined && row.user_is_read !== null
      ? Boolean(row.user_is_read)
      : Boolean(row.is_read);
  const isArchived =
    row.user_is_archived !== undefined && row.user_is_archived !== null
      ? Boolean(row.user_is_archived)
      : Boolean(row.is_global_archived);

  // Strip sensitive student phone/internal payment details if ever stored in metadata for non-admin
  if (userRole !== 'super_admin' && metadata && typeof metadata === 'object') {
    const { phone: _p, mobile: _m, ...safeMeta } = metadata;
    metadata = safeMeta;
  }

  return {
    id: Number(row.id),
    targetUserId: row.target_user_id ?? null,
    title: String(row.title),
    body: String(row.body),
    category: normalizeCategoryFromLegacy(row),
    notifType: String(row.notif_type || 'general'),
    priority: (['Normal', 'Important', 'Urgent'].includes(row.priority)
      ? row.priority
      : 'Normal') as SmartNotificationPriority,
    targetRole: String(row.target_role || 'all'),
    courseId: String(row.course_id || ''),
    batchCode: String(row.batch_code || ''),
    teacherUserId: row.teacher_user_id ?? null,
    teacherName: String(row.teacher_name || ''),
    studentUserId: row.student_user_id ?? null,
    studentName: String(row.student_name || ''),
    studentIdCode: String(row.student_id_code || ''),
    applicationId: String(row.application_id || ''),
    relatedEntityType: String(row.related_entity_type || ''),
    relatedEntityId: String(row.related_entity_id || ''),
    actionTab: String(row.action_tab || ''),
    actionUrl: String(row.action_url || ''),
    statusLabel: String(row.status_label || ''),
    assignedToUserId: row.assigned_to_user_id ?? null,
    assignedToName: String(row.assigned_to_name || ''),
    isRead,
    is_read: isRead ? 1 : 0,
    isArchived,
    isGlobalArchived: Boolean(row.is_global_archived),
    readAt: String(row.user_read_at || ''),
    createdAt: String(row.created_at),
    created_at: String(row.created_at),
    metadata,
  };
}

export function resolveBatchTeacher(batchCode?: string, courseId?: string): {
  teacherUserId: number | null;
  teacherName: string;
} {
  let teacherName = '';
  if (batchCode) {
    const b = db
      .prepare('SELECT instructor_name FROM batches WHERE UPPER(batch_code) = UPPER(?) LIMIT 1')
      .get(batchCode.trim()) as { instructor_name: string } | undefined;
    if (b?.instructor_name) teacherName = b.instructor_name;
  }
  if (!teacherName && courseId) {
    const b = db
      .prepare("SELECT instructor_name FROM batches WHERE course_id = ? AND status != 'cancelled' ORDER BY id DESC LIMIT 1")
      .get(courseId.trim()) as { instructor_name: string } | undefined;
    if (b?.instructor_name) teacherName = b.instructor_name;
  }
  if (!teacherName && batchCode) {
    const s = db
      .prepare('SELECT teacher_user_id, teacher_name FROM class_schedules WHERE UPPER(batch_code) = UPPER(?) AND is_archived = 0 LIMIT 1')
      .get(batchCode.trim()) as { teacher_user_id: number | null; teacher_name: string } | undefined;
    if (s) {
      return { teacherUserId: s.teacher_user_id ?? null, teacherName: s.teacher_name || '' };
    }
  }
  if (!teacherName) return { teacherUserId: null, teacherName: '' };
  const u = db
    .prepare("SELECT id, full_name FROM users WHERE LOWER(TRIM(full_name)) = LOWER(TRIM(?)) AND role IN ('teacher', 'super_admin') LIMIT 1")
    .get(teacherName) as { id: number; full_name: string } | undefined;
  return {
    teacherUserId: u?.id ?? null,
    teacherName: u?.full_name || teacherName,
  };
}

export interface CreateSmartNotificationParams {
  notifType: SmartNotificationType;
  category?: SmartNotificationCategory;
  priority?: SmartNotificationPriority;
  targetRole?: SmartNotificationTargetRole;
  targetUserId?: number | null;
  title: string;
  body: string;
  courseId?: string;
  batchCode?: string;
  teacherUserId?: number | null;
  teacherName?: string;
  studentUserId?: number | null;
  studentName?: string;
  studentIdCode?: string;
  applicationId?: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
  actionTab?: string;
  actionUrl?: string;
  statusLabel?: string;
  dedupeKey?: string;
  dedupeWindowMinutes?: number;
  metadata?: Record<string, unknown>;
}

export function createSmartNotification(params: CreateSmartNotificationParams): number | null {
  const settings = getNotificationSettings();
  if (settings.notificationsEnabled === false) {
    return null;
  }
  if (settings.enabledTypes[params.notifType] === false) {
    return null;
  }

  const catalog = NOTIFICATION_TYPE_CATALOG.find((c) => c.type === params.notifType);
  const category = params.category || catalog?.category || 'general';
  const priority =
    params.priority || settings.defaultPriorities[params.notifType] || catalog?.defaultPriority || 'Normal';
  const targetRole = params.targetRole || 'admin_and_teacher';

  if (params.dedupeKey) {
    const existing = db
      .prepare(
        `SELECT id, created_at FROM notifications
         WHERE dedupe_key = ? AND is_global_archived = 0
         ORDER BY id DESC LIMIT 1`,
      )
      .get(params.dedupeKey) as { id: number; created_at: string } | undefined;
    if (existing) {
      if (!params.dedupeWindowMinutes) {
        return existing.id;
      }
      const createdMs = Date.parse(existing.created_at.replace(' ', 'T') + 'Z');
      if (Number.isFinite(createdMs) && Date.now() - createdMs < params.dedupeWindowMinutes * 60_000) {
        return existing.id;
      }
    }
  }

  let resolvedTeacherId = params.teacherUserId ?? null;
  let resolvedTeacherName = (params.teacherName || '').trim();
  if (!resolvedTeacherName && (params.batchCode || params.courseId)) {
    const resolved = resolveBatchTeacher(params.batchCode, params.courseId);
    resolvedTeacherId = resolvedTeacherId ?? resolved.teacherUserId;
    resolvedTeacherName = resolved.teacherName;
  }

  const info = db
    .prepare(
      `INSERT INTO notifications (
         target_user_id, title, body, category, is_read,
         notif_type, priority, target_role, course_id, batch_code,
         teacher_user_id, teacher_name, student_user_id, student_name, student_id_code,
         application_id, related_entity_type, related_entity_id, action_tab, action_url,
         status_label, dedupe_key, metadata_json
       ) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      params.targetUserId ?? null,
      params.title.trim(),
      params.body.trim(),
      category,
      params.notifType,
      priority,
      targetRole,
      (params.courseId || '').trim(),
      (params.batchCode || '').trim(),
      resolvedTeacherId,
      resolvedTeacherName,
      params.studentUserId ?? null,
      (params.studentName || '').trim(),
      (params.studentIdCode || '').trim(),
      (params.applicationId || '').trim(),
      (params.relatedEntityType || '').trim(),
      (params.relatedEntityId || '').trim(),
      (params.actionTab || '').trim(),
      (params.actionUrl || '').trim(),
      (params.statusLabel || '').trim(),
      (params.dedupeKey || '').trim(),
      JSON.stringify(params.metadata || {}),
    );

  const notifId = Number(info.lastInsertRowid);
  const createdRow = db
    .prepare('SELECT * FROM notifications WHERE id = ?')
    .get(notifId) as SmartNotificationRow | undefined;

  if (createdRow) {
    broadcastSmartNotification(createdRow, settings);
  }

  return notifId;
}

export function subscribeSseClient(user: AuthUser, res: Response): () => void {
  const client: SseClient = {
    id: `${user.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    user,
    res,
  };
  sseClients.add(client);
  return () => {
    sseClients.delete(client);
  };
}

export function broadcastSmartNotification(
  row: SmartNotificationRow,
  settingsOverride?: NotificationGlobalSettings,
): void {
  if (sseClients.size === 0) return;
  const settings = settingsOverride || getNotificationSettings();
  for (const client of sseClients) {
    try {
      if (!canUserSeeNotification(client.user, row, settings)) continue;
      const dto = mapNotificationDto(row, client.user.role);
      client.res.write(`event: notification\ndata: ${JSON.stringify({ notification: dto })}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

export function broadcastUnreadSync(userId: number, unreadCount: number): void {
  for (const client of sseClients) {
    if (client.user.id === userId) {
      try {
        client.res.write(`event: unread_sync\ndata: ${JSON.stringify({ unreadCount })}\n\n`);
      } catch {
        sseClients.delete(client);
      }
    }
  }
}

export function evaluateOverduePaymentAlerts(force = false): void {
  const now = Date.now();
  if (!force && now - lastOverdueEvalAt < 60_000) return;
  lastOverdueEvalAt = now;

  const settings = getNotificationSettings();
  if (settings.enabledTypes.payment_overdue === false) return;

  const cutoffMs = now - settings.overdueFeeDays * 24 * 60 * 60 * 1000;
  const cutoffIso = new Date(cutoffMs).toISOString().slice(0, 10);
  const monthBucket = new Date(now).toISOString().slice(0, 7);

  const overdueRows = db
    .prepare(
      `SELECT id, student_user_id, student_id_code, student_name, course_id, course_title, batch_code, due_amount, enrolled_at
       FROM enrollments
       WHERE status = 'active' AND due_amount > 0 AND substr(enrolled_at, 1, 10) <= ?`,
    )
    .all(cutoffIso) as Array<{
    id: number;
    student_user_id: number;
    student_id_code: string;
    student_name: string;
    course_id: string;
    course_title: string;
    batch_code: string;
    due_amount: number;
    enrolled_at: string;
  }>;

  for (const enr of overdueRows) {
    createSmartNotification({
      notifType: 'payment_overdue',
      category: 'payment',
      priority: 'Urgent',
      targetRole: 'super_admin',
      title: `বকেয়া ফি সতর্কতা: ${enr.student_name} (৳${enr.due_amount})`,
      body: `${enr.student_name} (${enr.student_id_code}) — ${enr.course_title} (${enr.batch_code}) কোর্সে ৳${enr.due_amount} ফি ${settings.overdueFeeDays}+ দিন ধরে বকেয়া রয়েছে।`,
      courseId: enr.course_id,
      batchCode: enr.batch_code,
      studentUserId: enr.student_user_id,
      studentName: enr.student_name,
      studentIdCode: enr.student_id_code,
      relatedEntityType: 'enrollment',
      relatedEntityId: String(enr.id),
      actionTab: 'finance',
      statusLabel: `Due ৳${enr.due_amount}`,
      dedupeKey: `overdue_fee:${enr.id}:${monthBucket}`,
    });
  }
}

export function checkAttendanceAnomalyForStudent(params: {
  batchCode: string;
  studentUserId: number;
  studentName: string;
  attDate: string;
  status: string;
}): void {
  const settings = getNotificationSettings();
  if (settings.enabledTypes.attendance_alert === false) return;

  const enr = db
    .prepare(
      `SELECT student_id_code, course_id, course_title
       FROM enrollments
       WHERE student_user_id = ? AND batch_code = ?
       ORDER BY id DESC LIMIT 1`,
    )
    .get(params.studentUserId, params.batchCode) as
    | { student_id_code: string; course_id: string; course_title: string }
    | undefined;

  const recentLogs = db
    .prepare(
      `SELECT status, att_date
       FROM attendance
       WHERE batch_code = ? AND student_user_id = ?
       ORDER BY att_date DESC, id DESC LIMIT 20`,
    )
    .all(params.batchCode, params.studentUserId) as { status: string; att_date: string }[];

  if (recentLogs.length === 0) return;

  let consecutiveAbsences = 0;
  for (const l of recentLogs) {
    if (l.status === 'Absent') consecutiveAbsences += 1;
    else break;
  }

  const totalCount = recentLogs.length;
  const presentCount = recentLogs.filter((l) => l.status === 'Present' || l.status === 'Late').length;
  const attendancePct = Math.round((presentCount / totalCount) * 100);

  if (consecutiveAbsences >= settings.consecutiveAbsenceThreshold) {
    createSmartNotification({
      notifType: 'attendance_alert',
      category: 'attendance',
      priority: 'Urgent',
      targetRole: 'admin_and_teacher',
      title: `ধারাবাহিক অনুপস্থিতি সতর্কতা: ${params.studentName}`,
      body: `${params.studentName} (${params.batchCode}) টানা ${consecutiveAbsences}টি ক্লাসে অনুপস্থিত রয়েছেন (সর্বশেষ: ${params.attDate})।`,
      courseId: enr?.course_id || '',
      batchCode: params.batchCode,
      studentUserId: params.studentUserId,
      studentName: params.studentName,
      studentIdCode: enr?.student_id_code || '',
      relatedEntityType: 'attendance',
      relatedEntityId: `${params.batchCode}:${params.studentUserId}`,
      actionTab: 'attendance',
      statusLabel: `${consecutiveAbsences} Consecutive Absences`,
      dedupeKey: `att_consec:${params.batchCode}:${params.studentUserId}:${params.attDate}`,
    });
  } else if (totalCount >= 3 && attendancePct < settings.lowAttendancePctThreshold) {
    createSmartNotification({
      notifType: 'attendance_alert',
      category: 'attendance',
      priority: 'Important',
      targetRole: 'admin_and_teacher',
      title: `উপস্থিতি হার কম (${attendancePct}%): ${params.studentName}`,
      body: `${params.studentName} (${params.batchCode})-এর উপস্থিতি হার বর্তমানে ${attendancePct}% (সর্বনিম্ন লক্ষ্য ${settings.lowAttendancePctThreshold}%)।`,
      courseId: enr?.course_id || '',
      batchCode: params.batchCode,
      studentUserId: params.studentUserId,
      studentName: params.studentName,
      studentIdCode: enr?.student_id_code || '',
      relatedEntityType: 'attendance',
      relatedEntityId: `${params.batchCode}:${params.studentUserId}`,
      actionTab: 'attendance',
      statusLabel: `${attendancePct}% Attendance`,
      dedupeKey: `att_low:${params.batchCode}:${params.studentUserId}:${params.attDate}`,
    });
  } else if (params.status === 'Absent' || params.status === 'Late') {
    createSmartNotification({
      notifType: 'attendance_alert',
      category: 'attendance',
      priority: 'Normal',
      targetRole: 'admin_and_teacher',
      title: `উপস্থিতি আপডেট (${params.status}): ${params.studentName}`,
      body: `${params.attDate} তারিখে ${params.batchCode} ব্যাচে ${params.studentName}-কে "${params.status}" চিহ্নিত করা হয়েছে।`,
      courseId: enr?.course_id || '',
      batchCode: params.batchCode,
      studentUserId: params.studentUserId,
      studentName: params.studentName,
      studentIdCode: enr?.student_id_code || '',
      relatedEntityType: 'attendance',
      relatedEntityId: `${params.batchCode}:${params.studentUserId}`,
      actionTab: 'attendance',
      statusLabel: params.status,
      dedupeKey: `att_mark:${params.batchCode}:${params.studentUserId}:${params.attDate}:${params.status}`,
    });
  }
}

export function applyNotificationRetentionPolicy(retentionDays: number): number {
  const cutoffIso = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');
  const info = db
    .prepare(
      `UPDATE notifications
       SET is_global_archived = 1
       WHERE is_global_archived = 0 AND created_at < ?`,
    )
    .run(cutoffIso);
  return Number(info.changes || 0);
}
