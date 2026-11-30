import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  Calendar,
  CalendarX2,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Filter,
  History,
  Image as ImageIcon,
  Layers,
  List,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  Upload,
  Users,
  Video,
  XCircle,
} from 'lucide-react';
import { INSTITUTION_INFO } from '../data/onnorokomData';
import { apiRequest } from '../lib/api';
import { downloadClassRoutinePdf, RoutinePdfRow } from '../lib/credentialPdf';
import { printTargetElement } from '../lib/printTarget';
import { Language } from '../types/onnorokom';
import { PortalUser } from './PortalAuthPage';

interface ClassRoutinePanelProps {
  lang: Language;
  token: string;
  user: PortalUser;
  onRefreshNotices?: () => void;
}

interface ScheduleItem {
  id: number;
  course_id: string;
  course_title_bn: string;
  course_title_en: string;
  batch_code: string;
  batch_name: string;
  teacher_user_id: number | null;
  teacher_name: string;
  classroom: string;
  day_of_week: string;
  schedule_date: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  class_type: 'Theory' | 'Practical' | 'Exam' | 'Workshop';
  schedule_kind: 'recurring' | 'special';
  is_recurring: number;
  status: 'Scheduled' | 'Completed' | 'Cancelled' | 'Rescheduled';
  cancel_reason: string;
  reschedule_note: string;
  color_key: string;
  instructions: string;
  is_archived: number;
}

interface SessionItem {
  id: number;
  schedule_id: number | null;
  batch_code: string;
  course_id: string;
  class_number: number;
  session_date: string;
  teacher_name: string;
  topics_covered: string;
  lesson_summary: string;
  homework: string;
  next_class_topic: string;
  attendance_summary: string;
  created_by_name: string;
  created_at: string;
}

interface AssetItem {
  id: number;
  schedule_id: number | null;
  session_id: number | null;
  batch_code: string;
  asset_kind: 'photo' | 'document' | 'video';
  title: string;
  stored_filename: string;
  mime_type: string;
  external_url: string;
  uploaded_by_name: string;
  created_at: string;
}

interface HistoryItem {
  id: number;
  schedule_id: number;
  action_type: string;
  reason: string;
  changed_by: string;
  created_at: string;
  batch_code: string;
  course_title_en: string;
  day_of_week: string;
  start_time: string;
  end_time: string;
}

interface HolidayItem {
  id: number;
  holiday_date: string;
  title: string;
  kind: 'Holiday' | 'Special Schedule' | 'Exam Day';
  note: string;
}

interface ChangeRequestItem {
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
  status: 'Pending' | 'Approved' | 'Rejected';
  admin_note: string;
  batch_code: string;
  course_title_en: string;
  day_of_week: string;
  start_time: string;
  end_time: string;
  classroom: string;
  created_at: string;
}

interface WorkspaceResponse {
  role: string;
  operatingHours: {
    openTime: string;
    closeTime: string;
    operatingDays: string[];
  };
  holidays: HolidayItem[];
  courses: Array<{ id: string; code: string; title_bn: string; title_en: string }>;
  batches: Array<{
    id: number;
    batch_code: string;
    course_id: string;
    course_title_bn: string;
    course_title_en: string;
    instructor_name: string;
    room: string;
    time_slot: string;
  }>;
  teachers: Array<{ id: number; full_name: string; role: string; student_id_code: string }>;
  schedules: ScheduleItem[];
  history: HistoryItem[];
  sessions: SessionItem[];
  assets: AssetItem[];
  changeRequests: ChangeRequestItem[];
  assignedStudents: Array<{
    student_id_code: string;
    student_name: string;
    batch_code: string;
    course_title: string;
    status: string;
  }>;
  myEnrollments?: Array<{ batch_code: string; course_id: string; course_title: string }>;
}

const WEEK_DAYS = [
  'Saturday',
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
] as const;

const DAY_LABELS_BN: Record<string, string> = {
  Saturday: 'শনিবার',
  Sunday: 'রবিবার',
  Monday: 'সোমবার',
  Tuesday: 'মঙ্গলবার',
  Wednesday: 'বুধবার',
  Thursday: 'বৃহস্পতিবার',
  Friday: 'শুক্রবার',
};

const COLOR_CARD_STYLES: Record<string, string> = {
  sky: 'border-l-4 border-l-sky-600 bg-sky-50/70 dark:bg-sky-950/25',
  indigo: 'border-l-4 border-l-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/25',
  emerald: 'border-l-4 border-l-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/25',
  amber: 'border-l-4 border-l-amber-600 bg-amber-50/70 dark:bg-amber-950/25',
  violet: 'border-l-4 border-l-violet-600 bg-violet-50/70 dark:bg-violet-950/25',
  rose: 'border-l-4 border-l-rose-600 bg-rose-50/70 dark:bg-rose-950/25',
};

const STATUS_BADGE: Record<string, string> = {
  Scheduled: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200',
  Completed: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200',
  Cancelled: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200',
  Rescheduled: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200',
};

