import type { Express } from 'express';
import { db, writeAuditLog } from './db.ts';
import { createSmartNotification } from './notificationService.ts';
import {
  readRoutineAssetFile,
  saveRoutineDocumentAsset,
  saveRoutinePhotoAsset,
  validateExternalVideoUrl,
} from './routineStorage.ts';
import { AuthenticatedRequest, rateLimit, requireApproved, requireAuth, requireRole } from './security.ts';

const VALID_DAYS = [
  'Saturday',
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
] as const;

const VALID_CLASS_TYPES = ['Theory', 'Practical', 'Exam', 'Workshop'] as const;
const VALID_COLORS = ['sky', 'indigo', 'emerald', 'amber', 'violet', 'rose'] as const;

interface OperatingHoursConfig {
  openTime: string;
  closeTime: string;
  operatingDays: string[];
}

function getOperatingHours(): OperatingHoursConfig {
  const row = db
    .prepare("SELECT value_json FROM cms_settings WHERE key = 'routine_operating_hours'")
    .get() as { value_json: string } | undefined;
  if (row) {
    try {
      const parsed = JSON.parse(row.value_json) as Partial<OperatingHoursConfig>;
      return {
        openTime: parsed.openTime || '08:00',
        closeTime: parsed.closeTime || '21:30',
        operatingDays: Array.isArray(parsed.operatingDays)
          ? parsed.operatingDays
          : ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'],
      };
    } catch {
      // fall through
    }
  }
  return {
    openTime: '08:00',
    closeTime: '21:30',
    operatingDays: ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'],
  };
}

function parseTimeMinutes(hhmm: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function normalizeTimeString(hhmm: string): string {
  const mins = parseTimeMinutes(hhmm);
  if (mins === null) return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function resolveTeacherIdentity(teacherUserId: unknown, teacherName: unknown): {
  teacherUserId: number | null;
  teacherName: string;
} {
  const numId = Number(teacherUserId);
  if (Number.isInteger(numId) && numId > 0) {
    const u = db
      .prepare("SELECT id, full_name FROM users WHERE id = ? AND role IN ('teacher', 'super_admin')")
      .get(numId) as { id: number; full_name: string } | undefined;
    if (u) {
      return { teacherUserId: u.id, teacherName: u.full_name };
    }
  }
  const cleanName = String(teacherName || '').trim();
  if (cleanName) {
    const byName = db
      .prepare("SELECT id, full_name FROM users WHERE LOWER(full_name) = LOWER(?) AND role IN ('teacher', 'super_admin')")
      .get(cleanName) as { id: number; full_name: string } | undefined;
    if (byName) {
      return { teacherUserId: byName.id, teacherName: byName.full_name };
    }
  }
  return { teacherUserId: null, teacherName: cleanName };
}

function isTeacherAssignedToSchedule(
  schedule: { teacher_user_id: number | null; teacher_name: string },
  user: { id: number; fullName: string },
): boolean {
  if (schedule.teacher_user_id && Number(schedule.teacher_user_id) === Number(user.id)) {
    return true;
  }
  return schedule.teacher_name.trim().toLowerCase() === user.fullName.trim().toLowerCase();
}

export interface ConflictCheckResult {
  validTime: boolean;
  durationMinutes: number;
  conflicts: string[];
  warnings: string[];
}

function evaluateScheduleConflicts(params: {
  excludeId?: number;
  dayOfWeek: string;
  scheduleDate?: string;
  startTime: string;
  endTime: string;
  teacherUserId: number | null;
  teacherName: string;
  classroom: string;
  batchCode: string;
}): ConflictCheckResult {
  const conflicts: string[] = [];
  const warnings: string[] = [];

  const startMins = parseTimeMinutes(params.startTime);
  const endMins = parseTimeMinutes(params.endTime);

  if (startMins === null || endMins === null) {
    conflicts.push('Invalid start time or end time format (expected HH:MM).');
    return { validTime: false, durationMinutes: 0, conflicts, warnings };
  }
  if (endMins <= startMins) {
    conflicts.push('End time must be strictly after start time.');
    return { validTime: false, durationMinutes: 0, conflicts, warnings };
  }
  const durationMinutes = endMins - startMins;
  if (durationMinutes < 15 || durationMinutes > 480) {
    conflicts.push('Class duration must be between 15 minutes and 8 hours.');
    return { validTime: false, durationMinutes, conflicts, warnings };
  }

  const hours = getOperatingHours();
  const openMins = parseTimeMinutes(hours.openTime) ?? 480;
  const closeMins = parseTimeMinutes(hours.closeTime) ?? 1290;
  if (startMins < openMins || endMins > closeMins) {
    warnings.push(
      `Time ${params.startTime}–${params.endTime} falls outside configured operating hours (${hours.openTime}–${hours.closeTime}).`,
    );
  }
  if (!hours.operatingDays.includes(params.dayOfWeek)) {
    warnings.push(
      `${params.dayOfWeek} is outside standard operating days (${hours.operatingDays.join(', ')}). Save only if scheduling a special session.`,
    );
  }

  const cleanDate = String(params.scheduleDate || '').trim();
  if (cleanDate) {
    const holiday = db
      .prepare('SELECT title, kind FROM routine_holidays WHERE holiday_date = ?')
      .get(cleanDate) as { title: string; kind: string } | undefined;
    if (holiday && holiday.kind === 'Holiday') {
      warnings.push(`Date ${cleanDate} is marked as Holiday: "${holiday.title}".`);
    }
  }

  const existing = db
    .prepare(
      `SELECT id, batch_code, teacher_user_id, teacher_name, classroom, day_of_week, schedule_date, start_time, end_time, course_title_en
       FROM class_schedules
       WHERE day_of_week = ? AND is_archived = 0 AND status IN ('Scheduled', 'Rescheduled')
       ${params.excludeId ? 'AND id != ?' : ''}`,
    )
    .all(...(params.excludeId ? [params.dayOfWeek, params.excludeId] : [params.dayOfWeek])) as Array<{
    id: number;
    batch_code: string;
    teacher_user_id: number | null;
    teacher_name: string;
    classroom: string;
    day_of_week: string;
    schedule_date: string;
    start_time: string;
    end_time: string;
    course_title_en: string;
  }>;

  for (const row of existing) {
    const rowStart = parseTimeMinutes(row.start_time);
    const rowEnd = parseTimeMinutes(row.end_time);
    if (rowStart === null || rowEnd === null) continue;

    // Overlap check: (startA < endB) && (endA > startB)
    const timesOverlap = startMins < rowEnd && endMins > rowStart;
    if (!timesOverlap) continue;

    // If both are one-off dated classes on different calendar dates, they do not collide
    if (cleanDate && row.schedule_date && cleanDate !== row.schedule_date) {
      continue;
    }

    const sameTeacher =
      (params.teacherUserId &&
        row.teacher_user_id &&
        Number(params.teacherUserId) === Number(row.teacher_user_id)) ||
      (params.teacherName.trim() &&
        row.teacher_name.trim().toLowerCase() === params.teacherName.trim().toLowerCase());

    if (sameTeacher) {
      conflicts.push(
        `Teacher conflict: ${row.teacher_name} is already assigned to ${row.batch_code} (${row.course_title_en}) on ${row.day_of_week} ${row.start_time}–${row.end_time}.`,
      );
    }

    if (
      params.classroom.trim() &&
      row.classroom.trim().toLowerCase() === params.classroom.trim().toLowerCase()
    ) {
      conflicts.push(
        `Classroom conflict: ${row.classroom} is already booked by ${row.batch_code} (${row.teacher_name}) on ${row.day_of_week} ${row.start_time}–${row.end_time}.`,
      );
    }

    if (
      params.batchCode.trim() &&
      row.batch_code.trim().toLowerCase() === params.batchCode.trim().toLowerCase()
    ) {
      conflicts.push(
        `Batch conflict: Batch ${row.batch_code} already has a class in ${row.classroom} on ${row.day_of_week} ${row.start_time}–${row.end_time}.`,
      );
    }
  }

  return { validTime: true, durationMinutes, conflicts, warnings };
}

function notifyAffectedUsersForSchedule(params: {
  batchCode: string;
  teacherUserId: number | null;
  teacherName: string;
  title: string;
  body: string;
  category?: string;
}): void {
  const notifiedUserIds = new Set<number>();

  // 1. Notify assigned teacher
  let resolvedTeacherId = params.teacherUserId;
  if (!resolvedTeacherId && params.teacherName) {
    const tUser = db
      .prepare("SELECT id FROM users WHERE LOWER(full_name) = LOWER(?) AND role IN ('teacher', 'super_admin')")
      .get(params.teacherName.trim()) as { id: number } | undefined;
    if (tUser) resolvedTeacherId = tUser.id;
  }
  if (resolvedTeacherId) {
    createSmartNotification({
      notifType: 'routine_update',
      category: 'routine',
      priority: 'Normal',
      targetRole: 'teacher',
      targetUserId: resolvedTeacherId,
      title: params.title,
      body: params.body,
      batchCode: params.batchCode,
      teacherUserId: resolvedTeacherId,
      teacherName: params.teacherName,
      actionTab: 'routine',
      statusLabel: 'Updated',
    });
    notifiedUserIds.add(resolvedTeacherId);
  }

  // 2. Notify all active enrolled trainees in that batch
  const trainees = db
    .prepare("SELECT DISTINCT student_user_id FROM enrollments WHERE batch_code = ? AND status = 'active'")
    .all(params.batchCode) as { student_user_id: number }[];
  for (const t of trainees) {
    if (!notifiedUserIds.has(t.student_user_id)) {
      createSmartNotification({
        notifType: 'routine_update',
        category: 'routine',
        priority: 'Normal',
        targetRole: 'trainee',
        targetUserId: t.student_user_id,
        title: params.title,
        body: params.body,
        batchCode: params.batchCode,
        studentUserId: t.student_user_id,
        actionTab: 'routine',
        statusLabel: 'Updated',
      });
      notifiedUserIds.add(t.student_user_id);
    }
  }
}

export function registerRoutineRoutes(app: Express): void {
  // ---------------- 1. WORKSPACE DATA (ROLE-SCOPED) ----------------
  app.get('/api/routine/workspace', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
    const role = req.user!.role;
    const includeArchived = role === 'super_admin' && req.query.includeArchived === '1';

    const courses = db
      .prepare("SELECT id, code, title_bn, title_en FROM courses WHERE status = 'active' ORDER BY title_en ASC")
      .all() as Array<{ id: string; code: string; title_bn: string; title_en: string }>;

    const operatingHours = getOperatingHours();
    const holidays = db
      .prepare('SELECT * FROM routine_holidays ORDER BY holiday_date ASC')
      .all();

    if (role === 'super_admin') {
      const schedules = db
        .prepare(
          `SELECT * FROM class_schedules
           ${includeArchived ? '' : 'WHERE is_archived = 0'}
           ORDER BY
             CASE day_of_week
               WHEN 'Saturday' THEN 1 WHEN 'Sunday' THEN 2 WHEN 'Monday' THEN 3
               WHEN 'Tuesday' THEN 4 WHEN 'Wednesday' THEN 5 WHEN 'Thursday' THEN 6 ELSE 7
             END ASC,
             start_time ASC`,
        )
        .all();
      const history = db
        .prepare(
          `SELECT h.*, s.batch_code, s.course_title_en, s.day_of_week, s.start_time, s.end_time
           FROM class_schedule_history h
           LEFT JOIN class_schedules s ON s.id = h.schedule_id
           ORDER BY h.id DESC LIMIT 120`,
        )
        .all();
      const sessions = db
        .prepare('SELECT * FROM class_sessions ORDER BY session_date DESC, class_number DESC, id DESC')
        .all();
      const assets = db
        .prepare('SELECT * FROM class_session_assets ORDER BY id DESC')
        .all();
      const changeRequests = db
        .prepare(
          `SELECT r.*, s.batch_code, s.course_title_en, s.day_of_week, s.start_time, s.end_time, s.classroom
           FROM routine_change_requests r
           JOIN class_schedules s ON s.id = r.schedule_id
           ORDER BY r.id DESC`,
        )
        .all();
      const batches = db
        .prepare("SELECT id, batch_code, course_id, course_title_bn, course_title_en, instructor_name, room, time_slot, seats_left, status FROM batches WHERE status != 'cancelled' ORDER BY batch_code ASC")
        .all();
      const teachers = db
        .prepare("SELECT id, full_name, role, student_id_code FROM users WHERE approval_status = 'approved' AND role IN ('teacher', 'super_admin') ORDER BY id ASC")
        .all();

      res.json({
        role,
        operatingHours,
        holidays,
        courses,
        batches,
        teachers,
        schedules,
        history,
        sessions,
        assets,
        changeRequests,
        assignedStudents: [],
      });
      return;
    }

    if (role === 'teacher') {
      const allSchedules = db
        .prepare(
          `SELECT * FROM class_schedules
           WHERE is_archived = 0
           ORDER BY
             CASE day_of_week
               WHEN 'Saturday' THEN 1 WHEN 'Sunday' THEN 2 WHEN 'Monday' THEN 3
               WHEN 'Tuesday' THEN 4 WHEN 'Wednesday' THEN 5 WHEN 'Thursday' THEN 6 ELSE 7
             END ASC,
             start_time ASC`,
        )
        .all() as Array<{
        id: number;
        batch_code: string;
        teacher_user_id: number | null;
        teacher_name: string;
        [k: string]: unknown;
      }>;

      const mySchedules = allSchedules.filter((s) =>
        isTeacherAssignedToSchedule(s, { id: req.user!.id, fullName: req.user!.fullName }),
      );
      const myBatchCodes = Array.from(new Set(mySchedules.map((s) => s.batch_code)));

      const assignedStudents =
        myBatchCodes.length > 0
          ? db
              .prepare(
                `SELECT student_id_code, student_name, batch_code, course_title, status
                 FROM enrollments
                 WHERE status = 'active' AND batch_code IN (${myBatchCodes.map(() => '?').join(',')})
                 ORDER BY batch_code ASC, student_name ASC`,
              )
              .all(...myBatchCodes)
          : [];

      const batches =
        myBatchCodes.length > 0
          ? db
              .prepare(
                `SELECT id, batch_code, course_id, course_title_bn, course_title_en, instructor_name, room, time_slot, seats_left, status
                 FROM batches
                 WHERE batch_code IN (${myBatchCodes.map(() => '?').join(',')})
                 ORDER BY batch_code ASC`,
              )
              .all(...myBatchCodes)
          : [];

      const sessions =
        myBatchCodes.length > 0
          ? db
              .prepare(
                `SELECT * FROM class_sessions
                 WHERE batch_code IN (${myBatchCodes.map(() => '?').join(',')})
                 ORDER BY session_date DESC, class_number DESC, id DESC`,
              )
              .all(...myBatchCodes)
          : [];

      const assets =
        myBatchCodes.length > 0
          ? db
              .prepare(
                `SELECT * FROM class_session_assets
                 WHERE batch_code IN (${myBatchCodes.map(() => '?').join(',')})
                 ORDER BY id DESC`,
              )
              .all(...myBatchCodes)
          : [];

      const myScheduleIds = mySchedules.map((s) => s.id);
      const history =
        myScheduleIds.length > 0
          ? db
              .prepare(
                `SELECT h.*, s.batch_code, s.course_title_en, s.day_of_week, s.start_time, s.end_time
                 FROM class_schedule_history h
                 JOIN class_schedules s ON s.id = h.schedule_id
                 WHERE h.schedule_id IN (${myScheduleIds.map(() => '?').join(',')})
                 ORDER BY h.id DESC LIMIT 50`,
              )
              .all(...myScheduleIds)
          : [];

      const changeRequests = db
        .prepare(
          `SELECT r.*, s.batch_code, s.course_title_en, s.day_of_week, s.start_time, s.end_time, s.classroom
           FROM routine_change_requests r
           JOIN class_schedules s ON s.id = r.schedule_id
           WHERE r.teacher_user_id = ?
           ORDER BY r.id DESC`,
        )
        .all(req.user!.id);

      res.json({
        role,
        operatingHours,
        holidays,
        courses,
        batches,
        teachers: [],
        schedules: mySchedules,
        history,
        sessions,
        assets,
        changeRequests,
        assignedStudents,
      });
      return;
    }

    // Trainee / Student: strictly scoped to their own enrolled batch_code(s)
    const myEnrollments = db
      .prepare("SELECT batch_code, course_id, course_title FROM enrollments WHERE student_user_id = ? AND status = 'active'")
      .all(req.user!.id) as Array<{ batch_code: string; course_id: string; course_title: string }>;

    const myBatches = Array.from(new Set(myEnrollments.map((e) => e.batch_code)));
    if (myBatches.length === 0) {
      res.json({
        role,
        operatingHours,
        holidays,
        courses,
        batches: [],
        teachers: [],
        schedules: [],
        history: [],
        sessions: [],
        assets: [],
        changeRequests: [],
        assignedStudents: [],
        myEnrollments,
      });
      return;
    }

    const placeholders = myBatches.map(() => '?').join(',');
    const schedules = db
      .prepare(
        `SELECT * FROM class_schedules
         WHERE is_archived = 0 AND batch_code IN (${placeholders})
         ORDER BY
           CASE day_of_week
             WHEN 'Saturday' THEN 1 WHEN 'Sunday' THEN 2 WHEN 'Monday' THEN 3
             WHEN 'Tuesday' THEN 4 WHEN 'Wednesday' THEN 5 WHEN 'Thursday' THEN 6 ELSE 7
           END ASC,
           start_time ASC`,
      )
      .all(...myBatches) as Array<{ id: number; [k: string]: unknown }>;

    const batches = db
      .prepare(
        `SELECT id, batch_code, course_id, course_title_bn, course_title_en, instructor_name, room, time_slot, seats_left, status
         FROM batches WHERE batch_code IN (${placeholders}) ORDER BY batch_code ASC`,
      )
      .all(...myBatches);

    const sessions = db
      .prepare(
        `SELECT * FROM class_sessions
         WHERE batch_code IN (${placeholders})
         ORDER BY class_number DESC, session_date DESC, id DESC`,
      )
      .all(...myBatches);

    const assets = db
      .prepare(
        `SELECT * FROM class_session_assets
         WHERE batch_code IN (${placeholders})
         ORDER BY id DESC`,
      )
      .all(...myBatches);

    const schIds = schedules.map((s) => s.id);
    const history =
      schIds.length > 0
        ? db
            .prepare(
              `SELECT h.*, s.batch_code, s.course_title_en, s.day_of_week, s.start_time, s.end_time
               FROM class_schedule_history h
               JOIN class_schedules s ON s.id = h.schedule_id
               WHERE h.schedule_id IN (${schIds.map(() => '?').join(',')})
                 AND h.action_type IN ('rescheduled', 'cancelled', 'completed')
               ORDER BY h.id DESC LIMIT 30`,
            )
            .all(...schIds)
        : [];

    res.json({
      role,
      operatingHours,
      holidays,
      courses,
      batches,
      teachers: [],
      schedules,
      history,
      sessions,
      assets,
      changeRequests: [],
      assignedStudents: [],
      myEnrollments,
    });
  });

  // ---------------- 2. LIVE CONFLICT CHECKER (ADMIN) ----------------
  app.post('/api/routine/check-conflicts', requireAuth, requireRole('super_admin'), (req, res) => {
    const body = req.body || {};
    const dayOfWeek = String(body.dayOfWeek || '').trim();
    if (!VALID_DAYS.includes(dayOfWeek as (typeof VALID_DAYS)[number])) {
      res.status(400).json({ error: 'Valid dayOfWeek (Saturday..Friday) is required.' });
      return;
    }
    const { teacherUserId, teacherName } = resolveTeacherIdentity(body.teacherUserId, body.teacherName);
    const result = evaluateScheduleConflicts({
      excludeId: body.excludeId ? Number(body.excludeId) : undefined,
      dayOfWeek,
      scheduleDate: body.scheduleDate ? String(body.scheduleDate) : '',
      startTime: String(body.startTime || ''),
      endTime: String(body.endTime || ''),
      teacherUserId,
      teacherName,
      classroom: String(body.classroom || ''),
      batchCode: String(body.batchCode || ''),
    });
    res.json(result);
  });

  // ---------------- 3. ADMIN CREATE / EDIT / ARCHIVE / RESTORE / DELETE SCHEDULES ----------------
  app.post('/api/routine/schedules', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const courseId = String(body.courseId || '').trim();
    const batchCode = String(body.batchCode || '').trim();
    const batchName = String(body.batchName || `Batch ${batchCode}`).trim();
    const classroom = String(body.classroom || 'Lab 01').trim();
    const dayOfWeek = String(body.dayOfWeek || '').trim();
    const scheduleDate = String(body.scheduleDate || '').trim();
    const startTime = normalizeTimeString(String(body.startTime || ''));
    const endTime = normalizeTimeString(String(body.endTime || ''));
    const classType = String(body.classType || 'Practical').trim();
    const scheduleKind = body.scheduleKind === 'special' ? 'special' : 'recurring';
    const isRecurring = scheduleKind === 'recurring' && body.isRecurring !== false ? 1 : 0;
    const colorKey = VALID_COLORS.includes(body.colorKey) ? String(body.colorKey) : 'sky';
    const instructions = String(body.instructions || '').trim();
    const allowOutsideHours = Boolean(body.allowOutsideHours);

    if (!courseId || !batchCode || !dayOfWeek || !startTime || !endTime) {
      res.status(400).json({ error: 'Course, batch, day of week, start time, and end time are required.' });
      return;
    }
    if (!VALID_DAYS.includes(dayOfWeek as (typeof VALID_DAYS)[number])) {
      res.status(400).json({ error: 'Invalid day of week.' });
      return;
    }
    if (!VALID_CLASS_TYPES.includes(classType as (typeof VALID_CLASS_TYPES)[number])) {
      res.status(400).json({ error: 'Class type must be Theory, Practical, Exam, or Workshop.' });
      return;
    }

    const course = db
      .prepare('SELECT id, title_bn, title_en FROM courses WHERE id = ?')
      .get(courseId) as { id: string; title_bn: string; title_en: string } | undefined;
    if (!course) {
      res.status(404).json({ error: 'Selected course was not found.' });
      return;
    }

    const { teacherUserId, teacherName } = resolveTeacherIdentity(body.teacherUserId, body.teacherName);
    if (!teacherName) {
      res.status(400).json({ error: 'Assigned teacher name is required.' });
      return;
    }

    const check = evaluateScheduleConflicts({
      dayOfWeek,
      scheduleDate,
      startTime,
      endTime,
      teacherUserId,
      teacherName,
      classroom,
      batchCode,
    });

    if (!check.validTime || check.conflicts.length > 0) {
      res.status(check.validTime ? 409 : 400).json({
        error: check.conflicts[0],
        conflicts: check.conflicts,
        warnings: check.warnings,
      });
      return;
    }
    if (check.warnings.length > 0 && !allowOutsideHours) {
      res.status(409).json({
        error: check.warnings[0],
        conflicts: [],
        warnings: check.warnings,
        requiresOverride: true,
      });
      return;
    }

    const info = db
      .prepare(
        `INSERT INTO class_schedules (
          course_id, course_title_bn, course_title_en, batch_code, batch_name,
          teacher_user_id, teacher_name, classroom, day_of_week, schedule_date,
          start_time, end_time, duration_minutes, class_type, schedule_kind,
          is_recurring, status, color_key, instructions, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled', ?, ?, ?)`,
      )
      .run(
        course.id,
        course.title_bn,
        course.title_en,
        batchCode,
        batchName,
        teacherUserId,
        teacherName,
        classroom,
        dayOfWeek,
        scheduleDate,
        startTime,
        endTime,
        check.durationMinutes,
        classType,
        scheduleKind,
        isRecurring,
        colorKey,
        instructions,
        req.user!.fullName,
      );

    const newId = Number(info.lastInsertRowid);
    db.prepare(
      `INSERT INTO class_schedule_history (schedule_id, action_type, reason, old_snapshot_json, new_snapshot_json, changed_by)
       VALUES (?, 'created', ?, '{}', ?, ?)`,
    ).run(
      newId,
      scheduleKind === 'special' ? 'Special class created' : 'Weekly recurring class created',
      JSON.stringify({
        courseId,
        batchCode,
        teacherName,
        classroom,
        dayOfWeek,
        scheduleDate,
        startTime,
        endTime,
        classType,
      }),
      req.user!.fullName,
    );

    notifyAffectedUsersForSchedule({
      batchCode,
      teacherUserId,
      teacherName,
      title: `New Class Scheduled (${batchCode})`,
      body: `${course.title_en} on ${dayOfWeek}${scheduleDate ? ` (${scheduleDate})` : ''} at ${startTime}–${endTime} in ${classroom} with ${teacherName}.`,
    });

    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'ROUTINE_SCHEDULE_CREATED',
      targetType: 'class_schedule',
      targetId: String(newId),
      details: `${batchCode} · ${dayOfWeek} ${startTime}-${endTime} · ${classroom}`,
    });

    res.status(201).json({ ok: true, id: newId, warnings: check.warnings });
  });

  app.put('/api/routine/schedules/:id', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM class_schedules WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Class schedule not found.' });
      return;
    }

    const body = req.body || {};
    const courseId = String(body.courseId ?? existing.course_id).trim();
    const batchCode = String(body.batchCode ?? existing.batch_code).trim();
    const batchName = String(body.batchName ?? existing.batch_name).trim();
    const classroom = String(body.classroom ?? existing.classroom).trim();
    const dayOfWeek = String(body.dayOfWeek ?? existing.day_of_week).trim();
    const scheduleDate = String(body.scheduleDate ?? existing.schedule_date).trim();
    const startTime = normalizeTimeString(String(body.startTime ?? existing.start_time));
    const endTime = normalizeTimeString(String(body.endTime ?? existing.end_time));
    const classType = String(body.classType ?? existing.class_type).trim();
    const scheduleKind = body.scheduleKind
      ? body.scheduleKind === 'special'
        ? 'special'
        : 'recurring'
      : String(existing.schedule_kind);
    const isRecurring =
      body.isRecurring !== undefined
        ? body.isRecurring
          ? 1
          : 0
        : scheduleKind === 'recurring'
          ? 1
          : 0;
    const colorKey = VALID_COLORS.includes(body.colorKey)
      ? String(body.colorKey)
      : String(existing.color_key || 'sky');
    const instructions =
      body.instructions !== undefined ? String(body.instructions).trim() : String(existing.instructions || '');
    const allowOutsideHours = Boolean(body.allowOutsideHours);

    if (!VALID_DAYS.includes(dayOfWeek as (typeof VALID_DAYS)[number])) {
      res.status(400).json({ error: 'Invalid day of week.' });
      return;
    }
    if (!VALID_CLASS_TYPES.includes(classType as (typeof VALID_CLASS_TYPES)[number])) {
      res.status(400).json({ error: 'Invalid class type.' });
      return;
    }

    const course = db
      .prepare('SELECT id, title_bn, title_en FROM courses WHERE id = ?')
      .get(courseId) as { id: string; title_bn: string; title_en: string } | undefined;
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }

    const { teacherUserId, teacherName } = resolveTeacherIdentity(
      body.teacherUserId !== undefined ? body.teacherUserId : existing.teacher_user_id,
      body.teacherName !== undefined ? body.teacherName : existing.teacher_name,
    );
    if (!teacherName) {
      res.status(400).json({ error: 'Teacher name is required.' });
      return;
    }

    const check = evaluateScheduleConflicts({
      excludeId: id,
      dayOfWeek,
      scheduleDate,
      startTime,
      endTime,
      teacherUserId,
      teacherName,
      classroom,
      batchCode,
    });

    if (!check.validTime || check.conflicts.length > 0) {
      res.status(check.validTime ? 409 : 400).json({
        error: check.conflicts[0],
        conflicts: check.conflicts,
        warnings: check.warnings,
      });
      return;
    }
    if (check.warnings.length > 0 && !allowOutsideHours) {
      res.status(409).json({
        error: check.warnings[0],
        conflicts: [],
        warnings: check.warnings,
        requiresOverride: true,
      });
      return;
    }

    db.prepare(
      `UPDATE class_schedules SET
        course_id = ?, course_title_bn = ?, course_title_en = ?,
        batch_code = ?, batch_name = ?, teacher_user_id = ?, teacher_name = ?,
        classroom = ?, day_of_week = ?, schedule_date = ?,
        start_time = ?, end_time = ?, duration_minutes = ?,
        class_type = ?, schedule_kind = ?, is_recurring = ?,
        color_key = ?, instructions = ?, updated_at = datetime('now')
       WHERE id = ?`,
    ).run(
      course.id,
      course.title_bn,
      course.title_en,
      batchCode,
      batchName,
      teacherUserId,
      teacherName,
      classroom,
      dayOfWeek,
      scheduleDate,
      startTime,
      endTime,
      check.durationMinutes,
      classType,
      scheduleKind,
      isRecurring,
      colorKey,
      instructions,
      id,
    );

    db.prepare(
      `INSERT INTO class_schedule_history (schedule_id, action_type, reason, old_snapshot_json, new_snapshot_json, changed_by)
       VALUES (?, 'edited', ?, ?, ?, ?)`,
    ).run(
      id,
      String(body.editReason || 'Schedule updated by Admin'),
      JSON.stringify({
        dayOfWeek: existing.day_of_week,
        startTime: existing.start_time,
        endTime: existing.end_time,
        classroom: existing.classroom,
        teacherName: existing.teacher_name,
        batchCode: existing.batch_code,
      }),
      JSON.stringify({ dayOfWeek, startTime, endTime, classroom, teacherName, batchCode }),
      req.user!.fullName,
    );

    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'ROUTINE_SCHEDULE_UPDATED',
      targetType: 'class_schedule',
      targetId: String(id),
      details: `${batchCode} · ${dayOfWeek} ${startTime}-${endTime}`,
    });

    res.json({ ok: true, warnings: check.warnings });
  });

  // ---------------- 4. RESCHEDULE, CANCEL, COMPLETE, ARCHIVE, RESTORE, DELETE ----------------
  app.post('/api/routine/schedules/:id/reschedule', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM class_schedules WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Class schedule not found.' });
      return;
    }

    const body = req.body || {};
    const reason = String(body.reason || '').trim();
    if (reason.length < 3) {
      res.status(400).json({ error: 'A clear rescheduling reason is required.' });
      return;
    }

    const dayOfWeek = String(body.dayOfWeek || existing.day_of_week).trim();
    const scheduleDate = String(body.scheduleDate ?? existing.schedule_date).trim();
    const startTime = normalizeTimeString(String(body.startTime || existing.start_time));
    const endTime = normalizeTimeString(String(body.endTime || existing.end_time));
    const classroom = String(body.classroom || existing.classroom).trim();
    const allowOutsideHours = Boolean(body.allowOutsideHours);

    const { teacherUserId, teacherName } = resolveTeacherIdentity(
      body.teacherUserId !== undefined ? body.teacherUserId : existing.teacher_user_id,
      body.teacherName !== undefined ? body.teacherName : existing.teacher_name,
    );

    if (!VALID_DAYS.includes(dayOfWeek as (typeof VALID_DAYS)[number])) {
      res.status(400).json({ error: 'Invalid day of week.' });
      return;
    }

    const check = evaluateScheduleConflicts({
      excludeId: id,
      dayOfWeek,
      scheduleDate,
      startTime,
      endTime,
      teacherUserId,
      teacherName,
      classroom,
      batchCode: String(existing.batch_code),
    });

    if (!check.validTime || check.conflicts.length > 0) {
      res.status(check.validTime ? 409 : 400).json({
        error: check.conflicts[0],
        conflicts: check.conflicts,
        warnings: check.warnings,
      });
      return;
    }
    if (check.warnings.length > 0 && !allowOutsideHours) {
      res.status(409).json({
        error: check.warnings[0],
        conflicts: [],
        warnings: check.warnings,
        requiresOverride: true,
      });
      return;
    }

    const oldSnap = {
      dayOfWeek: existing.day_of_week,
      scheduleDate: existing.schedule_date,
      startTime: existing.start_time,
      endTime: existing.end_time,
      classroom: existing.classroom,
      teacherName: existing.teacher_name,
      status: existing.status,
    };
    const newSnap = {
      dayOfWeek,
      scheduleDate,
      startTime,
      endTime,
      classroom,
      teacherName,
      status: 'Rescheduled',
    };

    const noteSummary = `Moved from ${existing.day_of_week} ${existing.start_time}–${existing.end_time} (${existing.classroom}) to ${dayOfWeek}${scheduleDate ? ` ${scheduleDate}` : ''} ${startTime}–${endTime} (${classroom}). Reason: ${reason}`;

    db.prepare(
      `UPDATE class_schedules SET
        day_of_week = ?, schedule_date = ?, start_time = ?, end_time = ?,
        duration_minutes = ?, classroom = ?, teacher_user_id = ?, teacher_name = ?,
        status = 'Rescheduled', reschedule_note = ?, updated_at = datetime('now')
       WHERE id = ?`,
    ).run(
      dayOfWeek,
      scheduleDate,
      startTime,
      endTime,
      check.durationMinutes,
      classroom,
      teacherUserId,
      teacherName,
      noteSummary,
      id,
    );

    db.prepare(
      `INSERT INTO class_schedule_history (schedule_id, action_type, reason, old_snapshot_json, new_snapshot_json, changed_by)
       VALUES (?, 'rescheduled', ?, ?, ?, ?)`,
    ).run(id, reason, JSON.stringify(oldSnap), JSON.stringify(newSnap), req.user!.fullName);

    notifyAffectedUsersForSchedule({
      batchCode: String(existing.batch_code),
      teacherUserId,
      teacherName,
      title: `Class Rescheduled (${existing.batch_code})`,
      body: `${existing.course_title_en}: ${noteSummary}`,
    });

    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'ROUTINE_SCHEDULE_RESCHEDULED',
      targetType: 'class_schedule',
      targetId: String(id),
      details: noteSummary,
    });

    res.json({ ok: true, warnings: check.warnings });
  });

  app.post('/api/routine/schedules/:id/cancel', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM class_schedules WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Class schedule not found.' });
      return;
    }

    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 3) {
      res.status(400).json({ error: 'Please provide a cancellation reason.' });
      return;
    }
    const replacementNote = String(req.body?.replacementNote || '').trim();

    db.prepare(
      `UPDATE class_schedules SET
        status = 'Cancelled', cancel_reason = ?, reschedule_note = COALESCE(NULLIF(?, ''), reschedule_note),
        updated_at = datetime('now')
       WHERE id = ?`,
    ).run(reason, replacementNote, id);

    db.prepare(
      `INSERT INTO class_schedule_history (schedule_id, action_type, reason, old_snapshot_json, new_snapshot_json, changed_by)
       VALUES (?, 'cancelled', ?, ?, ?, ?)`,
    ).run(
      id,
      reason,
      JSON.stringify({
        dayOfWeek: existing.day_of_week,
        startTime: existing.start_time,
        endTime: existing.end_time,
        classroom: existing.classroom,
        status: existing.status,
      }),
      JSON.stringify({ status: 'Cancelled', cancelReason: reason, replacementNote }),
      req.user!.fullName,
    );

    notifyAffectedUsersForSchedule({
      batchCode: String(existing.batch_code),
      teacherUserId: existing.teacher_user_id ? Number(existing.teacher_user_id) : null,
      teacherName: String(existing.teacher_name),
      title: `Class Cancelled (${existing.batch_code})`,
      body: `${existing.course_title_en} on ${existing.day_of_week} (${existing.start_time}–${existing.end_time}) is cancelled. Reason: ${reason}${replacementNote ? ` · Replacement: ${replacementNote}` : ''}`,
    });

    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'ROUTINE_SCHEDULE_CANCELLED',
      targetType: 'class_schedule',
      targetId: String(id),
      details: `${existing.batch_code}: ${reason}`,
    });

    res.json({ ok: true });
  });

  app.post('/api/routine/schedules/:id/complete', requireAuth, requireRole('super_admin', 'teacher'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM class_schedules WHERE id = ?').get(id) as
      | {
          id: number;
          batch_code: string;
          teacher_user_id: number | null;
          teacher_name: string;
          status: string;
        }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Class schedule not found.' });
      return;
    }

    if (
      req.user!.role === 'teacher' &&
      !isTeacherAssignedToSchedule(existing, { id: req.user!.id, fullName: req.user!.fullName })
    ) {
      res.status(403).json({ error: 'Teachers can only mark their own assigned classes as completed.' });
      return;
    }

    const note = String(req.body?.note || 'Class conducted and marked completed.').trim();
    db.prepare(
      "UPDATE class_schedules SET status = 'Completed', updated_at = datetime('now') WHERE id = ?",
    ).run(id);

    db.prepare(
      `INSERT INTO class_schedule_history (schedule_id, action_type, reason, old_snapshot_json, new_snapshot_json, changed_by)
       VALUES (?, 'completed', ?, ?, ?, ?)`,
    ).run(
      id,
      note,
      JSON.stringify({ status: existing.status }),
      JSON.stringify({ status: 'Completed' }),
      req.user!.fullName,
    );

    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'ROUTINE_CLASS_COMPLETED',
      targetType: 'class_schedule',
      targetId: String(id),
      details: `${existing.batch_code} marked Completed`,
    });

    res.json({ ok: true });
  });

  app.post('/api/routine/schedules/:id/archive', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id, batch_code, is_archived FROM class_schedules WHERE id = ?').get(id) as
      | { id: number; batch_code: string; is_archived: number }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Class schedule not found.' });
      return;
    }
    db.prepare("UPDATE class_schedules SET is_archived = 1, updated_at = datetime('now') WHERE id = ?").run(id);
    db.prepare(
      `INSERT INTO class_schedule_history (schedule_id, action_type, reason, old_snapshot_json, new_snapshot_json, changed_by)
       VALUES (?, 'archived', 'Archived by Admin (historical records preserved)', '{}', '{"isArchived":1}', ?)`,
    ).run(id, req.user!.fullName);
    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'ROUTINE_SCHEDULE_ARCHIVED',
      targetType: 'class_schedule',
      targetId: String(id),
    });
    res.json({ ok: true });
  });

  app.post('/api/routine/schedules/:id/restore', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM class_schedules WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Class schedule not found.' });
      return;
    }

    const nextStatus = req.body?.resetStatus ? 'Scheduled' : String(existing.status || 'Scheduled');
    if (nextStatus === 'Scheduled' || nextStatus === 'Rescheduled') {
      const check = evaluateScheduleConflicts({
        excludeId: id,
        dayOfWeek: String(existing.day_of_week),
        scheduleDate: String(existing.schedule_date || ''),
        startTime: String(existing.start_time),
        endTime: String(existing.end_time),
        teacherUserId: existing.teacher_user_id ? Number(existing.teacher_user_id) : null,
        teacherName: String(existing.teacher_name),
        classroom: String(existing.classroom),
        batchCode: String(existing.batch_code),
      });
      if (check.conflicts.length > 0) {
        res.status(409).json({ error: check.conflicts[0], conflicts: check.conflicts });
        return;
      }
    }

    db.prepare(
      "UPDATE class_schedules SET is_archived = 0, status = ?, cancel_reason = CASE WHEN ? = 'Scheduled' THEN '' ELSE cancel_reason END, updated_at = datetime('now') WHERE id = ?",
    ).run(nextStatus, nextStatus, id);

    db.prepare(
      `INSERT INTO class_schedule_history (schedule_id, action_type, reason, old_snapshot_json, new_snapshot_json, changed_by)
       VALUES (?, 'restored', 'Restored by Admin', ?, ?, ?)`,
    ).run(
      id,
      JSON.stringify({ isArchived: existing.is_archived, status: existing.status }),
      JSON.stringify({ isArchived: 0, status: nextStatus }),
      req.user!.fullName,
    );
    res.json({ ok: true });
  });

  app.delete('/api/routine/schedules/:id', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id, batch_code, status FROM class_schedules WHERE id = ?').get(id) as
      | { id: number; batch_code: string; status: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Class schedule not found.' });
      return;
    }

    // Preserve historical class records: archive instead of destroying if sessions or non-draft history exist
    const sessionLinks = (
      db.prepare('SELECT COUNT(*) as c FROM class_sessions WHERE schedule_id = ?').get(id) as { c: number }
    ).c;

    if (sessionLinks > 0 || existing.status !== 'Scheduled') {
      db.prepare("UPDATE class_schedules SET is_archived = 1, updated_at = datetime('now') WHERE id = ?").run(id);
      db.prepare(
        `INSERT INTO class_schedule_history (schedule_id, action_type, reason, old_snapshot_json, new_snapshot_json, changed_by)
         VALUES (?, 'archived', 'Auto-archived to preserve historical class records', '{}', '{"isArchived":1}', ?)`,
      ).run(id, req.user!.fullName);
      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'ROUTINE_SCHEDULE_ARCHIVED',
        targetType: 'class_schedule',
        targetId: String(id),
        details: 'Preserved due to linked session/status history',
      });
      res.json({ ok: true, archived: true });
      return;
    }

    db.prepare('DELETE FROM class_schedules WHERE id = ?').run(id);
    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'ROUTINE_SCHEDULE_DELETED',
      targetType: 'class_schedule',
      targetId: String(id),
    });
    res.json({ ok: true, archived: false });
  });

  // ---------------- 5. CLASS SESSION RECORDS (Class-01, Class-02...) ----------------
  app.post('/api/routine/sessions', requireAuth, requireRole('super_admin', 'teacher'), (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const scheduleId = body.scheduleId ? Number(body.scheduleId) : null;
    let batchCode = String(body.batchCode || '').trim();
    let courseId = String(body.courseId || '').trim();
    let teacherName = String(body.teacherName || req.user!.fullName).trim();

    if (scheduleId) {
      const sch = db.prepare('SELECT * FROM class_schedules WHERE id = ?').get(scheduleId) as
        | {
            id: number;
            batch_code: string;
            course_id: string;
            teacher_user_id: number | null;
            teacher_name: string;
          }
        | undefined;
      if (!sch) {
        res.status(404).json({ error: 'Referenced class schedule not found.' });
        return;
      }
      if (
        req.user!.role === 'teacher' &&
        !isTeacherAssignedToSchedule(sch, { id: req.user!.id, fullName: req.user!.fullName })
      ) {
        res.status(403).json({ error: 'You can only log class sessions for your assigned classes.' });
        return;
      }
      batchCode = sch.batch_code;
      courseId = sch.course_id;
      teacherName = sch.teacher_name;
    } else if (req.user!.role === 'teacher') {
      // Verify teacher teaches at least one schedule for this batch
      const assigned = db
        .prepare('SELECT id, teacher_user_id, teacher_name FROM class_schedules WHERE batch_code = ? AND is_archived = 0')
        .all(batchCode) as Array<{ id: number; teacher_user_id: number | null; teacher_name: string }>;
      if (
        !assigned.some((s) =>
          isTeacherAssignedToSchedule(s, { id: req.user!.id, fullName: req.user!.fullName }),
        )
      ) {
        res.status(403).json({ error: 'You are not assigned to this batch.' });
        return;
      }
    }

    const sessionDate = String(body.sessionDate || new Date().toISOString().slice(0, 10)).trim();
    const topicsCovered = String(body.topicsCovered || '').trim();
    const lessonSummary = String(body.lessonSummary || '').trim();
    const homework = String(body.homework || '').trim();
    const nextClassTopic = String(body.nextClassTopic || '').trim();

    if (!batchCode || !topicsCovered) {
      res.status(400).json({ error: 'Batch code and topics covered are required.' });
      return;
    }
    if (!courseId) {
      const b = db.prepare('SELECT course_id FROM batches WHERE batch_code = ?').get(batchCode) as
        | { course_id: string }
        | undefined;
      courseId = b?.course_id || 'basic-computer';
    }

    const maxRow = db
      .prepare('SELECT COALESCE(MAX(class_number), 0) as m FROM class_sessions WHERE batch_code = ?')
      .get(batchCode) as { m: number };
    const classNumber =
      body.classNumber && Number(body.classNumber) > 0 ? Number(body.classNumber) : maxRow.m + 1;

    // Auto-calculate attendance summary from SQLite attendance table if omitted
    let attendanceSummary = String(body.attendanceSummary || '').trim();
    if (!attendanceSummary) {
      const attRows = db
        .prepare('SELECT status FROM attendance WHERE batch_code = ? AND att_date = ?')
        .all(batchCode, sessionDate) as Array<{ status: string }>;
      if (attRows.length > 0) {
        const present = attRows.filter((a) => a.status === 'Present' || a.status === 'Late').length;
        attendanceSummary = `${present}/${attRows.length} Present (${sessionDate})`;
      } else {
        const enrolledCount = (
          db
            .prepare("SELECT COUNT(*) as c FROM enrollments WHERE batch_code = ? AND status = 'active'")
            .get(batchCode) as { c: number }
        ).c;
        attendanceSummary = `0/${enrolledCount} marked yet (${sessionDate})`;
      }
    }

    const info = db
      .prepare(
        `INSERT INTO class_sessions (
          schedule_id, batch_code, course_id, class_number, session_date, teacher_name,
          topics_covered, lesson_summary, homework, next_class_topic, attendance_summary,
          created_by_user_id, created_by_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        scheduleId,
        batchCode,
        courseId,
        classNumber,
        sessionDate,
        teacherName,
        topicsCovered,
        lessonSummary,
        homework,
        nextClassTopic,
        attendanceSummary,
        req.user!.id,
        req.user!.fullName,
      );

    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'CLASS_SESSION_RECORDED',
      targetType: 'class_session',
      targetId: String(info.lastInsertRowid),
      details: `${batchCode} · Class-${String(classNumber).padStart(2, '0')} (${sessionDate})`,
    });

    res.status(201).json({ ok: true, id: Number(info.lastInsertRowid), classNumber, attendanceSummary });
  });

  // ---------------- 6. CLASS MATERIALS / PHOTOS / VIDEOS UPLOAD & PROTECTED DOWNLOAD ----------------
  app.post(
    '/api/routine/assets',
    requireAuth,
    requireRole('super_admin', 'teacher'),
    rateLimit(40, 60 * 60 * 1000),
    (req: AuthenticatedRequest, res) => {
      const body = req.body || {};
      const scheduleId = body.scheduleId ? Number(body.scheduleId) : null;
      const sessionId = body.sessionId ? Number(body.sessionId) : null;
      let batchCode = String(body.batchCode || '').trim();
      const assetKind = String(body.assetKind || '').trim();
      const title = String(body.title || '').trim();

      if (!['photo', 'document', 'video'].includes(assetKind)) {
        res.status(400).json({ error: 'Asset kind must be photo, document, or video.' });
        return;
      }
      if (!title) {
        res.status(400).json({ error: 'Asset title is required.' });
        return;
      }

      if (scheduleId) {
        const sch = db.prepare('SELECT id, batch_code, teacher_user_id, teacher_name FROM class_schedules WHERE id = ?').get(scheduleId) as
          | { id: number; batch_code: string; teacher_user_id: number | null; teacher_name: string }
          | undefined;
        if (!sch) {
          res.status(404).json({ error: 'Schedule not found.' });
          return;
        }
        if (
          req.user!.role === 'teacher' &&
          !isTeacherAssignedToSchedule(sch, { id: req.user!.id, fullName: req.user!.fullName })
        ) {
          res.status(403).json({ error: 'Teachers can only upload materials/photos to assigned classes.' });
          return;
        }
        batchCode = sch.batch_code;
      } else if (sessionId) {
        const sess = db.prepare('SELECT id, batch_code, teacher_name FROM class_sessions WHERE id = ?').get(sessionId) as
          | { id: number; batch_code: string; teacher_name: string }
          | undefined;
        if (!sess) {
          res.status(404).json({ error: 'Class session not found.' });
          return;
        }
        batchCode = sess.batch_code;
      }

      if (!batchCode) {
        res.status(400).json({ error: 'Batch code is required.' });
        return;
      }

      if (req.user!.role === 'teacher' && !scheduleId) {
        const assigned = db
          .prepare('SELECT id, teacher_user_id, teacher_name FROM class_schedules WHERE batch_code = ? AND is_archived = 0')
          .all(batchCode) as Array<{ id: number; teacher_user_id: number | null; teacher_name: string }>;
        if (
          !assigned.some((s) =>
            isTeacherAssignedToSchedule(s, { id: req.user!.id, fullName: req.user!.fullName }),
          )
        ) {
          res.status(403).json({ error: 'You are not assigned to this batch.' });
          return;
        }
      }

      try {
        let storedFilename = '';
        let mimeType = '';
        let externalUrl = '';

        if (assetKind === 'photo') {
          const saved = saveRoutinePhotoAsset(body.fileDataUrl);
          storedFilename = saved.storedFilename;
          mimeType = saved.mimeType;
        } else if (assetKind === 'document') {
          const saved = saveRoutineDocumentAsset(body.fileDataUrl);
          storedFilename = saved.storedFilename;
          mimeType = saved.mimeType;
        } else {
          externalUrl = validateExternalVideoUrl(body.externalUrl);
        }

        const info = db
          .prepare(
            `INSERT INTO class_session_assets (
              schedule_id, session_id, batch_code, asset_kind, title,
              stored_filename, mime_type, external_url, uploaded_by_user_id, uploaded_by_name
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            scheduleId,
            sessionId,
            batchCode,
            assetKind,
            title,
            storedFilename,
            mimeType,
            externalUrl,
            req.user!.id,
            req.user!.fullName,
          );

        writeAuditLog({
          actorId: req.user!.id,
          actorName: req.user!.fullName,
          actorRole: req.user!.role,
          action: 'ROUTINE_ASSET_UPLOADED',
          targetType: 'class_session_asset',
          targetId: String(info.lastInsertRowid),
          details: `${batchCode} · ${assetKind} · ${title}`,
        });

        res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Asset upload failed.' });
      }
    },
  );

  app.get('/api/routine/assets/:id/file', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const asset = db
      .prepare('SELECT id, batch_code, asset_kind, title, stored_filename, mime_type FROM class_session_assets WHERE id = ?')
      .get(id) as
      | {
          id: number;
          batch_code: string;
          asset_kind: string;
          title: string;
          stored_filename: string;
          mime_type: string;
        }
      | undefined;

    if (!asset || !asset.stored_filename) {
      res.status(404).json({ error: 'Routine file not found.' });
      return;
    }

    const role = req.user!.role;
    if (role === 'trainee') {
      const enrolled = db
        .prepare("SELECT id FROM enrollments WHERE student_user_id = ? AND batch_code = ? AND status = 'active'")
        .get(req.user!.id, asset.batch_code);
      if (!enrolled) {
        res.status(403).json({ error: 'You may only access files belonging to your enrolled batch.' });
        return;
      }
    } else if (role === 'teacher') {
      const assigned = db
        .prepare('SELECT teacher_user_id, teacher_name FROM class_schedules WHERE batch_code = ? AND is_archived = 0')
        .all(asset.batch_code) as Array<{ teacher_user_id: number | null; teacher_name: string }>;
      if (
        !assigned.some((s) =>
          isTeacherAssignedToSchedule(s, { id: req.user!.id, fullName: req.user!.fullName }),
        )
      ) {
        res.status(403).json({ error: 'Forbidden for unassigned batches.' });
        return;
      }
    }

    const buf = readRoutineAssetFile(asset.stored_filename);
    if (!buf) {
      res.status(404).json({ error: 'Asset file missing on disk.' });
      return;
    }

    const safeExt = asset.stored_filename.split('.').pop() || 'bin';
    const safeTitle = asset.title.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 60) || 'class-file';
    res.setHeader('Content-Type', asset.mime_type || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (asset.asset_kind === 'document') {
      res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}.${safeExt}"`);
    } else {
      res.setHeader('Content-Disposition', `inline; filename="${safeTitle}.${safeExt}"`);
    }
    res.send(buf);
  });

  // ---------------- 7. TEACHER SCHEDULE CHANGE REQUESTS ----------------
  app.post('/api/routine/change-requests', requireAuth, requireRole('teacher', 'super_admin'), (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const scheduleId = Number(body.scheduleId);
    const reason = String(body.reason || '').trim();
    if (!scheduleId || reason.length < 3) {
      res.status(400).json({ error: 'Schedule ID and reason are required.' });
      return;
    }

    const sch = db.prepare('SELECT * FROM class_schedules WHERE id = ?').get(scheduleId) as
      | { id: number; batch_code: string; teacher_user_id: number | null; teacher_name: string }
      | undefined;
    if (!sch) {
      res.status(404).json({ error: 'Schedule not found.' });
      return;
    }
    if (
      req.user!.role === 'teacher' &&
      !isTeacherAssignedToSchedule(sch, { id: req.user!.id, fullName: req.user!.fullName })
    ) {
      res.status(403).json({ error: 'You can only request schedule changes for your assigned classes.' });
      return;
    }

    const reqDay = String(body.requestedDay || '').trim();
    const reqDate = String(body.requestedDate || '').trim();
    const reqStart = body.requestedStartTime ? normalizeTimeString(String(body.requestedStartTime)) : '';
    const reqEnd = body.requestedEndTime ? normalizeTimeString(String(body.requestedEndTime)) : '';
    const reqRoom = String(body.requestedClassroom || '').trim();

    const info = db
      .prepare(
        `INSERT INTO routine_change_requests (
          schedule_id, teacher_user_id, teacher_name,
          requested_day, requested_date, requested_start_time, requested_end_time,
          requested_classroom, reason
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        scheduleId,
        req.user!.id,
        req.user!.fullName,
        reqDay,
        reqDate,
        reqStart,
        reqEnd,
        reqRoom,
        reason,
      );

    // Notify Super Admin via Smart Notification Service
    const admin = db.prepare("SELECT id FROM users WHERE role = 'super_admin' LIMIT 1").get() as
      | { id: number }
      | undefined;
    createSmartNotification({
      notifType: 'enrollment_request',
      category: 'routine',
      priority: 'Important',
      targetRole: 'super_admin',
      targetUserId: admin?.id ?? null,
      title: `রুটিন পরিবর্তনের অনুরোধ (${sch.batch_code})`,
      body: `${req.user!.fullName} ${reqDay || 'বর্তমান দিন'} ${reqStart && reqEnd ? `${reqStart}-${reqEnd}` : ''} (${reqRoom || 'একই রুম'})-এ ক্লাস পরিবর্তনের অনুরোধ করেছেন। কারণ: ${reason}`,
      batchCode: sch.batch_code,
      teacherUserId: req.user!.id,
      teacherName: req.user!.fullName,
      relatedEntityType: 'routine_change_request',
      relatedEntityId: String(info.lastInsertRowid),
      actionTab: 'routine',
      statusLabel: 'Pending',
    });

    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'ROUTINE_CHANGE_REQUESTED',
      targetType: 'routine_change_request',
      targetId: String(info.lastInsertRowid),
      details: `${sch.batch_code}: ${reason}`,
    });

    res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
  });

  app.put('/api/routine/change-requests/:id', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const reqRow = db.prepare('SELECT * FROM routine_change_requests WHERE id = ?').get(id) as
      | {
          id: number;
          schedule_id: number;
          teacher_user_id: number;
          teacher_name: string;
          requested_day: string;
          requested_date: string;
          requested_start_time: string;
          requested_end_time: string;
          requested_classroom: string;
          reason: string;
        }
      | undefined;
    if (!reqRow) {
      res.status(404).json({ error: 'Change request not found.' });
      return;
    }

    const status = req.body?.status === 'Approved' ? 'Approved' : 'Rejected';
    const adminNote = String(req.body?.adminNote || '').trim();

    if (status === 'Approved' && req.body?.applyChange !== false) {
      const sch = db.prepare('SELECT * FROM class_schedules WHERE id = ?').get(reqRow.schedule_id) as
        | Record<string, unknown>
        | undefined;
      if (sch) {
        const nextDay = reqRow.requested_day || String(sch.day_of_week);
        const nextDate = reqRow.requested_date || String(sch.schedule_date || '');
        const nextStart = reqRow.requested_start_time || String(sch.start_time);
        const nextEnd = reqRow.requested_end_time || String(sch.end_time);
        const nextRoom = reqRow.requested_classroom || String(sch.classroom);

        const check = evaluateScheduleConflicts({
          excludeId: reqRow.schedule_id,
          dayOfWeek: nextDay,
          scheduleDate: nextDate,
          startTime: nextStart,
          endTime: nextEnd,
          teacherUserId: sch.teacher_user_id ? Number(sch.teacher_user_id) : null,
          teacherName: String(sch.teacher_name),
          classroom: nextRoom,
          batchCode: String(sch.batch_code),
        });
        if (!check.validTime || check.conflicts.length > 0) {
          res.status(409).json({ error: check.conflicts[0], conflicts: check.conflicts });
          return;
        }

        const noteSummary = `Approved teacher request: moved to ${nextDay}${nextDate ? ` ${nextDate}` : ''} ${nextStart}–${nextEnd} (${nextRoom}). Reason: ${reqRow.reason}`;
        db.prepare(
          `UPDATE class_schedules SET
            day_of_week = ?, schedule_date = ?, start_time = ?, end_time = ?,
            duration_minutes = ?, classroom = ?, status = 'Rescheduled',
            reschedule_note = ?, updated_at = datetime('now')
           WHERE id = ?`,
        ).run(
          nextDay,
          nextDate,
          nextStart,
          nextEnd,
          check.durationMinutes,
          nextRoom,
          noteSummary,
          reqRow.schedule_id,
        );

        db.prepare(
          `INSERT INTO class_schedule_history (schedule_id, action_type, reason, old_snapshot_json, new_snapshot_json, changed_by)
           VALUES (?, 'rescheduled', ?, ?, ?, ?)`,
        ).run(
          reqRow.schedule_id,
          reqRow.reason,
          JSON.stringify({
            dayOfWeek: sch.day_of_week,
            startTime: sch.start_time,
            endTime: sch.end_time,
            classroom: sch.classroom,
          }),
          JSON.stringify({ dayOfWeek: nextDay, startTime: nextStart, endTime: nextEnd, classroom: nextRoom }),
          req.user!.fullName,
        );

        notifyAffectedUsersForSchedule({
          batchCode: String(sch.batch_code),
          teacherUserId: sch.teacher_user_id ? Number(sch.teacher_user_id) : null,
          teacherName: String(sch.teacher_name),
          title: `Class Rescheduled (${sch.batch_code})`,
          body: noteSummary,
        });
      }
    }

    db.prepare('UPDATE routine_change_requests SET status = ?, admin_note = ? WHERE id = ?').run(
      status,
      adminNote,
      id,
    );

    createSmartNotification({
      notifType: 'routine_update',
      category: 'routine',
      priority: 'Normal',
      targetRole: 'teacher',
      targetUserId: reqRow.teacher_user_id,
      title: `Schedule Request ${status}`,
      body: `Your schedule change request was ${status.toLowerCase()} by ${req.user!.fullName}.${adminNote ? ` Note: ${adminNote}` : ''}`,
      teacherUserId: reqRow.teacher_user_id,
      teacherName: reqRow.teacher_name,
      relatedEntityType: 'routine_change_request',
      relatedEntityId: String(id),
      actionTab: 'routine',
      statusLabel: status,
    });

    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'ROUTINE_CHANGE_REQUEST_DECIDED',
      targetType: 'routine_change_request',
      targetId: String(id),
      details: `${status}${adminNote ? `: ${adminNote}` : ''}`,
    });

    res.json({ ok: true });
  });

  // ---------------- 8. HOLIDAYS, SPECIAL SCHEDULES & OPERATING HOURS (ADMIN) ----------------
  app.post('/api/routine/holidays', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const holidayDate = String(body.holidayDate || '').trim();
    const title = String(body.title || '').trim();
    const kind = ['Holiday', 'Special Schedule', 'Exam Day'].includes(String(body.kind))
      ? String(body.kind)
      : 'Holiday';
    const note = String(body.note || '').trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(holidayDate) || !title) {
      res.status(400).json({ error: 'Valid YYYY-MM-DD date and title are required.' });
      return;
    }

    db.prepare(
      `INSERT INTO routine_holidays (holiday_date, title, kind, note, created_by)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(holiday_date) DO UPDATE SET title = excluded.title, kind = excluded.kind, note = excluded.note`,
    ).run(holidayDate, title, kind, note, req.user!.fullName);

    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'ROUTINE_HOLIDAY_SAVED',
      targetType: 'routine_holiday',
      targetId: holidayDate,
      details: `${kind}: ${title}`,
    });

    res.status(201).json({ ok: true });
  });

  app.delete('/api/routine/holidays/:id', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM routine_holidays WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  app.put('/api/routine/operating-hours', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const openTime = normalizeTimeString(String(body.openTime || '08:00'));
    const closeTime = normalizeTimeString(String(body.closeTime || '21:30'));
    const operatingDays = Array.isArray(body.operatingDays)
      ? body.operatingDays.filter((d: unknown) => VALID_DAYS.includes(String(d) as (typeof VALID_DAYS)[number]))
      : ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];

    const oMin = parseTimeMinutes(openTime);
    const cMin = parseTimeMinutes(closeTime);
    if (oMin === null || cMin === null || cMin <= oMin || operatingDays.length === 0) {
      res.status(400).json({ error: 'Valid opening/closing times and at least one operating day are required.' });
      return;
    }

    const cfg: OperatingHoursConfig = { openTime, closeTime, operatingDays };
    db.prepare(
      `INSERT INTO cms_settings (key, value_json, updated_at)
       VALUES ('routine_operating_hours', ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
    ).run(JSON.stringify(cfg));

    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'ROUTINE_OPERATING_HOURS_UPDATED',
      targetType: 'cms_settings',
      targetId: 'routine_operating_hours',
      details: `${openTime}-${closeTime} (${operatingDays.join(', ')})`,
    });

    res.json({ ok: true, operatingHours: cfg });
  });
}