function todayDayName(): string {
  const idx = new Date().getDay();
  const map = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return map[idx] || 'Saturday';
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

export function ClassRoutinePanel({ lang, token, user, onRefreshNotices }: ClassRoutinePanelProps) {
  const isAdmin = user.role === 'super_admin';
  const isTeacher = user.role === 'teacher';
  const isTrainee = user.role === 'trainee';

  const [data, setData] = useState<WorkspaceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [includeArchived, setIncludeArchived] = useState(false);

  const routinePrintRef = useRef<HTMLDivElement>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'sessions' | 'ops'>('grid');
  const [mobileDay, setMobileDay] = useState<string>(todayDayName());

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCourse, setFilterCourse] = useState('ALL');
  const [filterBatch, setFilterBatch] = useState('ALL');
  const [filterTeacher, setFilterTeacher] = useState('ALL');
  const [filterRoom, setFilterRoom] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterDate, setFilterDate] = useState('');

  const [flashMsg, setFlashMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Admin Create/Edit Modal state
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [editingScheduleId, setEditingScheduleId] = useState<number | null>(null);
  const [fCourseId, setFCourseId] = useState('basic-computer');
  const [fBatchCode, setFBatchCode] = useState('BC-2605');
  const [fBatchName, setFBatchName] = useState('Batch BC-2605');
  const [fTeacherName, setFTeacherName] = useState(INSTITUTION_INFO.ceoName);
  const [fTeacherUserId, setFTeacherUserId] = useState('');
  const [fRoom, setFRoom] = useState('Lab 01');
  const [fDay, setFDay] = useState<string>('Saturday');
  const [fDate, setFDate] = useState('');
  const [fStart, setFStart] = useState('15:00');
  const [fEnd, setFEnd] = useState('16:30');
  const [fClassType, setFClassType] = useState<'Theory' | 'Practical' | 'Exam' | 'Workshop'>('Practical');
  const [fKind, setFKind] = useState<'recurring' | 'special'>('recurring');
  const [fColor, setFColor] = useState('sky');
  const [fInstructions, setFInstructions] = useState('');
  const [fAllowOverride, setFAllowOverride] = useState(false);
  const [conflictPreview, setConflictPreview] = useState<{
    conflicts: string[];
    warnings: string[];
    durationMinutes: number;
    validTime: boolean;
  } | null>(null);

  // Reschedule / Cancel modal state
  const [actionModal, setActionModal] = useState<{
    mode: 'reschedule' | 'cancel';
    schedule: ScheduleItem;
  } | null>(null);
  const [actDay, setActDay] = useState('Saturday');
  const [actDate, setActDate] = useState('');
  const [actStart, setActStart] = useState('15:00');
  const [actEnd, setActEnd] = useState('16:30');
  const [actRoom, setActRoom] = useState('Lab 01');
  const [actReason, setActReason] = useState('');
  const [actReplacementNote, setActReplacementNote] = useState('');
  const [actOverride, setActOverride] = useState(false);

  // Session Log modal/form state
  const [sessScheduleId, setSessScheduleId] = useState('');
  const [sessBatchCode, setSessBatchCode] = useState('');
  const [sessDate, setSessDate] = useState(new Date().toISOString().slice(0, 10));
  const [sessTopics, setSessTopics] = useState('');
  const [sessSummary, setSessSummary] = useState('');
  const [sessHomework, setSessHomework] = useState('');
  const [sessNextTopic, setSessNextTopic] = useState('');

  // Asset Upload state
  const [assetScheduleId, setAssetScheduleId] = useState('');
  const [assetSessionId, setAssetSessionId] = useState('');
  const [assetBatchCode, setAssetBatchCode] = useState('');
  const [assetKind, setAssetKind] = useState<'photo' | 'document' | 'video'>('document');
  const [assetTitle, setAssetTitle] = useState('');
  const [assetVideoUrl, setAssetVideoUrl] = useState('');
  const [assetDataUrl, setAssetDataUrl] = useState('');

  // Teacher Schedule Change Request form state
  const [reqScheduleId, setReqScheduleId] = useState('');
  const [reqDay, setReqDay] = useState('');
  const [reqDate, setReqDate] = useState('');
  const [reqStart, setReqStart] = useState('');
  const [reqEnd, setReqEnd] = useState('');
  const [reqRoom, setReqRoom] = useState('');
  const [reqReason, setReqReason] = useState('');

  // Admin Holiday & Hours state
  const [holDate, setHolDate] = useState('');
  const [holTitle, setHolTitle] = useState('');
  const [holKind, setHolKind] = useState<'Holiday' | 'Special Schedule' | 'Exam Day'>('Holiday');
  const [holNote, setHolNote] = useState('');
  const [ohOpen, setOhOpen] = useState('08:00');
  const [ohClose, setOhClose] = useState('21:30');
  const [ohDays, setOhDays] = useState<string[]>([
    'Saturday',
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
  ]);

  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<{ title: string; url: string } | null>(null);

  const flash = (msg: string) => {
    setErrorMsg(null);
    setFlashMsg(msg);
  };
  const fail = (err: unknown) => {
    setFlashMsg(null);
    setErrorMsg(err instanceof Error ? err.message : 'Operation failed.');
  };

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const url = isAdmin && includeArchived ? '/api/routine/workspace?includeArchived=1' : '/api/routine/workspace';
      const payload = await apiRequest<WorkspaceResponse>(url, { token });
      setData(payload);
      setOhOpen(payload.operatingHours.openTime);
      setOhClose(payload.operatingHours.closeTime);
      setOhDays(payload.operatingHours.operatingDays);
      if (!sessBatchCode && payload.batches.length > 0) {
        setSessBatchCode(payload.batches[0].batch_code);
        setAssetBatchCode(payload.batches[0].batch_code);
      }
      if (!reqScheduleId && payload.schedules.length > 0) {
        setReqScheduleId(String(payload.schedules[0].id));
      }
    } catch (err) {
      fail(err);
    } finally {
      setLoading(false);
    }
  }, [token, isAdmin, includeArchived]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // Live conflict check while Admin edits schedule modal
  useEffect(() => {
    if (!isAdmin || !scheduleModalOpen) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest<{
          conflicts: string[];
          warnings: string[];
          durationMinutes: number;
          validTime: boolean;
        }>('/api/routine/check-conflicts', {
          method: 'POST',
          token,
          body: {
            excludeId: editingScheduleId || undefined,
            dayOfWeek: fDay,
            scheduleDate: fDate,
            startTime: fStart,
            endTime: fEnd,
            teacherUserId: fTeacherUserId ? Number(fTeacherUserId) : undefined,
            teacherName: fTeacherName,
            classroom: fRoom,
            batchCode: fBatchCode,
          },
        });
        if (active) setConflictPreview(res);
      } catch {
        // ignore preview errors
      }
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    isAdmin,
    scheduleModalOpen,
    editingScheduleId,
    fDay,
    fDate,
    fStart,
    fEnd,
    fTeacherUserId,
    fTeacherName,
    fRoom,
    fBatchCode,
    token,
  ]);

  const schedules = data?.schedules || [];
  const sessions = data?.sessions || [];
  const assets = data?.assets || [];
  const holidays = data?.holidays || [];
  const history = data?.history || [];
  const changeRequests = data?.changeRequests || [];

  const uniqueTeachers = useMemo(
    () => Array.from(new Set(schedules.map((s) => s.teacher_name))).sort(),
    [schedules],
  );
  const uniqueRooms = useMemo(
    () => Array.from(new Set(schedules.map((s) => s.classroom))).sort(),
    [schedules],
  );
  const uniqueBatchCodes = useMemo(
    () => Array.from(new Set(schedules.map((s) => s.batch_code))).sort(),
    [schedules],
  );

  const filteredSchedules = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return schedules.filter((s) => {
      if (filterCourse !== 'ALL' && s.course_id !== filterCourse) return false;
      if (filterBatch !== 'ALL' && s.batch_code !== filterBatch) return false;
      if (filterTeacher !== 'ALL' && s.teacher_name !== filterTeacher) return false;
      if (filterRoom !== 'ALL' && s.classroom !== filterRoom) return false;
      if (filterStatus !== 'ALL' && s.status !== filterStatus) return false;
      if (filterDate && s.schedule_date && s.schedule_date !== filterDate) return false;
      if (q) {
        const hay = `${s.course_title_en} ${s.course_title_bn} ${s.batch_code} ${s.teacher_name} ${s.classroom} ${s.class_type}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [schedules, searchTerm, filterCourse, filterBatch, filterTeacher, filterRoom, filterStatus, filterDate]);

  const todayName = todayDayName();
  const studentTodayClasses = useMemo(
    () => filteredSchedules.filter((s) => s.day_of_week === todayName && s.is_archived === 0),
    [filteredSchedules, todayName],
  );
  const studentAlerts = useMemo(
    () =>
      filteredSchedules.filter(
        (s) => s.status === 'Cancelled' || s.status === 'Rescheduled',
      ),
    [filteredSchedules],
  );

  const openCreateModal = () => {
    const firstBatch = data?.batches[0];
    setEditingScheduleId(null);
    setFCourseId(firstBatch?.course_id || data?.courses[0]?.id || 'basic-computer');
    setFBatchCode(firstBatch?.batch_code || 'BC-2605');
    setFBatchName(firstBatch ? `Batch ${firstBatch.batch_code}` : 'Batch BC-2605');
    setFTeacherName(firstBatch?.instructor_name || INSTITUTION_INFO.ceoName);
    setFTeacherUserId('');
    setFRoom(firstBatch?.room || 'Lab 01');
    setFDay('Saturday');
    setFDate('');
    setFStart('17:00');
    setFEnd('18:30');
    setFClassType('Practical');
    setFKind('recurring');
    setFColor('sky');
    setFInstructions('');
    setFAllowOverride(false);
    setConflictPreview(null);
    setScheduleModalOpen(true);
  };

  const openEditModal = (s: ScheduleItem) => {
    setEditingScheduleId(s.id);
    setFCourseId(s.course_id);
    setFBatchCode(s.batch_code);
    setFBatchName(s.batch_name);
    setFTeacherName(s.teacher_name);
    setFTeacherUserId(s.teacher_user_id ? String(s.teacher_user_id) : '');
    setFRoom(s.classroom);
    setFDay(s.day_of_week);
    setFDate(s.schedule_date || '');
    setFStart(s.start_time);
    setFEnd(s.end_time);
    setFClassType(s.class_type);
    setFKind(s.schedule_kind);
    setFColor(s.color_key || 'sky');
    setFInstructions(s.instructions || '');
    setFAllowOverride(false);
    setConflictPreview(null);
    setScheduleModalOpen(true);
  };

  const handleSaveSchedule = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        courseId: fCourseId,
        batchCode: fBatchCode,
        batchName: fBatchName,
        teacherUserId: fTeacherUserId ? Number(fTeacherUserId) : undefined,
        teacherName: fTeacherName,
        classroom: fRoom,
        dayOfWeek: fDay,
        scheduleDate: fDate,
        startTime: fStart,
        endTime: fEnd,
        classType: fClassType,
        scheduleKind: fKind,
        isRecurring: fKind === 'recurring',
        colorKey: fColor,
        instructions: fInstructions,
        allowOutsideHours: fAllowOverride,
      };
      if (editingScheduleId) {
        await apiRequest(`/api/routine/schedules/${editingScheduleId}`, {
          method: 'PUT',
          token,
          body: payload,
        });
        flash('Class schedule updated successfully.');
      } else {
        await apiRequest('/api/routine/schedules', {
          method: 'POST',
          token,
          body: payload,
        });
        flash('New class schedule created and notifications sent.');
      }
      setScheduleModalOpen(false);
      await loadWorkspace();
      onRefreshNotices?.();
    } catch (err) {
      fail(err);
    }
  };

  const handleConfirmRescheduleOrCancel = async (e: FormEvent) => {
    e.preventDefault();
    if (!actionModal) return;
    try {
      if (actionModal.mode === 'reschedule') {
        await apiRequest(`/api/routine/schedules/${actionModal.schedule.id}/reschedule`, {
          method: 'POST',
          token,
          body: {
            dayOfWeek: actDay,
            scheduleDate: actDate,
            startTime: actStart,
            endTime: actEnd,
            classroom: actRoom,
            reason: actReason,
            allowOutsideHours: actOverride,
          },
        });
        flash(`Batch ${actionModal.schedule.batch_code} class rescheduled & participants notified.`);
      } else {
        await apiRequest(`/api/routine/schedules/${actionModal.schedule.id}/cancel`, {
          method: 'POST',
          token,
          body: {
            reason: actReason,
            replacementNote: actReplacementNote,
          },
        });
        flash(`Batch ${actionModal.schedule.batch_code} class marked Cancelled & participants notified.`);
      }
      setActionModal(null);
      await loadWorkspace();
      onRefreshNotices?.();
    } catch (err) {
      fail(err);
    }
  };

  const handleOpenAssetFile = async (asset: AssetItem) => {
    if (asset.asset_kind === 'video' && asset.external_url) {
      window.open(asset.external_url, '_blank', 'noopener,noreferrer');
      return;
    }
    try {
      const res = await fetch(`/api/routine/assets/${asset.id}/file`, {
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'include',
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `Download failed (${res.status})`);
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      if (asset.asset_kind === 'photo') {
        setPreviewPhotoUrl({ title: asset.title, url: objUrl });
      } else {
        const a = document.createElement('a');
        a.href = objUrl;
        const ext = asset.stored_filename.split('.').pop() || 'pdf';
        a.download = `${asset.title.replace(/[^a-zA-Z0-9._-]+/g, '-')}.${ext}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
      }
    } catch (err) {
      fail(err);
    }
  };

  const handleDownloadPdf = async (mode: 'weekly' | 'batch' | 'teacher' | 'student') => {
    let rowsSource = filteredSchedules.filter((s) => s.is_archived === 0);
    let scopeLabel = 'All Active Batches (Sat–Fri)';
    if (mode === 'batch') {
      const targetBatch = filterBatch !== 'ALL' ? filterBatch : uniqueBatchCodes[0] || 'ALL';
      if (targetBatch !== 'ALL') {
        rowsSource = rowsSource.filter((s) => s.batch_code === targetBatch);
        scopeLabel = `Batch ${targetBatch}`;
      }
    } else if (mode === 'teacher') {
      const targetTeacher =
        isTeacher
          ? user.fullName
          : filterTeacher !== 'ALL'
            ? filterTeacher
            : uniqueTeachers[0] || user.fullName;
      rowsSource = rowsSource.filter(
        (s) => s.teacher_name.toLowerCase() === targetTeacher.toLowerCase(),
      );
      scopeLabel = `Instructor: ${targetTeacher}`;
    } else if (mode === 'student') {
      scopeLabel = isTrainee
        ? `${user.fullName} (${user.studentIdCode || 'Trainee'})`
        : filterBatch !== 'ALL'
          ? `Student Routine · Batch ${filterBatch}`
          : 'Student Routine Summary';
    }

    const pdfRows: RoutinePdfRow[] = rowsSource.map((s) => ({
      dayOfWeek: s.day_of_week,
      scheduleDate: s.schedule_date || undefined,
      startTime: s.start_time,
      endTime: s.end_time,
      durationMinutes: s.duration_minutes,
      courseTitle: s.course_title_en,
      batchCode: s.batch_code,
      teacherName: s.teacher_name,
      classroom: s.classroom,
      classType: s.class_type,
      status: s.status,
      note:
        s.status === 'Cancelled'
          ? s.cancel_reason
          : s.status === 'Rescheduled'
            ? s.reschedule_note
            : s.instructions,
    }));

    try {
      await downloadClassRoutinePdf({
        mode,
        scopeLabel,
        rows: pdfRows,
        holidays: holidays.map((h) => ({ holidayDate: h.holiday_date, title: h.title, kind: h.kind })),
        operatingHoursLabel: data
          ? `${data.operatingHours.openTime}–${data.operatingHours.closeTime}`
          : undefined,
        generatedBy: user.fullName,
      });
      flash(`Downloaded branded ${mode.toUpperCase()} Class Routine PDF.`);
    } catch (err) {
      fail(err);
    }
  };

  if (loading && !data) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500">
        Loading Interactive Class Routine &amp; Scheduling Workspace...
      </div>
    );
  }

  return (
    <div ref={routinePrintRef} className="print-area space-y-5">
      {/* Header & PDF Actions */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
              {isAdmin
                ? lang === 'bn'
                  ? 'অ্যাডমিন ক্লাস রুটিন ও শিডিউল ম্যানেজমেন্ট'
                  : 'Admin Class Routine & Schedule Management'
                : isTeacher
                  ? lang === 'bn'
                    ? 'প্রশিক্ষকের সাপ্তাহিক ক্লাস রুটিন ও ক্লাস লগ'
                    : 'Instructor Routine, Sessions & Change Requests'
                  : lang === 'bn'
                    ? 'শিক্ষার্থীর ব্যাচ ভিত্তিক ক্লাস রুটিন'
                    : 'My Active Batch Class Routine & Lesson Records'}
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-[#0B2447] dark:text-white mt-0.5 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-sky-600 shrink-0" />
              <span>
                {lang === 'bn'
                  ? 'ইন্টারঅ্যাক্টিভ সাপ্তাহিক ক্লাস রুটিন (শনি – শুক্র)'
                  : 'Interactive Weekly Class Routine (Saturday – Friday)'}
              </span>
            </h2>
            {data && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Operating Hours: <strong>{data.operatingHours.openTime} – {data.operatingHours.closeTime}</strong> ·{' '}
                Showing <strong>{filteredSchedules.length}</strong> class slot(s) ·{' '}
                <strong>{sessions.length}</strong> recorded class session(s)
              </p>
            )}
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#0B2447] hover:bg-sky-700 text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Schedule</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleDownloadPdf('weekly')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-700 text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Weekly PDF</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownloadPdf('batch')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Batch PDF</span>
            </button>
            {(isAdmin || isTeacher) && (
              <button
                type="button"
                onClick={() => handleDownloadPdf('teacher')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Teacher PDF</span>
              </button>
            )}
            {(isAdmin || isTrainee) && (
              <button
                type="button"
                onClick={() => handleDownloadPdf('student')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Student PDF</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => printTargetElement(routinePrintRef.current)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={loadWorkspace}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
              title="Refresh routine"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {flashMsg && (
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{flashMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Trainee Today Upcoming Class & Cancelled/Rescheduled Banner */}
        {isTrainee && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div className="p-3.5 rounded-lg bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 space-y-1.5">
              <div className="text-xs font-bold text-[#0B2447] dark:text-sky-200 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-sky-600" />
                <span>Today ({todayName}) Upcoming Classes</span>
              </div>
              {studentTodayClasses.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  No regular class scheduled today ({todayName}). Check the weekly grid or recent Class-01 records.
                </p>
              ) : (
                <div className="space-y-1">
                  {studentTodayClasses.map((c) => (
                    <div key={c.id} className="text-xs text-slate-700 dark:text-slate-200">
                      <strong>{c.start_time}–{c.end_time}</strong> · {c.course_title_en} ({c.batch_code}) · {c.classroom} ·{' '}
                      <span className="font-semibold">{c.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="p-3.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800 space-y-1.5">
              <div className="text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Rescheduled &amp; Cancelled Notices ({studentAlerts.length})</span>
              </div>
              {studentAlerts.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  All your batch classes are running on their regular schedule.
                </p>
              ) : (
                <div className="space-y-1">
                  {studentAlerts.slice(0, 3).map((a) => (
                    <div key={a.id} className="text-xs text-amber-900 dark:text-amber-200">
                      <strong>[{a.status}]</strong> {a.batch_code} ({a.day_of_week} {a.start_time}):{' '}
                      {a.cancel_reason || a.reschedule_note || 'Check updated time'}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Teacher Assigned Batches & Students Summary */}
        {isTeacher && data && (
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs space-y-1">
              <div className="font-bold text-[#0B2447] dark:text-white flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-sky-600" />
                <span>
                  Assigned Batches ({data.batches.length}) · Assigned Active Students ({data.assignedStudents.length})
                </span>
              </div>
              <div className="text-slate-600 dark:text-slate-300">
                {data.batches.length > 0
                  ? data.batches.map((b) => `${b.batch_code} (${b.course_title_en})`).join(' · ')
                  : 'No active batches assigned yet.'}
              </div>
            </div>
            {data.assignedStudents.length > 0 && (
              <div className="text-[11px] text-slate-600 dark:text-slate-300 max-w-xl">
                Students:{' '}
                {data.assignedStudents
                  .slice(0, 6)
                  .map((st) => `${st.student_name} (${st.batch_code})`)
                  .join(', ')}
                {data.assignedStudents.length > 6 ? ` +${data.assignedStudents.length - 6} more` : ''}
              </div>
            )}
          </div>
        )}

        {/* View Tabs + Filter Controls */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'grid', label: 'Weekly Grid', icon: Layers },
              { id: 'list', label: 'List View', icon: List },
              { id: 'sessions', label: `Class Sessions (${sessions.length})`, icon: BookOpen },
              { id: 'ops', label: 'Holidays, Requests & History', icon: History },
            ].map((item) => {
              const Icon = item.icon;
              const active = viewMode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setViewMode(item.id as typeof viewMode)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#0B2447] text-white dark:bg-sky-600'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {isAdmin && (
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Show Archived Schedules</span>
            </label>
          )}
        </div>

        <div className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="lg:col-span-2 relative">
            <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search course, batch, teacher, room..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <select
            value={filterCourse}
            onChange={(e) => setFilterCourse(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="ALL">All Courses</option>
            {(data?.courses || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.title_en}
              </option>
            ))}
          </select>
          <select
            value={filterBatch}
            onChange={(e) => setFilterBatch(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="ALL">All Batches</option>
            {uniqueBatchCodes.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
          <select
            value={filterTeacher}
            onChange={(e) => setFilterTeacher(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="ALL">All Teachers</option>
            {uniqueTeachers.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <div className="flex gap-1.5">
            <select
              value={filterRoom}
              onChange={(e) => setFilterRoom(e.target.value)}
              className="w-1/2 px-2 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="ALL">Rooms</option>
              {uniqueRooms.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-1/2 px-2 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="ALL">Status</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Completed">Completed</option>
              <option value="Rescheduled">Rescheduled</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>
        {filterDate && (
          <div className="flex items-center gap-2 text-xs">
            <span>Date filter: {filterDate}</span>
            <button
              type="button"
              onClick={() => setFilterDate('')}
              className="text-sky-600 underline cursor-pointer"
            >
              Clear date
            </button>
          </div>
        )}
      </div>

      {/* VIEW 1: WEEKLY INTERACTIVE GRID (DESKTOP 7-COL + MOBILE DAY TABS) */}
      {viewMode === 'grid' && (
        <div className="space-y-4">
          {/* Mobile Day Selector (zero horizontal overflow at 360px) */}
          <div className="no-print lg:hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 flex flex-wrap gap-1.5">
            {WEEK_DAYS.map((day) => {
              const count = filteredSchedules.filter((s) => s.day_of_week === day).length;
              const active = mobileDay === day;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setMobileDay(day)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    active
                      ? 'bg-[#0B2447] text-white dark:bg-sky-600'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {day.slice(0, 3)} ({count})
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-7 gap-3">
            {WEEK_DAYS.map((day) => {
              const daySlots = filteredSchedules.filter((s) => s.day_of_week === day);
              const isOperating = data?.operatingHours.operatingDays.includes(day);
              const mobileHidden = mobileDay !== day ? 'hidden lg:flex print:flex' : 'flex';
              return (
                <div
                  key={day}
                  className={`${mobileHidden} flex-col bg-white dark:bg-slate-900 border ${
                    day === todayName
                      ? 'border-sky-500 ring-1 ring-sky-200 dark:ring-sky-900'
                      : 'border-slate-200 dark:border-slate-800'
                  } rounded-xl overflow-hidden min-h-[240px]`}
                >
                  <div
                    className={`px-3 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between ${
                      day === todayName
                        ? 'bg-[#0B2447] text-white'
                        : 'bg-slate-50 dark:bg-slate-800/70 text-[#0B2447] dark:text-white'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold">{day}</div>
                      <div className="text-[10px] opacity-80">
                        {lang === 'bn' ? DAY_LABELS_BN[day] : isOperating ? 'Open Day' : 'Off Day'}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/20 border border-current/20">
                      {daySlots.length}
                    </span>
                  </div>

                  <div className="p-2.5 space-y-2.5 flex-1">
                    {daySlots.length === 0 ? (
                      <div className="py-8 text-center text-[11px] text-slate-400">
                        {isOperating ? 'No class slots' : 'Weekly Holiday'}
                      </div>
                    ) : (
                      daySlots.map((slot) => (
                        <div
                          key={slot.id}
                          className={`rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 space-y-1.5 ${
                            COLOR_CARD_STYLES[slot.color_key] || COLOR_CARD_STYLES.sky
                          } ${slot.is_archived ? 'opacity-60' : ''}`}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <span className="text-[11px] font-mono font-bold text-[#0B2447] dark:text-sky-300">
                              {slot.start_time}–{slot.end_time}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                STATUS_BADGE[slot.status] || STATUS_BADGE.Scheduled
                              }`}
                            >
                              {slot.status}
                            </span>
                          </div>

                          <div className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                            {slot.course_title_en}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                            <div>
                              Batch: <strong>{slot.batch_code}</strong> · {slot.classroom}
                            </div>
                            <div>Teacher: {slot.teacher_name}</div>
                            <div>
                              {slot.class_type} · {slot.duration_minutes}m ·{' '}
                              {slot.schedule_kind === 'special' ? 'Special' : 'Weekly'}
                              {slot.schedule_date ? ` (${slot.schedule_date})` : ''}
                            </div>
                          </div>

                          {slot.cancel_reason && (
                            <div className="text-[10px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 p-1.5 rounded">
                              Cancel Note: {slot.cancel_reason}
                            </div>
                          )}
                          {slot.reschedule_note && (
                            <div className="text-[10px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 p-1.5 rounded">
                              {slot.reschedule_note}
                            </div>
                          )}
                          {slot.instructions && (
                            <div className="text-[10px] text-slate-600 dark:text-slate-300 italic">
                              Note: {slot.instructions}
                            </div>
                          )}

                          {/* Role-based Slot Actions */}
                          {(isAdmin || isTeacher) && (
                            <div className="pt-1.5 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-wrap gap-1">
                              {(isAdmin || isTeacher) && slot.status !== 'Completed' && slot.status !== 'Cancelled' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await apiRequest(`/api/routine/schedules/${slot.id}/complete`, {
                                        method: 'POST',
                                        token,
                                        body: { note: 'Marked completed from Weekly Routine grid.' },
                                      });
                                      flash(`Marked ${slot.batch_code} (${slot.day_of_week}) Completed.`);
                                      loadWorkspace();
                                    } catch (err) {
                                      fail(err);
                                    }
                                  }}
                                  className="px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-600 text-white rounded cursor-pointer"
                                >
                                  Complete
                                </button>
                              )}
                              {(isAdmin || isTeacher) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSessScheduleId(String(slot.id));
                                    setSessBatchCode(slot.batch_code);
                                    setAssetScheduleId(String(slot.id));
                                    setAssetBatchCode(slot.batch_code);
                                    setViewMode('sessions');
                                  }}
                                  className="px-1.5 py-0.5 text-[10px] font-semibold bg-sky-600 text-white rounded cursor-pointer"
                                >
                                  Log Class
                                </button>
                              )}
                              {isTeacher && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReqScheduleId(String(slot.id));
                                    setReqDay(slot.day_of_week);
                                    setReqStart(slot.start_time);
                                    setReqEnd(slot.end_time);
                                    setReqRoom(slot.classroom);
                                    setViewMode('ops');
                                  }}
                                  className="px-1.5 py-0.5 text-[10px] font-semibold border border-slate-300 dark:border-slate-600 rounded cursor-pointer"
                                >
                                  Request Change
                                </button>
                              )}
                              {isAdmin && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(slot)}
                                    className="px-1.5 py-0.5 text-[10px] font-semibold border border-slate-300 dark:border-slate-600 rounded cursor-pointer"
                                    title="Edit schedule"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActionModal({ mode: 'reschedule', schedule: slot });
                                      setActDay(slot.day_of_week);
                                      setActDate(slot.schedule_date || '');
                                      setActStart(slot.start_time);
                                      setActEnd(slot.end_time);
                                      setActRoom(slot.classroom);
                                      setActReason('');
                                      setActReplacementNote('');
                                      setActOverride(false);
                                    }}
                                    className="px-1.5 py-0.5 text-[10px] font-semibold bg-amber-600 text-white rounded cursor-pointer"
                                  >
                                    Reschedule
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActionModal({ mode: 'cancel', schedule: slot });
                                      setActReason('');
                                      setActReplacementNote('');
                                    }}
                                    className="px-1.5 py-0.5 text-[10px] font-semibold bg-red-600 text-white rounded cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  {slot.is_archived ? (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await apiRequest(`/api/routine/schedules/${slot.id}/restore`, {
                                            method: 'POST',
                                            token,
                                            body: { resetStatus: true },
                                          });
                                          flash(`Schedule #${slot.id} restored.`);
                                          loadWorkspace();
                                        } catch (err) {
                                          fail(err);
                                        }
                                      }}
                                      className="px-1.5 py-0.5 text-[10px] font-semibold bg-indigo-600 text-white rounded cursor-pointer"
                                    >
                                      Restore
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await apiRequest(`/api/routine/schedules/${slot.id}`, {
                                            method: 'DELETE',
                                            token,
                                          });
                                          flash(`Schedule #${slot.id} archived/removed safely.`);
                                          loadWorkspace();
                                        } catch (err) {
                                          fail(err);
                                        }
                                      }}
                                      className="px-1.5 py-0.5 text-[10px] font-semibold border border-red-300 text-red-700 dark:text-red-300 rounded cursor-pointer"
                                      title="Archive or Delete"
                                    >
                                      <Trash2 className="w-3 h-3 inline" />
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW 2: LIST VIEW (CHRONOLOGICAL TABLE ON DESKTOP, STACKED CARDS ON MOBILE) */}
      {viewMode === 'list' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#0B2447] dark:text-white">
            Chronological Class Routine List ({filteredSchedules.length})
          </h3>

          {/* Mobile cards */}
          <div className="md:hidden space-y-2.5">
            {filteredSchedules.map((s) => (
              <div
                key={s.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 space-y-1 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#0B2447] dark:text-white">
                    {s.day_of_week} · {s.start_time}–{s.end_time}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${STATUS_BADGE[s.status]}`}>
                    {s.status}
                  </span>
                </div>
                <div className="font-semibold">{s.course_title_en}</div>
                <div className="text-slate-600 dark:text-slate-300">
                  Batch {s.batch_code} · {s.teacher_name} · {s.classroom} ({s.class_type})
                </div>
              </div>
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-3">Day / Date</th>
                  <th className="py-2 pr-3">Time</th>
                  <th className="py-2 pr-3">Course</th>
                  <th className="py-2 pr-3">Batch</th>
                  <th className="py-2 pr-3">Teacher</th>
                  <th className="py-2 pr-3">Room</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Status</th>
                  {isAdmin && <th className="py-2">Admin Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredSchedules.map((s) => (
                  <tr key={s.id} className={s.is_archived ? 'opacity-60' : ''}>
                    <td className="py-2 pr-3 font-medium">
                      {s.day_of_week}
                      {s.schedule_date ? ` (${s.schedule_date})` : ''}
                    </td>
                    <td className="py-2 pr-3 font-mono whitespace-nowrap">
                      {s.start_time}–{s.end_time} ({s.duration_minutes}m)
                    </td>
                    <td className="py-2 pr-3">{s.course_title_en}</td>
                    <td className="py-2 pr-3 font-semibold text-sky-700 dark:text-sky-300">{s.batch_code}</td>
                    <td className="py-2 pr-3">{s.teacher_name}</td>
                    <td className="py-2 pr-3">{s.classroom}</td>
                    <td className="py-2 pr-3">{s.class_type}</td>
                    <td className="py-2 pr-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${STATUS_BADGE[s.status]}`}>
                        {s.status}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="py-2">
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(s)}
                            className="px-2 py-0.5 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3 inline mr-0.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiRequest(
                                  `/api/routine/schedules/${s.id}/${s.is_archived ? 'restore' : 'archive'}`,
                                  { method: 'POST', token, body: { resetStatus: false } },
                                );
                                flash(s.is_archived ? 'Schedule restored.' : 'Schedule archived.');
                                loadWorkspace();
                              } catch (err) {
                                fail(err);
                              }
                            }}
                            className="px-2 py-0.5 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                          >
                            {s.is_archived ? <RotateCcw className="w-3 h-3 inline mr-0.5" /> : <Archive className="w-3 h-3 inline mr-0.5" />}
                            {s.is_archived ? 'Restore' : 'Archive'}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: CLASS SESSION RECORDS (Class-01, Class-02...) & MEDIA/DOC UPLOAD */}
      {viewMode === 'sessions' && (
        <div className="space-y-5">
          {(isAdmin || isTeacher) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Record Class Session Form */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    const out = await apiRequest<{ classNumber: number; attendanceSummary: string }>(
                      '/api/routine/sessions',
                      {
                        method: 'POST',
                        token,
                        body: {
                          scheduleId: sessScheduleId ? Number(sessScheduleId) : undefined,
                          batchCode: sessBatchCode,
                          sessionDate: sessDate,
                          topicsCovered: sessTopics,
                          lessonSummary: sessSummary,
                          homework: sessHomework,
                          nextClassTopic: sessNextTopic,
                        },
                      },
                    );
                    flash(
                      `Saved Class-${String(out.classNumber).padStart(2, '0')} (${out.attendanceSummary}).`,
                    );
                    setSessTopics('');
                    setSessSummary('');
                    setSessHomework('');
                    setSessNextTopic('');
                    loadWorkspace();
                  } catch (err) {
                    fail(err);
                  }
                }}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3"
              >
                <h3 className="text-sm font-bold text-[#0B2447] dark:text-white flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-sky-600" />
                  <span>Record Completed Class Session (Class-01, Class-02...)</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <select
                    value={sessScheduleId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSessScheduleId(val);
                      const found = schedules.find((x) => String(x.id) === val);
                      if (found) setSessBatchCode(found.batch_code);
                    }}
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="">Link Routine Slot (optional)</option>
                    {schedules.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.batch_code} · {s.day_of_week} {s.start_time}
                      </option>
                    ))}
                  </select>
                  <select
                    value={sessBatchCode}
                    onChange={(e) => setSessBatchCode(e.target.value)}
                    required
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {(data?.batches || []).map((b) => (
                      <option key={b.batch_code} value={b.batch_code}>
                        {b.batch_code} — {b.course_title_en}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="date"
                  value={sessDate}
                  onChange={(e) => setSessDate(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  required
                  value={sessTopics}
                  onChange={(e) => setSessTopics(e.target.value)}
                  placeholder="Topics covered (e.g., MS Word Mail Merge & Table Formatting)"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <textarea
                  rows={2}
                  value={sessSummary}
                  onChange={(e) => setSessSummary(e.target.value)}
                  placeholder="Lesson summary & lab practice notes"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={sessHomework}
                    onChange={(e) => setSessHomework(e.target.value)}
                    placeholder="Homework / Lab task"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <input
                    type="text"
                    value={sessNextTopic}
                    onChange={(e) => setSessNextTopic(e.target.value)}
                    placeholder="Next class topic"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
                >
                  Save Class Session Log (Auto Attendance Summary)
                </button>
              </form>

              {/* Upload Photos / Documents / Videos */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiRequest('/api/routine/assets', {
                      method: 'POST',
                      token,
                      body: {
                        scheduleId: assetScheduleId ? Number(assetScheduleId) : undefined,
                        sessionId: assetSessionId ? Number(assetSessionId) : undefined,
                        batchCode: assetBatchCode,
                        assetKind,
                        title: assetTitle,
                        fileDataUrl: assetKind !== 'video' ? assetDataUrl : undefined,
                        externalUrl: assetKind === 'video' ? assetVideoUrl : undefined,
                      },
                    });
                    flash(`Uploaded ${assetKind} asset "${assetTitle}" cleanly.`);
                    setAssetTitle('');
                    setAssetVideoUrl('');
                    setAssetDataUrl('');
                    loadWorkspace();
                  } catch (err) {
                    fail(err);
                  }
                }}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3"
              >
                <h3 className="text-sm font-bold text-[#0B2447] dark:text-white flex items-center gap-2">
                  <Upload className="w-4 h-4 text-sky-600" />
                  <span>Upload Class Photos, Documents (PDF/Office) or Video Links</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <select
                    value={assetKind}
                    onChange={(e) => {
                      setAssetKind(e.target.value as 'photo' | 'document' | 'video');
                      setAssetDataUrl('');
                    }}
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="document">Document (PDF / DOCX / XLSX / PPTX)</option>
                    <option value="photo">Class Lab Photo (JPG / PNG / WebP)</option>
                    <option value="video">Video Lecture Link (HTTPS)</option>
                  </select>
                  <select
                    value={assetBatchCode}
                    onChange={(e) => setAssetBatchCode(e.target.value)}
                    required
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {(data?.batches || []).map((b) => (
                      <option key={b.batch_code} value={b.batch_code}>
                        {b.batch_code}
                      </option>
                    ))}
                  </select>
                </div>
                <select
                  value={assetSessionId}
                  onChange={(e) => setAssetSessionId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">Attach to specific Class Session (optional)</option>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.batch_code} · Class-{String(s.class_number).padStart(2, '0')} ({s.session_date})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={assetTitle}
                  onChange={(e) => setAssetTitle(e.target.value)}
                  placeholder="Material / Photo / Video title"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                {assetKind === 'video' ? (
                  <input
                    type="url"
                    required
                    value={assetVideoUrl}
                    onChange={(e) => setAssetVideoUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                ) : (
                  <input
                    type="file"
                    accept={
                      assetKind === 'photo'
                        ? 'image/jpeg,image/png,image/webp'
                        : '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv'
                    }
                    required
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const url = await readFileAsDataUrl(file);
                      setAssetDataUrl(url);
                    }}
                    className="w-full text-xs text-slate-600 dark:text-slate-300"
                  />
                )}
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg cursor-pointer"
                >
                  Upload &amp; Publish to Batch
                </button>
              </form>
            </div>
          )}

          {/* Recorded Class-01 / Class-02 Cards */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#0B2447] dark:text-white">
              Recorded Class History &amp; Lesson Materials ({sessions.length} Sessions · {assets.length} Files/Links)
            </h3>
            {sessions.length === 0 && assets.length === 0 ? (
              <p className="text-xs text-slate-500">No class sessions or study materials logged yet.</p>
            ) : (
              <div className="space-y-3">
                {sessions.map((sess) => {
                  const linkedAssets = assets.filter(
                    (a) => a.session_id === sess.id || (a.session_id === null && a.schedule_id === sess.schedule_id && a.batch_code === sess.batch_code),
                  );
                  return (
                    <div
                      key={sess.id}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded bg-[#0B2447] text-white text-xs font-mono font-bold">
                            Class-{String(sess.class_number).padStart(2, '0')}
                          </span>
                          <span className="text-xs font-bold text-sky-700 dark:text-sky-300">
                            {sess.batch_code}
                          </span>
                          <span className="text-xs text-slate-500">{sess.session_date}</span>
                        </div>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200">
                          Attendance: {sess.attendance_summary}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {sess.topics_covered}
                      </div>
                      {sess.lesson_summary && (
                        <p className="text-xs text-slate-600 dark:text-slate-300">{sess.lesson_summary}</p>
                      )}
                      <div className="flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
                        {sess.homework && (
                          <span>
                            <strong>Homework:</strong> {sess.homework}
                          </span>
                        )}
                        {sess.next_class_topic && (
                          <span>
                            <strong>Next Class:</strong> {sess.next_class_topic}
                          </span>
                        )}
                        <span>
                          <strong>Teacher:</strong> {sess.teacher_name}
                        </span>
                      </div>
                      {linkedAssets.length > 0 && (
                        <div className="pt-2 flex flex-wrap gap-2">
                          {linkedAssets.map((a) => (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => handleOpenAssetFile(a)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-sky-50 cursor-pointer"
                            >
                              {a.asset_kind === 'photo' ? (
                                <ImageIcon className="w-3.5 h-3.5 text-sky-600" />
                              ) : a.asset_kind === 'video' ? (
                                <Video className="w-3.5 h-3.5 text-rose-600" />
                              ) : (
                                <FileText className="w-3.5 h-3.5 text-indigo-600" />
                              )}
                              <span>{a.title}</span>
                              {a.asset_kind === 'video' ? (
                                <ExternalLink className="w-3 h-3" />
                              ) : (
                                <Download className="w-3 h-3" />
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

                {assets.filter((a) => !a.session_id).length > 0 && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      General Batch Materials &amp; Media
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {assets
                        .filter((a) => !a.session_id)
                        .map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => handleOpenAssetFile(a)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-sky-50 cursor-pointer"
                          >
                            {a.asset_kind === 'photo' ? (
                              <ImageIcon className="w-3.5 h-3.5 text-sky-600" />
                            ) : a.asset_kind === 'video' ? (
                              <Video className="w-3.5 h-3.5 text-rose-600" />
                            ) : (
                              <FileText className="w-3.5 h-3.5 text-indigo-600" />
                            )}
                            <span>[{a.batch_code}] {a.title}</span>
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 4: HOLIDAYS, OPERATING HOURS, TEACHER CHANGE REQUESTS & SCHEDULE HISTORY */}
      {viewMode === 'ops' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Teacher Submit Change Request */}
          {isTeacher && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiRequest('/api/routine/change-requests', {
                    method: 'POST',
                    token,
                    body: {
                      scheduleId: Number(reqScheduleId),
                      requestedDay: reqDay,
                      requestedDate: reqDate,
                      requestedStartTime: reqStart,
                      requestedEndTime: reqEnd,
                      requestedClassroom: reqRoom,
                      reason: reqReason,
                    },
                  });
                  flash('Schedule change request sent to Super Admin for approval.');
                  setReqReason('');
                  loadWorkspace();
                } catch (err) {
                  fail(err);
                }
              }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <h3 className="text-sm font-bold text-[#0B2447] dark:text-white flex items-center gap-2">
                <Send className="w-4 h-4 text-sky-600" />
                <span>Request Schedule Change (Admin Approval Required)</span>
              </h3>
              <select
                value={reqScheduleId}
                onChange={(e) => setReqScheduleId(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Select assigned class schedule</option>
                {schedules.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.batch_code} · {s.day_of_week} {s.start_time}–{s.end_time} ({s.classroom})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <select
                  value={reqDay}
                  onChange={(e) => setReqDay(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">Preferred Day (optional)</option>
                  {WEEK_DAYS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={reqDate}
                  onChange={(e) => setReqDate(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="time"
                  value={reqStart}
                  onChange={(e) => setReqStart(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="time"
                  value={reqEnd}
                  onChange={(e) => setReqEnd(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <input
                type="text"
                value={reqRoom}
                onChange={(e) => setReqRoom(e.target.value)}
                placeholder="Preferred Room / Lab (optional)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <textarea
                rows={2}
                required
                value={reqReason}
                onChange={(e) => setReqReason(e.target.value)}
                placeholder="Reason for schedule change request..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
              >
                Submit Request to Super Admin
              </button>
            </form>
          )}

          {/* Teacher Change Requests Review (Admin & Teacher) */}
          {(isAdmin || isTeacher) && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#0B2447] dark:text-white">
                Teacher Schedule Change Requests ({changeRequests.length})
              </h3>
              {changeRequests.length === 0 ? (
                <p className="text-xs text-slate-500">No schedule change requests yet.</p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {changeRequests.map((r) => (
                    <div
                      key={r.id}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold">
                          {r.teacher_name} · {r.batch_code}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            r.status === 'Approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : r.status === 'Rejected'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {r.status}
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        Current: {r.day_of_week} {r.start_time}–{r.end_time} ({r.classroom}) → Requested:{' '}
                        {r.requested_day || r.day_of_week} {r.requested_start_time || r.start_time}–
                        {r.requested_end_time || r.end_time} ({r.requested_classroom || r.classroom})
                      </div>
                      <div>Reason: {r.reason}</div>
                      {isAdmin && r.status === 'Pending' && (
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiRequest(`/api/routine/change-requests/${r.id}`, {
                                  method: 'PUT',
                                  token,
                                  body: { status: 'Approved', adminNote: 'Approved & applied by Admin' },
                                });
                                flash(`Approved request #${r.id} & rescheduled class.`);
                                loadWorkspace();
                              } catch (err) {
                                fail(err);
                              }
                            }}
                            className="px-2.5 py-1 bg-emerald-600 text-white rounded text-[11px] font-semibold cursor-pointer"
                          >
                            Approve &amp; Apply
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiRequest(`/api/routine/change-requests/${r.id}`, {
                                  method: 'PUT',
                                  token,
                                  body: { status: 'Rejected', adminNote: 'Slot conflict / kept regular schedule' },
                                });
                                flash(`Rejected request #${r.id}.`);
                                loadWorkspace();
                              } catch (err) {
                                fail(err);
                              }
                            }}
                            className="px-2.5 py-1 bg-red-600 text-white rounded text-[11px] font-semibold cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Holidays & Operating Hours */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#0B2447] dark:text-white flex items-center gap-2">
              <CalendarX2 className="w-4 h-4 text-sky-600" />
              <span>Center Holidays, Exam Days &amp; Operating Hours</span>
            </h3>
            {isAdmin && (
              <>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await apiRequest('/api/routine/holidays', {
                        method: 'POST',
                        token,
                        body: { holidayDate: holDate, title: holTitle, kind: holKind, note: holNote },
                      });
                      flash(`Saved ${holKind}: ${holTitle} (${holDate}).`);
                      setHolDate('');
                      setHolTitle('');
                      setHolNote('');
                      loadWorkspace();
                    } catch (err) {
                      fail(err);
                    }
                  }}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pb-3 border-b border-slate-100 dark:border-slate-800"
                >
                  <input
                    type="date"
                    required
                    value={holDate}
                    onChange={(e) => setHolDate(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <select
                    value={holKind}
                    onChange={(e) => setHolKind(e.target.value as typeof holKind)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Holiday">Holiday</option>
                    <option value="Special Schedule">Special Schedule</option>
                    <option value="Exam Day">Exam Day</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={holTitle}
                    onChange={(e) => setHolTitle(e.target.value)}
                    placeholder="Holiday / Event title"
                    className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 px-3 py-1.5 font-semibold bg-[#0B2447] text-white rounded-lg cursor-pointer"
                  >
                    Save Holiday / Special Date
                  </button>
                </form>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await apiRequest('/api/routine/operating-hours', {
                        method: 'PUT',
                        token,
                        body: { openTime: ohOpen, closeTime: ohClose, operatingDays: ohDays },
                      });
                      flash(`Updated operating hours (${ohOpen}–${ohClose}).`);
                      loadWorkspace();
                    } catch (err) {
                      fail(err);
                    }
                  }}
                  className="space-y-2 text-xs pb-3 border-b border-slate-100 dark:border-slate-800"
                >
                  <div className="font-semibold">Institution Operating Hours &amp; Days</div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="time"
                      value={ohOpen}
                      onChange={(e) => setOhOpen(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <input
                      type="time"
                      value={ohClose}
                      onChange={(e) => setOhClose(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {WEEK_DAYS.map((d) => (
                      <label key={d} className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ohDays.includes(d)}
                          onChange={(e) =>
                            setOhDays((prev) =>
                              e.target.checked ? [...prev, d] : prev.filter((x) => x !== d),
                            )
                          }
                        />
                        <span>{d.slice(0, 3)}</span>
                      </label>
                    ))}
                  </div>
                  <button
                    type="submit"
                    className="px-3 py-1.5 font-semibold border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
                  >
                    Save Operating Hours
                  </button>
                </form>
              </>
            )}

            <div className="space-y-1.5 text-xs">
              {holidays.length === 0 ? (
                <p className="text-slate-500">No upcoming holidays or special dates marked.</p>
              ) : (
                holidays.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800"
                  >
                    <div>
                      <strong>{h.holiday_date}</strong> · {h.title}{' '}
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                        {h.kind}
                      </span>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/routine/holidays/${h.id}`, {
                            method: 'DELETE',
                            token,
                          });
                          flash('Holiday removed.');
                          loadWorkspace();
                        }}
                        className="text-red-600 text-[11px] cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Schedule Change & Rescheduling History */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#0B2447] dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-sky-600" />
              <span>Schedule Change, Cancellation &amp; Reschedule History ({history.length})</span>
            </h3>
            <div className="space-y-2 max-h-96 overflow-y-auto text-xs">
              {history.length === 0 ? (
                <p className="text-slate-500">No schedule change history recorded yet.</p>
              ) : (
                history.map((h) => (
                  <div
                    key={h.id}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 space-y-0.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold uppercase text-[#0B2447] dark:text-sky-300">
                        {h.action_type} · {h.batch_code || `#${h.schedule_id}`}
                      </span>
                      <span className="text-[10px] text-slate-500">{h.created_at}</span>
                    </div>
                    <div>
                      {h.course_title_en} · {h.day_of_week} {h.start_time}–{h.end_time}
                    </div>
                    {h.reason && <div className="text-slate-600 dark:text-slate-300">Reason: {h.reason}</div>}
                    <div className="text-[10px] text-slate-500">By: {h.changed_by}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ADMIN CREATE / EDIT SCHEDULE MODAL WITH LIVE CONFLICT DETECTION */}
      {isAdmin && scheduleModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveSchedule}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-2xl w-full p-5 sm:p-6 space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B2447] dark:text-white">
                {editingScheduleId ? `Edit Schedule #${editingScheduleId}` : 'Create Weekly / Special Class Schedule'}
              </h3>
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Course</label>
                <select
                  value={fCourseId}
                  onChange={(e) => setFCourseId(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {(data?.courses || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title_en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Batch Code</label>
                <select
                  value={fBatchCode}
                  onChange={(e) => {
                    const code = e.target.value;
                    setFBatchCode(code);
                    setFBatchName(`Batch ${code}`);
                    const found = data?.batches.find((b) => b.batch_code === code);
                    if (found) {
                      setFCourseId(found.course_id);
                      setFRoom(found.room || fRoom);
                    }
                  }}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {(data?.batches || []).map((b) => (
                    <option key={b.batch_code} value={b.batch_code}>
                      {b.batch_code} — {b.course_title_en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Assigned Teacher</label>
                <select
                  value={fTeacherUserId || fTeacherName}
                  onChange={(e) => {
                    const val = e.target.value;
                    const t = data?.teachers.find((x) => String(x.id) === val);
                    if (t) {
                      setFTeacherUserId(String(t.id));
                      setFTeacherName(t.full_name);
                    } else {
                      setFTeacherUserId('');
                      setFTeacherName(val);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {(data?.teachers || []).map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      {t.full_name} ({t.role})
                    </option>
                  ))}
                  {!data?.teachers.some((t) => t.full_name === fTeacherName) && fTeacherName && (
                    <option value={fTeacherName}>{fTeacherName}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Classroom / Lab</label>
                <input
                  type="text"
                  required
                  value={fRoom}
                  onChange={(e) => setFRoom(e.target.value)}
                  placeholder="Lab 01 / Lab 02 / Classroom A"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Day of Week</label>
                <select
                  value={fDay}
                  onChange={(e) => setFDay(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {WEEK_DAYS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Specific Date (optional for Special)</label>
                <input
                  type="date"
                  value={fDate}
                  onChange={(e) => setFDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Start Time</label>
                <input
                  type="time"
                  required
                  value={fStart}
                  onChange={(e) => setFStart(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">End Time</label>
                <input
                  type="time"
                  required
                  value={fEnd}
                  onChange={(e) => setFEnd(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Class Type</label>
                <select
                  value={fClassType}
                  onChange={(e) => setFClassType(e.target.value as typeof fClassType)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Theory">Theory</option>
                  <option value="Practical">Practical</option>
                  <option value="Exam">Exam</option>
                  <option value="Workshop">Workshop</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Schedule Kind</label>
                  <select
                    value={fKind}
                    onChange={(e) => setFKind(e.target.value as typeof fKind)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="recurring">Weekly Recurring</option>
                    <option value="special">Special One-Off</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Card Color</label>
                  <select
                    value={fColor}
                    onChange={(e) => setFColor(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="sky">Sky Blue</option>
                    <option value="indigo">Indigo</option>
                    <option value="emerald">Emerald</option>
                    <option value="amber">Amber</option>
                    <option value="violet">Violet</option>
                    <option value="rose">Rose</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Class Notes / Instructions</label>
              <input
                type="text"
                value={fInstructions}
                onChange={(e) => setFInstructions(e.target.value)}
                placeholder="e.g., Bring USB drive / Practical lab sheet #2"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            {/* Live Conflict & Warning Box */}
            {conflictPreview && (
              <div className="space-y-2 text-xs">
                {conflictPreview.conflicts.length > 0 && (
                  <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-300 text-red-800 dark:text-red-200 space-y-1">
                    <div className="font-bold">Schedule Conflict Detected (Save Blocked):</div>
                    {conflictPreview.conflicts.map((c) => (
                      <div key={c}>• {c}</div>
                    ))}
                  </div>
                )}
                {conflictPreview.warnings.length > 0 && (
                  <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-amber-800 dark:text-amber-200 space-y-1.5">
                    <div className="font-bold">Operating Hours / Holiday Warning:</div>
                    {conflictPreview.warnings.map((w) => (
                      <div key={w}>• {w}</div>
                    ))}
                    <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={fAllowOverride}
                        onChange={(e) => setFAllowOverride(e.target.checked)}
                      />
                      <span>Confirm special override outside regular operating hours/holiday</span>
                    </label>
                  </div>
                )}
                {conflictPreview.conflicts.length === 0 && conflictPreview.warnings.length === 0 && conflictPreview.validTime && (
                  <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 text-emerald-800 dark:text-emerald-200">
                    ✓ No teacher, room, or batch conflicts detected ({conflictPreview.durationMinutes} min).
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={Boolean(conflictPreview && conflictPreview.conflicts.length > 0)}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B2447] hover:bg-sky-700 text-white cursor-pointer disabled:opacity-50"
              >
                {editingScheduleId ? 'Save Changes' : 'Create Schedule'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADMIN RESCHEDULE / CANCEL MODAL */}
      {isAdmin && actionModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmRescheduleOrCancel}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-lg w-full p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B2447] dark:text-white">
                {actionModal.mode === 'reschedule'
                  ? `Reschedule ${actionModal.schedule.batch_code}`
                  : `Cancel Class (${actionModal.schedule.batch_code})`}
              </h3>
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="text-slate-500 cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            {actionModal.mode === 'reschedule' && (
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <select
                  value={actDay}
                  onChange={(e) => setActDay(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {WEEK_DAYS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={actDate}
                  onChange={(e) => setActDate(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="time"
                  required
                  value={actStart}
                  onChange={(e) => setActStart(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="time"
                  required
                  value={actEnd}
                  onChange={(e) => setActEnd(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  required
                  value={actRoom}
                  onChange={(e) => setActRoom(e.target.value)}
                  placeholder="Room"
                  className="col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <label className="col-span-2 inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={actOverride}
                    onChange={(e) => setActOverride(e.target.checked)}
                  />
                  <span>Allow special override if outside regular operating hours</span>
                </label>
              </div>
            )}

            <textarea
              rows={2}
              required
              value={actReason}
              onChange={(e) => setActReason(e.target.value)}
              placeholder={
                actionModal.mode === 'reschedule'
                  ? 'Reason for rescheduling (required)...'
                  : 'Reason for cancellation (required)...'
              }
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />

            {actionModal.mode === 'cancel' && (
              <input
                type="text"
                value={actReplacementNote}
                onChange={(e) => setActReplacementNote(e.target.value)}
                placeholder="Optional replacement class note..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                className={`px-4 py-2 text-xs font-semibold rounded-lg text-white cursor-pointer ${
                  actionModal.mode === 'cancel' ? 'bg-red-600' : 'bg-amber-600'
                }`}
              >
                {actionModal.mode === 'cancel'
                  ? 'Confirm Cancellation & Notify'
                  : 'Confirm Reschedule & Notify'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PHOTO PREVIEW MODAL */}
      {previewPhotoUrl && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-2xl w-full p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-[#0B2447] dark:text-white">{previewPhotoUrl.title}</div>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(previewPhotoUrl.url);
                  setPreviewPhotoUrl(null);
                }}
                className="text-slate-500 cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <img
              src={previewPhotoUrl.url}
              alt={previewPhotoUrl.title}
              className="w-full max-h-[70vh] object-contain rounded-lg bg-slate-100"
            />
          </div>
        </div>
      )}
    </div>
  );
}
