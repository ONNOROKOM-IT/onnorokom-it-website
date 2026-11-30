import { FormEvent, lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Award,
  Bell,
  BookOpen,
  Bot,
  Briefcase,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Database,
  DollarSign,
  Download,
  Eye,
  FileText,
  Keyboard,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  QrCode,
  RefreshCw,
  Settings,
  ShieldCheck,
  Upload,
  User,
  Users,
} from 'lucide-react';
import { ASSETS, INSTITUTION_INFO } from '../data/onnorokomData';
import { ApiError, apiRequest } from '../lib/api';
import {
  downloadAdmissionFormPdf,
  downloadAssignmentReportPdf,
  downloadAttendanceReportPdf,
  downloadExamResultPdf,
  downloadPaymentReceiptPdf,
  downloadStudentDocumentPdf,
} from '../lib/credentialPdf';
import {
  CertEligibilityCriteriaConfig,
  CertificateTemplateConfig,
  CourseItem,
  ExamAttemptState,
  ExamQuestionItem,
  ExamResultReviewPayload,
  ExternalWebsiteLink,
  IdCardTemplateConfig,
  Language,
  QuestionBankItem,
  SmartNotificationItem,
} from '../types/onnorokom';
import { PortalUser } from './PortalAuthPage';
import {
  AiAssistantPanel,
  BrandedCertificateCard,
  BrandedIdCard,
  ChatAndNotificationsPanel,
} from './PortalWorkspaceExtras';
import { PracticeApps } from './PracticeApps';
import { CroppedPhotoResult, StudentPhotoCropper } from './StudentPhotoCropper';
import { ClassRoutinePanel } from './ClassRoutinePanel';
import { AdminAdmissionRulesManager } from './AdminAdmissionRulesManager';
import { AdminBrandingQrManager } from './AdminBrandingQrManager';
import { AdminSiteContentManager } from './AdminSiteContentManager';
import { TraineeAgreementPanel } from './TraineeAgreementPanel';
import { ExamBuilderAndBank } from './ExamBuilderAndBank';
import { TraineeExamRunner } from './TraineeExamRunner';
import { ExamResultReviewModal } from './ExamResultReviewModal';
import { AuthorizedImage } from './AuthorizedImage';
import { NotificationCenterPanel } from './NotificationCenterPanel';
import { AdminAccountSecurityPanel } from './AdminAccountSecurityPanel';
import { ExternalLinksSection } from './ExternalLinksSection';
import { AdminExternalLinksManager } from './AdminExternalLinksManager';
import { AdminClassroomMediaManager } from './AdminClassroomMediaManager';
import { AdminStudentCorrectionModal } from './AdminStudentCorrectionModal';

const DevTrackerDashboard = lazy(() =>
  import('./DevTrackerDashboard').then((m) => ({ default: m.DevTrackerDashboard })),
);

export type PortalTab =
  | 'overview'
  | 'notifications'
  | 'admissions'
  | 'courses'
  | 'routine'
  | 'users'
  | 'attendance'
  | 'finance'
  | 'exams_certs'
  | 'lms'
  | 'practice'
  | 'chat'
  | 'ai'
  | 'ops_admin'
  | 'dev_tracker';

interface PortalDashboardProps {
  lang: Language;
  token: string;
  user: PortalUser;
  initialTabRequest?: { tab: PortalTab; nonce: number } | null;
  unreadNotifsExternal?: number;
  notificationRefreshSignal?: number;
  onUnreadNotifsChange?: (count: number) => void;
  onNotifPrefsUpdated?: () => void;
  onUserUpdated?: (user: PortalUser) => void;
  onLogout: () => void;
  onRefreshPublicData: () => void;
  onOpenCms?: () => void;
  externalLinks?: ExternalWebsiteLink[];
  systemSettings?: Record<string, unknown>;
}

export function PortalDashboard({
  lang,
  token,
  user,
  initialTabRequest,
  unreadNotifsExternal,
  notificationRefreshSignal = 0,
  onUnreadNotifsChange,
  onNotifPrefsUpdated,
  onUserUpdated,
  onLogout,
  onRefreshPublicData,
  onOpenCms,
  externalLinks = [],
  systemSettings = {},
}: PortalDashboardProps) {
  const isAdmin = user.role === 'super_admin';
  const isTeacher = user.role === 'teacher';
  const isTrainee = user.role === 'trainee';

  const [tab, setTab] = useState<PortalTab>(initialTabRequest?.tab || 'overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Admin overview
  const [overview, setOverview] = useState<{
    kpis: Record<string, number>;
    systemSettings: Record<string, unknown>;
  } | null>(null);

  // Shared records
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [batchesList, setBatchesList] = useState<Record<string, unknown>[]>([]);
  const [adminNotices, setAdminNotices] = useState<Record<string, unknown>[]>([]);
  const [usersList, setUsersList] = useState<Record<string, unknown>[]>([]);
  const [admissions, setAdmissions] = useState<Record<string, unknown>[]>([]);
  const [leads, setLeads] = useState<Record<string, unknown>[]>([]);
  const [enrollments, setEnrollments] = useState<Record<string, unknown>[]>([]);
  const [payments, setPayments] = useState<Record<string, unknown>[]>([]);
  const [expenses, setExpenses] = useState<Record<string, unknown>[]>([]);
  const [attendance, setAttendance] = useState<Record<string, unknown>[]>([]);
  const [exams, setExams] = useState<Record<string, unknown>[]>([]);
  const [examResults, setExamResults] = useState<Record<string, unknown>[]>([]);
  const [certificates, setCertificates] = useState<Record<string, unknown>[]>([]);
  const [idCards, setIdCards] = useState<Record<string, unknown>[]>([]);
  const [certEligibility, setCertEligibility] = useState<Record<string, unknown>[]>([]);
  const [idCardTemplate, setIdCardTemplate] = useState<IdCardTemplateConfig>({
    headerBg: '#0B2447',
    accentColor: '#0284C7',
    showPhotoPublicly: true,
    validityMonths: 12,
    footerNote: 'Official ONNOROKOM IT Student ID Card',
  });
  const [certTemplate, setCertTemplate] = useState<CertificateTemplateConfig>({
    titleEn: 'CERTIFICATE OF COMPLETION',
    titleBn: 'কোর্স সমাপ্তি সনদপত্র',
    subtitle: 'has successfully completed all prescribed practical lab sessions and final evaluations',
    sealText: 'OFFICIAL SEAL · ONNOROKOM IT · BISHWANATH, SYLHET',
    ceoSignatureLine: INSTITUTION_INFO.ceoSignatureLine,
    showPhotoOnCert: true,
  });
  const [eligibilityCriteria, setEligibilityCriteria] = useState<CertEligibilityCriteriaConfig>({
    minAttendancePct: 75,
    requireExamPass: true,
    requireAdminApproval: true,
    requireFullFeePaid: false,
  });

  const [photoNoteById, setPhotoNoteById] = useState<Record<string, string>>({});
  const [replacingPhotoId, setReplacingPhotoId] = useState<number | null>(null);
  const [replacePhotoPayload, setReplacePhotoPayload] = useState<CroppedPhotoResult | null>(null);
  const [previewIdCard, setPreviewIdCard] = useState<Record<string, unknown> | null>(null);
  const [previewCert, setPreviewCert] = useState<Record<string, unknown> | null>(null);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [editingCourseDraft, setEditingCourseDraft] = useState<{
    titleBn: string;
    titleEn: string;
    durationBn: string;
    durationEn: string;
    regularFee: string;
    offerFee: string;
    availableSeats: string;
    descriptionBn: string;
    descriptionEn: string;
    syllabusText: string;
    status: 'active' | 'archived';
  }>({
    titleBn: '',
    titleEn: '',
    durationBn: '',
    durationEn: '',
    regularFee: '',
    offerFee: '',
    availableSeats: '',
    descriptionBn: '',
    descriptionEn: '',
    syllabusText: '',
    status: 'active',
  });
  const [confirmDeleteCourseId, setConfirmDeleteCourseId] = useState<string | null>(null);

  const [editingBatchId, setEditingBatchId] = useState<number | null>(null);
  const [editingBatchDraft, setEditingBatchDraft] = useState<{
    batchCode: string;
    instructorName: string;
    daysBn: string;
    timeSlot: string;
    room: string;
    seatsLeft: string;
    status: string;
  }>({
    batchCode: '',
    instructorName: '',
    daysBn: '',
    timeSlot: '',
    room: '',
    seatsLeft: '15',
    status: 'upcoming',
  });

  const [editingUserId, setEditingUserId] = useState<number | null>(null);
  const [editingUserDraft, setEditingUserDraft] = useState<{
    fullName: string;
    mobile: string;
    role: 'teacher' | 'trainee' | 'staff';
    approvalStatus: 'approved' | 'pending' | 'suspended' | 'rejected';
  }>({
    fullName: '',
    mobile: '',
    role: 'teacher',
    approvalStatus: 'approved',
  });

  const [editingAttendanceId, setEditingAttendanceId] = useState<number | null>(null);
  const [editingAttendanceDraft, setEditingAttendanceDraft] = useState<{
    status: 'Present' | 'Absent' | 'Late' | 'Leave';
    attDate: string;
    correctionNote: string;
  }>({
    status: 'Present',
    attDate: '',
    correctionNote: '',
  });

  const [editingResultId, setEditingResultId] = useState<number | null>(null);
  const [editingResultDraft, setEditingResultDraft] = useState<{
    marksObtained: string;
    teacherFeedback: string;
    reason: string;
  }>({
    marksObtained: '',
    teacherFeedback: '',
    reason: '',
  });

  const [editingNoticeId, setEditingNoticeId] = useState<number | null>(null);
  const [editingNoticeDraft, setEditingNoticeDraft] = useState<{
    titleBn: string;
    summaryBn: string;
    date: string;
    isUrgent: boolean;
  }>({
    titleBn: '',
    summaryBn: '',
    date: '',
    isUrgent: false,
  });
  const [gradingSubId, setGradingSubId] = useState<number | null>(null);
  const [gradingSubMarks, setGradingSubMarks] = useState<string>('90');

  const [materials, setMaterials] = useState<Record<string, unknown>[]>([]);
  const [assignments, setAssignments] = useState<Record<string, unknown>[]>([]);
  const [submissions, setSubmissions] = useState<Record<string, unknown>[]>([]);
  const [opsData, setOpsData] = useState<{
    tickets: Record<string, unknown>[];
    appointments: Record<string, unknown>[];
    hrStaff: Record<string, unknown>[];
    inventory: Record<string, unknown>[];
    auditLogs: Record<string, unknown>[];
  } | null>(null);
  const [resetRequests, setResetRequests] = useState<Record<string, unknown>[]>([]);
  const [issuedRecoveryCodes, setIssuedRecoveryCodes] = useState<Record<string, string>>({});

  // Forms state
  const [qrGenerated, setQrGenerated] = useState<string | null>(null);
  const [qrInput, setQrInput] = useState('');
  const [correctionTarget, setCorrectionTarget] = useState<{
    userId: number;
    initialSection: 'info' | 'photo' | 'history';
  } | null>(null);

  // Question Bank & Timed Exam Runner / Review Modal states
  const [questionBank, setQuestionBank] = useState<QuestionBankItem[]>([]);
  const [includeArchivedBank, setIncludeArchivedBank] = useState(false);
  const [activeAttemptMap, setActiveAttemptMap] = useState<Record<number, ExamAttemptState>>({});
  const [activeExamRunner, setActiveExamRunner] = useState<{
    exam: {
      id: number;
      title: string;
      exam_type: string;
      total_marks: number;
      pass_marks: number;
      duration_minutes: number;
      questions: ExamQuestionItem[];
    };
    attempt: ExamAttemptState;
  } | null>(null);
  const [activeReviewModal, setActiveReviewModal] = useState<ExamResultReviewPayload | null>(null);

  const [gradeExamId, setGradeExamId] = useState('');
  const [gradeEnrollmentId, setGradeEnrollmentId] = useState('');
  const [gradeMarks, setGradeMarks] = useState('');

  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseCode, setNewCourseCode] = useState('');
  const [newCourseDuration, setNewCourseDuration] = useState('2 Months');
  const [newCourseRegFee, setNewCourseRegFee] = useState('4000');
  const [newCourseOfferFee, setNewCourseOfferFee] = useState('3000');

  const [newBatchCode, setNewBatchCode] = useState('');
  const [newBatchCourseId, setNewBatchCourseId] = useState('basic-computer');
  const [newBatchInstructor, setNewBatchInstructor] = useState(INSTITUTION_INFO.ceoName);
  const [newBatchDays, setNewBatchDays] = useState('শনি · সোম · বুধ');
  const [newBatchTime, setNewBatchTime] = useState('3:00 PM - 4:30 PM');
  const [newBatchRoom, setNewBatchRoom] = useState('Lab 01');
  const [newBatchSeats, setNewBatchSeats] = useState('15');

  const [admDiscountById, setAdmDiscountById] = useState<Record<string, string>>({});
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadSource, setLeadSource] = useState('Walk-in');
  const [leadCourse, setLeadCourse] = useState('Basic Computer');
  const [leadNotes, setLeadNotes] = useState('');

  const [newUserFullName, setNewUserFullName] = useState('');
  const [newUserMobile, setNewUserMobile] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<'teacher' | 'trainee' | 'staff'>('teacher');

  const [qrBatchCode, setQrBatchCode] = useState('BC-2605');

  const [payEnrollId, setPayEnrollId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'Cash' | 'bKash' | 'Nagad' | 'Rocket'>('bKash');
  const [payTxRef, setPayTxRef] = useState('');

  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');

  const [certName, setCertName] = useState('');
  const [certStuCode, setCertStuCode] = useState('');
  const [certCourse, setCertCourse] = useState('Basic Computer (2 Months)');
  const [certGrade, setCertGrade] = useState('A+');

  const [assignCourseId, setAssignCourseId] = useState('basic-computer');
  const [assignBatchCode, setAssignBatchCode] = useState('BC-2605');
  const [assignTitle, setAssignTitle] = useState('');
  const [assignInst, setAssignInst] = useState('');
  const [subAnswer, setSubAnswer] = useState<Record<number, string>>({});

  const [matCourseId, setMatCourseId] = useState('basic-computer');
  const [matType, setMatType] = useState<'PDF' | 'Video' | 'Notes' | 'Slide'>('PDF');
  const [matTitle, setMatTitle] = useState('');
  const [matDesc, setMatDesc] = useState('');
  const [matLink, setMatLink] = useState('');

  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');

  const [sysMaintenance, setSysMaintenance] = useState(false);
  const [sysAutoApprove, setSysAutoApprove] = useState(false);
  const [sysEnableAi, setSysEnableAi] = useState(true);
  const [sysEnableChat, setSysEnableChat] = useState(true);
  const [sysEnableGamification, setSysEnableGamification] = useState(true);
  const [sysEnableExternalLinks, setSysEnableExternalLinks] = useState(true);
  const [sysEnableClassroomGallery, setSysEnableClassroomGallery] = useState(true);
  const [sysBkash, setSysBkash] = useState('01861-298104 (Personal/Send Money)');
  const [sysNagad, setSysNagad] = useState('01861-298104');
  const [sysRocket, setSysRocket] = useState('01861-298104');

  const [hrCode, setHrCode] = useState('');
  const [hrName, setHrName] = useState('');
  const [hrRole, setHrRole] = useState('Instructor');
  const [hrPhone, setHrPhone] = useState('');
  const [hrSalary, setHrSalary] = useState('');

  const [invCode, setInvCode] = useState('');
  const [invName, setInvName] = useState('');
  const [invCat, setInvCat] = useState('Computer');
  const [invCond, setInvCond] = useState('Good');
  const [invLoc, setInvLoc] = useState('Lab 01');

  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');

  const [unreadNotifs, setUnreadNotifs] = useState<number>(0);
  const [traineePhotoInfo, setTraineePhotoInfo] = useState<{
    id: number;
    status: string;
    review_note: string;
  } | null>(null);
  const [traineeReuploadPayload, setTraineeReuploadPayload] = useState<CroppedPhotoResult | null>(null);

  const [enrStudentId, setEnrStudentId] = useState('');
  const [enrCourseId, setEnrCourseId] = useState('basic-computer');
  const [enrBatchCode, setEnrBatchCode] = useState('');
  const [enrDiscount, setEnrDiscount] = useState('0');

  const [finFromDate, setFinFromDate] = useState('');
  const [finToDate, setFinToDate] = useState('');

  const flash = (msg: string) => {
    setErrorMsg(null);
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 5000);
  };

  const fail = (err: unknown) => {
    setStatusMsg(null);
    if (err instanceof ApiError && lang === 'bn') {
      if (err.code === 'APPROVAL_PENDING') {
        setErrorMsg('আপনার অ্যাকাউন্টটি এখনো অ্যাডমিনের অনুমোদনের অপেক্ষায় রয়েছে।');
        return;
      }
      if (err.code === 'FORBIDDEN' || err.status === 403) {
        setErrorMsg('এই অংশে প্রবেশের অনুমতি আপনার অ্যাকাউন্টে নেই।');
        return;
      }
      if (err.code === 'UNAUTHORIZED' || err.status === 401) {
        setErrorMsg('সেশন মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।');
        return;
      }
    }
    setErrorMsg(err instanceof Error ? err.message : 'Operation failed');
  };

  const loadWorkspace = async (overrideArchived?: boolean) => {
    if (user.role !== 'super_admin' && user.approvalStatus !== 'approved') return;
    const showArchived = overrideArchived !== undefined ? overrideArchived : includeArchivedBank;

    try {
      const [crs, enr, att, exm, crt, cards, mat, lmsAssign] = await Promise.all([
        apiRequest<{ courses: CourseItem[] }>('/api/courses', { token }),
        apiRequest<{ enrollments: Record<string, unknown>[] }>('/api/enrollments', { token }),
        apiRequest<{ attendance: Record<string, unknown>[] }>('/api/attendance', { token }),
        apiRequest<{
          exams: Record<string, unknown>[];
          results: Record<string, unknown>[];
          activeAttempts?: ExamAttemptState[];
        }>('/api/exams', { token }),
        apiRequest<{ certificates: Record<string, unknown>[] }>('/api/certificates', { token }),
        apiRequest<{ idCards: Record<string, unknown>[] }>('/api/id-cards', { token }),
        apiRequest<{ materials: Record<string, unknown>[] }>('/api/lms/materials', { token }),
        apiRequest<{ assignments: Record<string, unknown>[]; submissions: Record<string, unknown>[] }>('/api/lms/assignments', { token }),
      ]);

      setCourses(crs.courses);
      setEnrollments(enr.enrollments);
      setAttendance(att.attendance);
      setExams(exm.exams);
      setExamResults(exm.results);
      const attemptLookup: Record<number, ExamAttemptState> = {};
      for (const a of exm.activeAttempts || []) {
        if (a.status === 'in_progress') {
          attemptLookup[Number(a.examId)] = a;
        }
      }
      setActiveAttemptMap(attemptLookup);
      setCertificates(crt.certificates);
      setIdCards(cards.idCards || []);
      setMaterials(mat.materials);
      setAssignments(lmsAssign.assignments);
      setSubmissions(lmsAssign.submissions);

      apiRequest<{ notifications: Record<string, unknown>[]; unreadCount?: number }>('/api/notifications', {
        token,
      })
        .then((nRes) => {
          const cnt =
            typeof nRes.unreadCount === 'number'
              ? nRes.unreadCount
              : (nRes.notifications || []).filter((n) => !n.is_read).length;
          setUnreadNotifs(cnt);
          onUnreadNotifsChange?.(cnt);
        })
        .catch(() => {});

      if (isTrainee) {
        apiRequest<{ photo: { id: number; status: string; review_note: string } | null }>(
          '/api/trainee/photo-status',
          { token },
        )
          .then((pRes) => setTraineePhotoInfo(pRes.photo || null))
          .catch(() => {});
      }

      if (cards.idCards?.length > 0) {
        setPreviewIdCard((prev) =>
          prev
            ? cards.idCards.find((c) => c.id === prev.id) || cards.idCards[0]
            : cards.idCards[0],
        );
      }
      if (crt.certificates?.length > 0) {
        setPreviewCert((prev) =>
          prev
            ? crt.certificates.find((c) => c.serial === prev.serial) || crt.certificates[0]
            : crt.certificates[0],
        );
      }

      if (enr.enrollments.length > 0 && !payEnrollId) {
        setPayEnrollId(String(enr.enrollments[0].id));
      }

      if (isAdmin || isTeacher) {
        const [usr, elig, qb, bRes] = await Promise.all([
          apiRequest<{ users: Record<string, unknown>[] }>('/api/users', { token }),
          apiRequest<{ criteria: CertEligibilityCriteriaConfig; candidates: Record<string, unknown>[] }>(
            '/api/admin/certificates/eligibility',
            { token },
          ),
          apiRequest<{ questions: QuestionBankItem[] }>(
            `/api/question-bank${showArchived ? '?includeArchived=1' : ''}`,
            { token },
          ),
          apiRequest<{ batches: Record<string, unknown>[] }>('/api/batches', { token }),
        ]);
        setUsersList(usr.users);
        setCertEligibility(elig.candidates || []);
        if (elig.criteria) setEligibilityCriteria(elig.criteria);
        setQuestionBank(qb.questions || []);
        setBatchesList(bRes.batches || []);
        if (bRes.batches?.length > 0 && !qrBatchCode) {
          setQrBatchCode(String(bRes.batches[0].batch_code));
        }
        if (bRes.batches?.length > 0 && !enrBatchCode) {
          setEnrBatchCode(String(bRes.batches[0].batch_code));
        }
        const firstApprovedTrainee = (usr.users || []).find(
          (u) => u.role === 'trainee' && u.approval_status === 'approved',
        );
        if (firstApprovedTrainee && !enrStudentId) {
          setEnrStudentId(String(firstApprovedTrainee.id));
        }
      }

      if (exm.exams.length > 0 && !gradeExamId) {
        setGradeExamId(String(exm.exams[0].id));
      }
      if (enr.enrollments.length > 0 && !gradeEnrollmentId) {
        setGradeEnrollmentId(String(enr.enrollments[0].id));
      }

      if (isAdmin || isTrainee) {
        const fin = await apiRequest<{ payments: Record<string, unknown>[]; expenses: Record<string, unknown>[] }>('/api/finance/payments', { token });
        setPayments(fin.payments);
        setExpenses(fin.expenses);
      }

      if (isAdmin) {
        const [ov, adm, crm, ops, resets, tpl, nts] = await Promise.all([
          apiRequest<{ kpis: Record<string, number>; systemSettings: Record<string, unknown> }>('/api/admin/overview', { token }),
          apiRequest<{ admissions: Record<string, unknown>[] }>('/api/admissions', { token }),
          apiRequest<{ leads: Record<string, unknown>[] }>('/api/crm/leads', { token }),
          apiRequest<NonNullable<typeof opsData>>('/api/ops/all', { token }),
          apiRequest<{ requests: Record<string, unknown>[] }>('/api/admin/password-resets', { token }),
          apiRequest<{
            idCardTemplate: IdCardTemplateConfig;
            certificateTemplate: CertificateTemplateConfig;
            eligibilityCriteria: CertEligibilityCriteriaConfig;
          }>('/api/admin/templates', { token }),
          apiRequest<{ notices: Record<string, unknown>[] }>('/api/admin/notices', { token }),
        ]);
        setOverview(ov);
        if (ov.systemSettings) {
          setSysMaintenance(Boolean(ov.systemSettings.maintenanceMode));
          setSysAutoApprove(Boolean(ov.systemSettings.autoApproveAdmissions));
          setSysEnableAi(ov.systemSettings.enableAiAssistant !== false);
          setSysEnableChat(ov.systemSettings.enableChat !== false);
          setSysEnableGamification(ov.systemSettings.enableGamification !== false);
          setSysEnableExternalLinks(ov.systemSettings.enableExternalLinks !== false);
          setSysEnableClassroomGallery(ov.systemSettings.enableClassroomGallery !== false);
          if (ov.systemSettings.bkashNumber) setSysBkash(String(ov.systemSettings.bkashNumber));
          if (ov.systemSettings.nagadNumber) setSysNagad(String(ov.systemSettings.nagadNumber));
          if (ov.systemSettings.rocketNumber) setSysRocket(String(ov.systemSettings.rocketNumber));
        }
        setAdmissions(adm.admissions);
        setLeads(crm.leads);
        setOpsData(ops);
        setResetRequests(resets.requests);
        setAdminNotices(nts.notices || []);
        if (tpl.idCardTemplate?.headerBg) setIdCardTemplate(tpl.idCardTemplate);
        if (tpl.certificateTemplate?.ceoSignatureLine) setCertTemplate(tpl.certificateTemplate);
        if (tpl.eligibilityCriteria) setEligibilityCriteria(tpl.eligibilityCriteria);
      }
    } catch (err) {
      fail(err);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, [token, user.approvalStatus]);

  useEffect(() => {
    if (initialTabRequest?.tab) {
      setTab(initialTabRequest.tab);
    }
  }, [initialTabRequest?.nonce, initialTabRequest?.tab]);

  useEffect(() => {
    if (typeof unreadNotifsExternal === 'number') {
      setUnreadNotifs(unreadNotifsExternal);
    }
  }, [unreadNotifsExternal]);

  const effectiveUnread =
    typeof unreadNotifsExternal === 'number' ? unreadNotifsExternal : unreadNotifs;

  const updateUnreadCount = (next: number) => {
    setUnreadNotifs(next);
    onUnreadNotifsChange?.(next);
  };

  // Restricted Pending Approval Gate
  if (user.role !== 'super_admin' && user.approvalStatus !== 'approved') {
    return (
      <section className="py-16 bg-[#F8FAFC] dark:bg-slate-950 min-h-[70vh]">
        <div className="max-w-lg mx-auto px-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 space-y-5">
            <div className="flex items-center gap-3">
              <img
                src={ASSETS.logo}
                alt="ONNOROKOM IT Logo"
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-lg object-contain border border-slate-200 bg-white"
              />
              <div>
                <h1 className="text-xl font-bold text-[#0B2447] dark:text-white">
                  {user.fullName}
                </h1>
                <p className="text-xs text-amber-700 dark:text-amber-400 font-semibold">
                  Approval Status: {user.approvalStatus.toUpperCase()}
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {lang === 'bn'
                ? `আপনার ${user.role} অ্যাকাউন্টটি নিবন্ধিত হয়েছে (${user.studentIdCode})। সুপার অ্যাডমিন ONNOROKOM-IT অনুমোদন দেওয়ার পর সকল ক্লাস, রুটিন, অ্যাসাইনমেন্ট ও পরীক্ষার অ্যাক্সেস চালু হবে।`
                : `Your ${user.role} account (${user.studentIdCode}) is registered and awaiting Super Admin approval by ONNOROKOM-IT.`}
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#0B2447] dark:text-sky-200 bg-sky-50 dark:bg-slate-800 border border-sky-200 dark:border-slate-700 hover:bg-sky-100 rounded-lg cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>{lang === 'bn' ? 'অনুমোদন যাচাই করুন' : 'Refresh Status'}</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{lang === 'bn' ? 'লগআউট' : 'Sign Out'}</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const effectiveSys = overview?.systemSettings || systemSettings;
  const allowPracticeTab = isAdmin || effectiveSys.enableGamification !== false;
  const allowChatTab = isAdmin || effectiveSys.enableChat !== false;
  const allowAiTab = isAdmin || effectiveSys.enableAiAssistant !== false;

  const isBn = lang === 'bn';
  const navItems: { id: PortalTab; label: string; icon: typeof LayoutDashboard; show: boolean }[] = [
    { id: 'overview', label: isBn ? 'ওভারভিউ ড্যাশবোর্ড' : 'Overview', icon: LayoutDashboard, show: true },
    { id: 'notifications', label: isBn ? 'নোটিফিকেশন সেন্টার' : 'Notification Center', icon: Bell, show: isAdmin || isTeacher },
    { id: 'admissions', label: isBn ? 'ভর্তি ও সিআরএম' : 'Admissions & CRM', icon: ClipboardCheck, show: isAdmin },
    { id: 'courses', label: isBn ? 'কোর্স ও ব্যাচ' : 'Courses & Batches', icon: BookOpen, show: isAdmin || isTeacher },
    { id: 'routine', label: isBn ? 'ক্লাস রুটিন' : 'Class Routine', icon: Calendar, show: true },
    { id: 'users', label: isBn ? 'ইউজার ও অ্যাকাউন্ট নিরাপত্তা' : 'Users & Account Security', icon: Users, show: isAdmin },
    { id: 'attendance', label: isBn ? 'উপস্থিতি ও QR' : 'Attendance & QR', icon: QrCode, show: true },
    { id: 'finance', label: isBn ? 'ফি ও হিসাব' : 'Fees & Finance', icon: DollarSign, show: isAdmin || isTrainee },
    { id: 'exams_certs', label: isBn ? 'পরীক্ষা, সনদ ও আইডি' : 'Exams, Certs & ID', icon: Award, show: true },
    { id: 'lms', label: isBn ? 'লেকচার ও হোমওয়ার্ক' : 'Materials & Homework', icon: FileText, show: true },
    { id: 'practice', label: isBn ? 'টাইপিং ও মাউস ল্যাব' : 'Typing & Mouse Lab', icon: Keyboard, show: allowPracticeTab },
    { id: 'chat', label: isBn ? 'চ্যাট ও নোটিশ' : 'Chat & Notices', icon: MessageSquare, show: allowChatTab },
    { id: 'ai', label: isBn ? 'এআই অ্যাসিস্ট্যান্ট' : 'AI Assistant', icon: Bot, show: allowAiTab },
    { id: 'ops_admin', label: isBn ? 'সিএমএস, গ্যালারি ও ব্যাকআপ' : 'CMS, Gallery, HR & Backup', icon: Settings, show: isAdmin },
    { id: 'dev_tracker', label: isBn ? 'ডেভেলপমেন্ট ট্র্যাকার' : 'Development Status & Feature Tracker', icon: Activity, show: isAdmin },
  ];

  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingRestoreSnap, setPendingRestoreSnap] = useState<{
    filename: string;
    exportedAt?: string;
    data: Record<string, unknown>;
  } | null>(null);
  const [restoringBackup, setRestoringBackup] = useState(false);

  const handleBackupDownload = async () => {
    try {
      const snap = await apiRequest<Record<string, unknown>>('/api/admin/backup/export', { token });
      const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `onnorokom-it-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      flash('Full JSON database backup downloaded.');
    } catch (err) {
      fail(err);
    }
  };

  const handleConfirmBackupRestore = async () => {
    if (!pendingRestoreSnap) return;
    setRestoringBackup(true);
    try {
      const res = await apiRequest<{ ok: boolean; restoredTables: number; restoredRows: number }>(
        '/api/admin/backup/restore',
        {
          method: 'POST',
          token,
          body: pendingRestoreSnap.data,
        },
      );
      setPendingRestoreSnap(null);
      flash(`Backup restored safely (${res.restoredTables} tables, ${res.restoredRows} rows).`);
      loadWorkspace();
      onRefreshPublicData();
    } catch (err) {
      fail(err);
    } finally {
      setRestoringBackup(false);
    }
  };

  return (
    <section className="bg-[#F8FAFC] dark:bg-slate-950 min-h-[82vh]">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Sidebar */}
          <aside className="lg:col-span-3 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={ASSETS.logo}
                  alt="ONNOROKOM IT Logo"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-lg object-contain bg-white border border-slate-200 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#0B2447] dark:text-white truncate">
                    {user.fullName}
                  </div>
                  <div className="text-xs text-sky-700 dark:text-sky-400 font-medium truncate">
                    {user.role === 'super_admin'
                      ? isBn
                        ? 'সিইও / সুপার অ্যাডমিন'
                        : 'CEO / Super Admin'
                      : user.role === 'teacher'
                        ? isBn
                          ? 'প্রশিক্ষক'
                          : 'Teacher'
                        : isBn
                          ? 'শিক্ষার্থী'
                          : 'Trainee'}{' '}
                    · {user.studentIdCode}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen((prev) => !prev)}
                aria-expanded={mobileNavOpen}
                aria-label={isBn ? 'পোর্টাল মেনু' : 'Toggle portal menu'}
                className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[#0B2447] dark:text-sky-300 shrink-0 cursor-pointer"
              >
                <Menu className="w-3.5 h-3.5" />
                <span>{navItems.find((n) => n.id === tab)?.label.split(' ')[0] || (isBn ? 'মেনু' : 'Menu')}</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${mobileNavOpen ? 'rotate-180' : ''}`} />
              </button>
            </div>

            <nav className={`${mobileNavOpen ? 'block' : 'hidden'} lg:block space-y-1`}>
              {navItems
                .filter((n) => n.show)
                .map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTab(item.id);
                        setMobileNavOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0B2447] text-white dark:bg-sky-600'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate flex-1 text-left">{item.label}</span>
                      {item.id === 'notifications' && effectiveUnread > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-red-600 text-white shrink-0 font-mono">
                          {effectiveUnread}
                        </span>
                      )}
                      {item.id === 'chat' && !isAdmin && !isTeacher && effectiveUnread > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-sky-600 text-white shrink-0">
                          {effectiveUnread}
                        </span>
                      )}
                    </button>
                  );
                })}
            </nav>

            <div className={`${mobileNavOpen ? 'block' : 'hidden'} lg:block pt-4 border-t border-slate-100 dark:border-slate-800`}>
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs sm:text-sm font-medium text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{isBn ? 'লগ-আউট' : 'Sign Out'}</span>
              </button>
            </div>
          </aside>

          {/* Main Workspace */}
          <div className="lg:col-span-9 min-w-0 space-y-6">
            {statusMsg && (
              <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs sm:text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{statusMsg}</span>
              </div>
            )}
            {errorMsg && (
              <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs sm:text-sm text-red-800 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            {/* 1. OVERVIEW (ROLE-SPECIFIC DASHBOARDS) */}
            {tab === 'overview' && (
              <div className="space-y-6">
                {/* Role Banner */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                      {isAdmin
                        ? lang === 'bn'
                          ? 'সুপার অ্যাডমিন কমান্ড সেন্টার'
                          : 'Super Admin Command Center'
                        : isTeacher
                          ? lang === 'bn'
                            ? 'প্রশিক্ষক / টিচার ড্যাশবোর্ড'
                            : 'Instructor / Teacher Dashboard'
                          : lang === 'bn'
                            ? 'শিক্ষার্থী / ট্রেইনি ড্যাশবোর্ড'
                            : 'Trainee / Student Dashboard'}
                    </div>
                    <h1 className="text-xl sm:text-2xl font-bold text-[#0B2447] dark:text-white mt-0.5">
                      {lang === 'bn' ? `স্বাগতম, ${user.fullName}` : `Welcome, ${user.fullName}`}
                    </h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {isAdmin
                        ? isBn
                          ? 'পূর্ণ অ্যাডমিন নিয়ন্ত্রণ: ভর্তি, ইউজার অনুমোদন, হিসাব, পরীক্ষা, সনদ, সিএমএস ও ব্যাকআপ।'
                          : 'Full exclusive system control: Admissions, Users, Finance, Exams, Certificates, CMS & Backups.'
                        : isTeacher
                          ? isBn
                            ? 'ক্লাস উপস্থিতি, QR চেক-ইন, লেকচার শীট, হোমওয়ার্ক মূল্যায়ন ও অনলাইন পরীক্ষা পরিচালনা করুন।'
                            : 'Manage class attendance, QR check-ins, study materials, homework grading & online exams.'
                          : isBn
                            ? 'উপস্থিতি, QR চেক-ইন, ফি ও রসিদ, MCQ পরীক্ষা, টাইপিং/মাউস ল্যাব ও সনদ দেখুন।'
                            : 'Track attendance, QR check-in, fees & receipts, MCQ exams, Typing/Mouse labs & Certificates.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(isAdmin || isTeacher) && (
                      <button
                        type="button"
                        onClick={() => setTab('notifications')}
                        className="relative inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 text-[#0B2447] dark:text-sky-300 hover:bg-sky-100 cursor-pointer"
                      >
                        <Bell className="w-4 h-4 text-sky-600" />
                        <span>{isBn ? 'নোটিফিকেশন' : 'Notifications'}</span>
                        {effectiveUnread > 0 && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-red-600 text-white font-mono">
                            {effectiveUnread}
                          </span>
                        )}
                      </button>
                    )}
                    <div className="text-xs font-mono px-3 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-[#0B2447] dark:text-sky-300">
                      ID: {user.studentIdCode || 'OIT-MEMBER'}
                    </div>
                  </div>
                </div>

                {/* SUPER ADMIN KPIs & QUICK COMMANDS */}
                {isAdmin && overview && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                      {[
                        { label: isBn ? 'শিক্ষার্থী' : 'Trainees', val: overview.kpis.studentsCount },
                        { label: isBn ? 'প্রশিক্ষক' : 'Teachers', val: overview.kpis.teachersCount },
                        { label: isBn ? 'অনুমোদন পেন্ডিং' : 'Pending Approvals', val: overview.kpis.pendingUsers },
                        { label: isBn ? 'সক্রিয় কোর্স / ব্যাচ' : 'Active Courses / Batches', val: `${overview.kpis.coursesCount} / ${overview.kpis.batchesCount}` },
                        { label: isBn ? 'পেন্ডিং ভর্তি আবেদন' : 'Pending Admissions', val: overview.kpis.pendingAdmissions },
                        { label: isBn ? 'লিড / সাপোর্ট টিকেট' : 'CRM Leads / Tickets', val: `${overview.kpis.leadsCount} / ${overview.kpis.openTickets}` },
                        { label: isBn ? 'যাচাইকৃত আয়' : 'Verified Revenue', val: `৳${overview.kpis.revenue}` },
                        { label: isBn ? 'মোট বকেয়া / নিট' : 'Total Due / Net', val: `৳${overview.kpis.totalDue} / ৳${overview.kpis.netProfit}` },
                      ].map((kpi) => (
                        <div
                          key={kpi.label}
                          className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
                        >
                          <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
                          <div className="text-xl sm:text-2xl font-bold text-[#0B2447] dark:text-white font-mono tabular-nums mt-1">
                            {kpi.val}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setTab('admissions')}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0B2447] text-white cursor-pointer"
                      >
                        {isBn ? 'ভর্তি ও সিআরএম যাচাই' : 'Review Admissions & CRM'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('courses')}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer"
                      >
                        {isBn ? 'কোর্স ও ব্যাচ পরিচালনা' : 'Manage Courses & Batches'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('routine')}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer"
                      >
                        {isBn ? 'সাপ্তাহিক ক্লাস রুটিন' : 'Weekly Class Routine'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('users')}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer"
                      >
                        {isBn ? 'ইউজার, পাসওয়ার্ড ও অ্যাডমিন নিরাপত্তা' : 'Users & Admin Security'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('notifications')}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-sky-300 text-[#0B2447] dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 cursor-pointer"
                      >
                        {isBn ? `নোটিফিকেশন সেন্টার (${effectiveUnread})` : `Notification Center (${effectiveUnread})`}
                      </button>
                      {onOpenCms && (
                        <button
                          type="button"
                          onClick={onOpenCms}
                          className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-600 text-white cursor-pointer"
                        >
                          {isBn ? 'পাবলিক সিএমএস এডিটর' : 'Open Public CMS Editor'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setTab('ops_admin');
                          setTimeout(() => {
                            document
                              .getElementById('admin-media-gallery-cms')
                              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }, 80);
                        }}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
                      >
                        {isBn ? 'হোমপেজ ছবি ও ভিডিও গ্যালারি' : 'Homepage Media & Gallery'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('dev_tracker')}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-sky-300 text-sky-800 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 cursor-pointer"
                      >
                        {isBn ? 'ডেভেলপমেন্ট স্ট্যাটাস ও ট্র্যাকার' : 'Development Status & Tracker'}
                      </button>
                    </div>
                  </div>
                )}

                {/* TEACHER KPIs & QUICK ACTIONS */}
                {isTeacher && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      {[
                        { label: isBn ? 'সক্রিয় কোর্স' : 'Active Courses', val: courses.length },
                        { label: isBn ? 'ভর্তিকৃত শিক্ষার্থী' : 'Enrolled Trainees', val: enrollments.length },
                        {
                          label: isBn ? 'মূল্যায়ন বাকি' : 'Pending Grading',
                          val: submissions.filter((s) => String(s.status) !== 'Graded').length,
                        },
                        { label: isBn ? 'প্রকাশিত পরীক্ষা' : 'Published Exams', val: exams.length },
                      ].map((kpi) => (
                        <div
                          key={kpi.label}
                          className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
                        >
                          <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
                          <div className="text-xl sm:text-2xl font-bold text-[#0B2447] dark:text-white font-mono tabular-nums mt-1">
                            {kpi.val}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setTab('routine')}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-600 text-white cursor-pointer"
                      >
                        {isBn ? 'আমার ক্লাস রুটিন ও লগ' : 'My Class Routine & Logs'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('attendance')}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0B2447] text-white cursor-pointer"
                      >
                        {isBn ? 'উপস্থিতি / ব্যাচ QR তৈরি' : 'Mark Attendance / Batch QR'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('lms')}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer"
                      >
                        {isBn ? 'লেকচার আপলোড ও হোমওয়ার্ক নম্বর' : 'Upload Material / Grade Homework'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('exams_certs')}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer"
                      >
                        {isBn ? 'পরীক্ষার ফলাফল দেখুন' : 'Review Exam Results'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('notifications')}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-sky-300 text-[#0B2447] dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 cursor-pointer"
                      >
                        {isBn ? `নোটিফিকেশন সেন্টার (${effectiveUnread})` : `Notification Center (${effectiveUnread})`}
                      </button>
                    </div>
                  </div>
                )}

                {/* TRAINEE / STUDENT KPIs & QUICK ACTIONS */}
                {isTrainee && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      {[
                        { label: isBn ? 'ভর্তিকৃত কোর্স' : 'Enrolled Courses', val: enrollments.length },
                        {
                          label: isBn ? 'ক্লাস উপস্থিতি' : 'Classes Attended',
                          val: attendance.filter((a) => String(a.status) === 'Present').length,
                        },
                        {
                          label: isBn ? 'মোট বকেয়া ফি' : 'Total Fee Due',
                          val: `৳${enrollments.reduce((acc, e) => acc + Number(e.due_amount || 0), 0)}`,
                        },
                        { label: isBn ? 'আমার সনদপত্র' : 'My Certificates', val: certificates.length },
                      ].map((kpi) => (
                        <div
                          key={kpi.label}
                          className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
                        >
                          <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
                          <div className="text-xl sm:text-2xl font-bold text-[#0B2447] dark:text-white font-mono tabular-nums mt-1">
                            {kpi.val}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setTab('routine')}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-sky-300 bg-sky-50 text-[#0B2447] dark:bg-sky-950/40 dark:text-sky-200 cursor-pointer"
                      >
                        {isBn ? 'আমার ক্লাস রুটিন' : 'My Class Routine'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('attendance')}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0B2447] text-white cursor-pointer"
                      >
                        {isBn ? 'QR ক্লাস চেক-ইন' : 'QR Class Check-In'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('practice')}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-600 text-white cursor-pointer"
                      >
                        {isBn ? 'টাইপিং ও মাউস ল্যাব' : 'Open Typing & Mouse Lab'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('exams_certs')}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer"
                      >
                        {isBn ? 'অনলাইন MCQ পরীক্ষা' : 'Take Online MCQ Exam'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('finance')}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer"
                      >
                        {isBn ? 'ফি পরিশোধ ও রসিদ' : 'Pay Fee / Receipts'}
                      </button>
                    </div>

                    <ExternalLinksSection
                      links={externalLinks}
                      locations={['student_dashboard', 'useful_links']}
                      lang={lang}
                      compact
                      eyebrowBn="প্রশিক্ষণ সহায়ক লিংক"
                      eyebrowEn="Recommended Practice & Learning Tools"
                      headingBn="মাউস, কিবোর্ড ও অনলাইন প্র্যাকটিস ওয়েবসাইট"
                      headingEn="Practice Portals & Useful Student Tools"
                    />
                  </div>
                )}

                {isTrainee &&
                  (traineePhotoInfo?.status === 'correction_required' ||
                    idCards[0]?.photo_status === 'correction_required') && (
                    <div className="bg-amber-50 dark:bg-amber-950/30 border-2 border-amber-400 dark:border-amber-700 rounded-xl p-5 space-y-4">
                      <div>
                        <h2 className="text-base font-bold text-amber-900 dark:text-amber-300 flex items-center gap-2">
                          <Camera className="w-4 h-4" />
                          <span>
                            {lang === 'bn'
                              ? 'ছবি সংশোধনের অনুরোধ করা হয়েছে — নতুন পোর্ট্রেট ছবি আপলোড করুন'
                              : 'Photo Correction Requested — Upload Updated Portrait'}
                          </span>
                        </h2>
                        <p className="text-xs text-amber-800 dark:text-amber-200 mt-1">
                          {traineePhotoInfo?.review_note ||
                            String(idCards[0]?.photo_review_note || 'Please upload a clear portrait photograph.')}
                        </p>
                      </div>
                      <StudentPhotoCropper
                        lang={lang}
                        value={traineeReuploadPayload}
                        onChange={setTraineeReuploadPayload}
                        label={lang === 'bn' ? 'সংশোধিত পোর্ট্রেট ছবি' : 'Updated Student Portrait'}
                      />
                      <button
                        type="button"
                        disabled={!traineeReuploadPayload?.croppedDataUrl}
                        onClick={async () => {
                          if (!traineeReuploadPayload?.croppedDataUrl) return;
                          try {
                            await apiRequest('/api/trainee/photo-resubmit', {
                              method: 'POST',
                              token,
                              body: {
                                photoCroppedDataUrl: traineeReuploadPayload.croppedDataUrl,
                                photoOriginalDataUrl: traineeReuploadPayload.originalDataUrl,
                              },
                            });
                            setTraineeReuploadPayload(null);
                            flash(
                              lang === 'bn'
                                ? 'সংশোধিত ছবি সফলভাবে জমা হয়েছে (অ্যাডমিন অনুমোদনের অপেক্ষায়)।'
                                : 'Updated photograph submitted for Admin review.',
                            );
                            loadWorkspace();
                          } catch (err) {
                            fail(err);
                          }
                        }}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        {lang === 'bn' ? 'সংশোধিত ছবি জমা দিন' : 'Upload Corrected Photo'}
                      </button>
                    </div>
                  )}

                {isTrainee && (
                  <TraineeAgreementPanel
                    lang={lang}
                    token={token}
                    studentName={user.fullName}
                    onNotify={flash}
                    onError={fail}
                  />
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                  <div className="space-y-3">
                    {idCards.length > 0 && !isAdmin ? (
                      <BrandedIdCard
                        fullName={String(idCards[0].full_name)}
                        idCode={String(idCards[0].student_id_code)}
                        role="Trainee"
                        courseLabel={String(idCards[0].course_title)}
                        batchCode={String(idCards[0].batch_code)}
                        admissionDate={String(idCards[0].admission_date)}
                        issueDate={String(idCards[0].issue_date)}
                        validUntil={String(idCards[0].valid_until)}
                        qrToken={String(idCards[0].qr_token)}
                        photoUrl={
                          idCards[0].photo_id
                            ? `/api/photos/${String(idCards[0].photo_id)}/image`
                            : null
                        }
                        token={token}
                        status={String(idCards[0].status)}
                      />
                    ) : (
                      <BrandedIdCard
                        fullName={user.fullName}
                        idCode={user.studentIdCode || 'OIT-ID'}
                        role={
                          isAdmin ? 'Super Admin / CEO' : isTeacher ? 'Instructor' : 'Trainee'
                        }
                        courseLabel={
                          enrollments[0]
                            ? String(enrollments[0].course_title)
                            : INSTITUTION_INFO.nameEn
                        }
                        token={token}
                      />
                    )}
                    {isTrainee && enrollments[0] && (
                      <button
                        type="button"
                        onClick={() => {
                          const enr = enrollments[0];
                          const cardPhoto = idCards[0]?.photo_id
                            ? `/api/photos/${String(idCards[0].photo_id)}/image`
                            : enr.photo_id
                              ? `/api/photos/${String(enr.photo_id)}/image`
                              : null;
                          void downloadStudentDocumentPdf({
                            studentName: String(enr.student_name || user.fullName),
                            studentIdCode: String(enr.student_id_code || user.studentIdCode || 'OIT-STU'),
                            mobile: String(enr.student_mobile || user.mobile || ''),
                            courseTitle: String(enr.course_title),
                            batchCode: String(enr.batch_code),
                            enrollmentStatus: String(enr.status || 'Active'),
                            admissionDate: String(enr.enrolled_at || '').slice(0, 10),
                            totalFee: Number(enr.total_fee || 0),
                            discountAmount: Number(enr.discount_amount || 0),
                            paidAmount: Number(enr.paid_amount || 0),
                            dueAmount: Number(enr.due_amount || 0),
                            photoUrl: cardPhoto,
                            token,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B2447] dark:text-sky-300 border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 rounded-lg cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>
                          {isBn ? 'অফিসিয়াল স্টুডেন্ট ডকুমেন্ট PDF' : 'Download Student Document PDF'}
                        </span>
                      </button>
                    )}
                  </div>

                  {isAdmin ? (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                      <div className="flex items-center gap-2 font-bold text-sm text-[#0B2447] dark:text-white">
                        <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        <span>
                          {isBn
                            ? 'সুপার অ্যাডমিন নিরাপত্তা ও OTP পাসওয়ার্ড সুরক্ষা'
                            : 'Super Admin OTP-Protected Credentials'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {isBn
                          ? 'সুপার অ্যাডমিন মোবাইল নম্বর, প্রোফাইল ও পাসওয়ার্ড পরিবর্তনের জন্য ৬-অঙ্কের OTP যাচাই বাধ্যতামূলক।'
                          : 'Super Admin display identity, mobile number, and password updates require 6-digit OTP verification in Users -> Admin Account & Security.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setTab('users')}
                        className="px-4 py-2 text-xs font-medium text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
                      >
                        {isBn ? 'অ্যাডমিন অ্যাকাউন্ট ও OTP সেটিংসে যান →' : 'Open Admin Account & OTP Security →'}
                      </button>
                    </div>
                  ) : (
                    <form
                      onSubmit={async (e: FormEvent) => {
                        e.preventDefault();
                        try {
                          await apiRequest('/api/auth/change-password', {
                            method: 'POST',
                            token,
                            body: { currentPassword: currPass, newPassword: newPass },
                          });
                          setCurrPass('');
                          setNewPass('');
                          flash('Password updated securely.');
                        } catch (err) {
                          fail(err);
                        }
                      }}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
                    >
                      <div className="flex items-center gap-2 font-bold text-sm text-[#0B2447] dark:text-white">
                        <ShieldCheck className="w-4 h-4 text-sky-600" />
                        <span>{isBn ? 'অ্যাকাউন্ট পাসওয়ার্ড পরিবর্তন' : 'Change Account Password'}</span>
                      </div>
                      <input
                        type="password"
                        required
                        placeholder={isBn ? 'বর্তমান পাসওয়ার্ড' : 'Current Password'}
                        value={currPass}
                        onChange={(e) => setCurrPass(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        type="password"
                        required
                        minLength={8}
                        placeholder={isBn ? 'নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)' : 'New Password (min 8 chars)'}
                        value={newPass}
                        onChange={(e) => setNewPass(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-medium text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
                      >
                        {isBn ? 'পাসওয়ার্ড আপডেট করুন' : 'Update Password'}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            )}

            {/* 2. ADMISSIONS & CRM */}
            {tab === 'admissions' && isAdmin && (
              <div className="space-y-6">
                {replacingPhotoId !== null && (
                  <div className="bg-white dark:bg-slate-900 border-2 border-sky-600 rounded-xl p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-[#0B2447] dark:text-white flex items-center gap-2">
                        <Camera className="w-4 h-4 text-sky-600" />
                        <span>Replace Student Photograph (Photo ID #{replacingPhotoId})</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setReplacingPhotoId(null);
                          setReplacePhotoPayload(null);
                        }}
                        className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                    <StudentPhotoCropper
                      lang={lang}
                      value={replacePhotoPayload}
                      onChange={setReplacePhotoPayload}
                      label="Upload & Crop Corrected Student Portrait"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={!replacePhotoPayload?.croppedDataUrl}
                        onClick={async () => {
                          if (!replacePhotoPayload) return;
                          try {
                            await apiRequest(`/api/admin/photos/${replacingPhotoId}/replace`, {
                              method: 'POST',
                              token,
                              body: {
                                photoCroppedDataUrl: replacePhotoPayload.croppedDataUrl,
                                photoOriginalDataUrl: replacePhotoPayload.originalDataUrl,
                              },
                            });
                            setReplacingPhotoId(null);
                            setReplacePhotoPayload(null);
                            flash('Student photograph replaced & approved cleanly.');
                            loadWorkspace();
                          } catch (err) {
                            fail(err);
                          }
                        }}
                        className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        Save Replaced Portrait Photo
                      </button>
                    </div>
                  </div>
                )}

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                  <h2 className="text-lg font-bold text-[#0B2447] dark:text-white">
                    Online Admissions & Photo Review (Approval Auto-Creates Trainee Account, ID Card & Fee Ledger)
                  </h2>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {admissions.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4">No admissions submitted yet.</p>
                    ) : (
                      admissions.map((adm) => {
                        const photoId = adm.photo_id ? Number(adm.photo_id) : null;
                        const photoStatus = String(adm.photo_status || 'none');
                        const admKey = String(adm.id);
                        return (
                          <div
                            key={admKey}
                            className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-sm"
                          >
                            <div className="flex items-start gap-4">
                              <div className="w-16 h-20 rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                                {photoId ? (
                                  <AuthorizedImage
                                    src={`/api/photos/${photoId}/image`}
                                    token={token}
                                    alt={String(adm.student_name)}
                                    className="w-full h-full object-cover"
                                    fallback={<User className="w-6 h-6 text-slate-400" />}
                                  />
                                ) : (
                                  <User className="w-6 h-6 text-slate-400" />
                                )}
                              </div>
                              <div className="space-y-1">
                                <div className="font-bold text-slate-900 dark:text-white">
                                  {String(adm.student_name)}{' '}
                                  <span className="font-mono text-xs text-sky-700 dark:text-sky-400">
                                    ({String(adm.application_id)})
                                  </span>
                                </div>
                                <div className="text-xs text-slate-500">
                                  {String(adm.course_title)} · Mobile: {String(adm.phone)} · Admission:{' '}
                                  <strong>{String(adm.status)}</strong>
                                </div>
                                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                                  {adm.rules_accepted ? (
                                    <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                      Rules Agreed ({String(adm.rules_version || 'v1.0')}) ·{' '}
                                      <span className="font-mono">{String(adm.agreement_code || 'Recorded')}</span>
                                      {adm.digital_signature ? ` · Sign: ${String(adm.digital_signature)}` : ''}
                                    </span>
                                  ) : (
                                    <span className="text-amber-700 dark:text-amber-400 font-medium">
                                      Legacy Admission — Agreement pending
                                    </span>
                                  )}
                                </div>
                                {photoId && (
                                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                    <span
                                      className={`px-2 py-0.5 rounded font-semibold ${
                                        photoStatus === 'approved'
                                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                          : photoStatus === 'rejected' || photoStatus === 'correction_required'
                                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                            : 'bg-sky-50 text-sky-700 border border-sky-200'
                                      }`}
                                    >
                                      Photo: {photoStatus}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await apiRequest(`/api/admin/photos/${photoId}/review`, {
                                            method: 'PUT',
                                            token,
                                            body: { status: 'approved', publicDisplayAllowed: true },
                                          });
                                          flash(`Photo for ${adm.student_name} approved.`);
                                          loadWorkspace();
                                        } catch (err) {
                                          fail(err);
                                        }
                                      }}
                                      className="px-2 py-0.5 border border-emerald-300 text-emerald-700 rounded cursor-pointer"
                                    >
                                      Approve Photo
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setReplacingPhotoId(photoId);
                                        setReplacePhotoPayload(null);
                                      }}
                                      className="px-2 py-0.5 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                                    >
                                      Replace Photo
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await apiRequest(`/api/admin/photos/${photoId}/review`, {
                                            method: 'PUT',
                                            token,
                                            body: {
                                              status: photoStatus === 'approved' ? 'approved' : 'pending_review',
                                              publicDisplayAllowed: !Boolean(adm.public_display_allowed),
                                            },
                                          });
                                          flash('Updated public photo display permission.');
                                          loadWorkspace();
                                        } catch (err) {
                                          fail(err);
                                        }
                                      }}
                                      className="px-2 py-0.5 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                                    >
                                      Public: {adm.public_display_allowed ? 'Shown' : 'Hidden'}
                                    </button>
                                    <input
                                      type="text"
                                      placeholder="Photo correction note..."
                                      value={photoNoteById[admKey] || ''}
                                      onChange={(e) =>
                                        setPhotoNoteById((p) => ({ ...p, [admKey]: e.target.value }))
                                      }
                                      className="px-2 py-0.5 text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 w-full sm:w-40 min-w-0"
                                    />
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await apiRequest(`/api/admin/photos/${photoId}/review`, {
                                            method: 'PUT',
                                            token,
                                            body: {
                                              status: 'correction_required',
                                              reviewNote:
                                                photoNoteById[admKey] ||
                                                'Please submit a clearer portrait photo.',
                                              publicDisplayAllowed: false,
                                            },
                                          });
                                          flash('Correction requested for student photo.');
                                          loadWorkspace();
                                        } catch (err) {
                                          fail(err);
                                        }
                                      }}
                                      className="px-2 py-0.5 border border-amber-300 text-amber-800 rounded cursor-pointer"
                                    >
                                      Req Correction
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  void downloadAdmissionFormPdf({
                                    applicationId: String(adm.application_id),
                                    studentName: String(adm.student_name),
                                    guardianName: String(adm.guardian_name || ''),
                                    dob: String(adm.dob || ''),
                                    phone: String(adm.phone || ''),
                                    whatsapp: String(adm.whatsapp || ''),
                                    address: String(adm.address || ''),
                                    education: String(adm.education || ''),
                                    emergencyContact: String(adm.emergency_contact || ''),
                                    courseTitle: String(adm.course_title || ''),
                                    preferredBatch: String(adm.preferred_batch || ''),
                                    status: String(adm.status || ''),
                                    submittedAt: String(adm.submitted_at || ''),
                                    photoUrl: photoId ? `/api/photos/${photoId}/image` : null,
                                    agreementCode: adm.agreement_code ? String(adm.agreement_code) : undefined,
                                    rulesVersion: adm.rules_version ? String(adm.rules_version) : undefined,
                                    rulesAcceptedAt: adm.rules_accepted_at
                                      ? String(adm.rules_accepted_at)
                                      : undefined,
                                    digitalSignature: adm.digital_signature
                                      ? String(adm.digital_signature)
                                      : undefined,
                                    token,
                                  }).catch(fail)
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Form PDF</span>
                              </button>
                              <input
                                type="number"
                                min={0}
                                placeholder="Discount ৳"
                                value={admDiscountById[admKey] || ''}
                                onChange={(e) =>
                                  setAdmDiscountById((p) => ({ ...p, [admKey]: e.target.value }))
                                }
                                className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                              />
                              {(['Approved', 'Correction Required', 'Rejected'] as const).map(
                                (decision) => (
                                  <button
                                    key={decision}
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        const res = await apiRequest<{
                                          studentIdCode?: string;
                                          qrToken?: string;
                                        }>(`/api/admissions/${adm.id}/decision`, {
                                          method: 'PUT',
                                          token,
                                          body: {
                                            status: decision,
                                            discountAmount: Number(admDiscountById[admKey] || 0),
                                          },
                                        });
                                        flash(
                                          decision === 'Approved' && res.studentIdCode
                                            ? `Approved! Created Student ID ${res.studentIdCode} & Auto-Generated ID Card (${res.qrToken}).`
                                            : `Application ${adm.application_id} marked ${decision}.`,
                                        );
                                        loadWorkspace();
                                        onRefreshPublicData();
                                      } catch (err) {
                                        fail(err);
                                      }
                                    }}
                                    className={`px-2.5 py-1.5 rounded-md border cursor-pointer ${
                                      decision === 'Approved'
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'border-slate-300 dark:border-slate-700'
                                    }`}
                                  >
                                    {decision}
                                  </button>
                                ),
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <AdminAdmissionRulesManager
                  lang={lang}
                  token={token}
                  refreshTrigger={admissions.length}
                  onNotify={flash}
                  onError={fail}
                />

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                  <h3 className="text-base font-bold text-[#0B2447] dark:text-white">
                    CRM Leads Pipeline ({leads.length})
                  </h3>
                  <form
                    onSubmit={async (e: FormEvent) => {
                      e.preventDefault();
                      try {
                        await apiRequest('/api/crm/leads', {
                          method: 'POST',
                          token,
                          body: {
                            name: leadName,
                            phone: leadPhone,
                            source: leadSource,
                            interestCourse: leadCourse,
                            notes: leadNotes,
                          },
                        });
                        setLeadName('');
                        setLeadPhone('');
                        setLeadNotes('');
                        flash('CRM lead added.');
                        loadWorkspace();
                      } catch (err) {
                        fail(err);
                      }
                    }}
                    className="grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs"
                  >
                    <input
                      required
                      placeholder="Lead Name"
                      value={leadName}
                      onChange={(e) => setLeadName(e.target.value)}
                      className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <input
                      required
                      placeholder="Mobile Number"
                      value={leadPhone}
                      onChange={(e) => setLeadPhone(e.target.value)}
                      className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <input
                      placeholder="Course Interest"
                      value={leadCourse}
                      onChange={(e) => setLeadCourse(e.target.value)}
                      className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <select
                      value={leadSource}
                      onChange={(e) => setLeadSource(e.target.value)}
                      className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="Walk-in">Walk-in</option>
                      <option value="Phone Call">Phone Call</option>
                      <option value="Facebook">Facebook</option>
                      <option value="Website">Website</option>
                    </select>
                    <input
                      placeholder="Follow-up notes"
                      value={leadNotes}
                      onChange={(e) => setLeadNotes(e.target.value)}
                      className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button
                      type="submit"
                      className="px-3 py-2 font-medium text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
                    >
                      + Add Lead
                    </button>
                  </form>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {leads.map((l) => (
                      <div key={String(l.id)} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <strong>{String(l.name)}</strong> ({String(l.phone)}) · {String(l.interest_course)} · Source: {String(l.source)}
                          {l.notes ? ` · ${String(l.notes)}` : ''}
                        </span>
                        <div className="flex items-center gap-2">
                          <select
                            value={String(l.status)}
                            onChange={async (e) => {
                              try {
                                await apiRequest(`/api/crm/leads/${l.id}`, {
                                  method: 'PUT',
                                  token,
                                  body: { status: e.target.value },
                                });
                                flash(`Lead ${l.name} updated to ${e.target.value}.`);
                                loadWorkspace();
                              } catch (err) {
                                fail(err);
                              }
                            }}
                            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold text-sky-700 dark:text-sky-400"
                          >
                            <option value="New">New</option>
                            <option value="Contacted">Contacted</option>
                            <option value="Follow-up">Follow-up</option>
                            <option value="Admitted">Admitted</option>
                            <option value="Closed">Closed</option>
                          </select>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiRequest(`/api/crm/leads/${l.id}`, {
                                  method: 'DELETE',
                                  token,
                                });
                                flash(`Lead ${l.name} deleted.`);
                                loadWorkspace();
                              } catch (err) {
                                fail(err);
                              }
                            }}
                            className="px-2 py-1 border border-red-300 text-red-700 rounded cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 3. COURSES & BATCHES */}
            {tab === 'courses' && (isAdmin || isTeacher) && (
              <div className="space-y-6">
                {isAdmin && (
                  <form
                    onSubmit={async (e: FormEvent) => {
                      e.preventDefault();
                      try {
                        await apiRequest('/api/courses', {
                          method: 'POST',
                          token,
                          body: {
                            code: newCourseCode,
                            titleBn: newCourseTitle,
                            titleEn: newCourseTitle,
                            durationBn: newCourseDuration,
                            regularFee: Number(newCourseRegFee),
                            offerFee: Number(newCourseOfferFee),
                          },
                        });
                        setNewCourseTitle('');
                        setNewCourseCode('');
                        flash('New course created & published.');
                        loadWorkspace();
                        onRefreshPublicData();
                      } catch (err) {
                        fail(err);
                      }
                    }}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
                  >
                    <div>
                      <label className="text-xs font-medium block mb-1">Course Code</label>
                      <input
                        required
                        placeholder="OIT-501"
                        value={newCourseCode}
                        onChange={(e) => setNewCourseCode(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs font-medium block mb-1">Course Title</label>
                      <input
                        required
                        placeholder="Graphic Design / Web Design"
                        value={newCourseTitle}
                        onChange={(e) => setNewCourseTitle(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium block mb-1">Duration</label>
                      <input
                        required
                        placeholder="2 Months"
                        value={newCourseDuration}
                        onChange={(e) => setNewCourseDuration(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium block mb-1">Reg / Offer Fee (৳)</label>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          required
                          placeholder="Reg"
                          value={newCourseRegFee}
                          onChange={(e) => setNewCourseRegFee(e.target.value)}
                          className="w-1/2 px-2 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                        <input
                          type="number"
                          required
                          placeholder="Offer"
                          value={newCourseOfferFee}
                          onChange={(e) => setNewCourseOfferFee(e.target.value)}
                          className="w-1/2 px-2 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-medium text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
                    >
                      + Add Course
                    </button>
                  </form>
                )}

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                  <h2 className="text-base font-bold text-[#0B2447] dark:text-white">
                    Manage Courses & Fees ({courses.length})
                  </h2>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                    {courses.map((c) => (
                      <div key={c.id} className="py-3 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="font-bold flex flex-wrap items-center gap-2">
                              <span>{c.title.bn}</span>
                              {c.status === 'archived' && (
                                <span className="px-2 py-0.5 text-[10px] rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                                  Archived
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 font-mono">
                              {c.code} · {c.duration.bn} · Reg ৳{c.regularFee} / Offer ৳{c.offerFee} · Seats: {c.availableSeats}
                            </div>
                          </div>
                          {isAdmin && editingCourseId !== c.id && (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCourseId(c.id);
                                  const modLines = (c.syllabusModules || [])
                                    .map((m) => `${m.title.en || m.title.bn} :: ${(m.topics || []).join(', ')}`)
                                    .join('\n');
                                  setEditingCourseDraft({
                                    titleBn: c.title.bn,
                                    titleEn: c.title.en || c.title.bn,
                                    durationBn: c.duration.bn,
                                    durationEn: c.duration.en || c.duration.bn,
                                    regularFee: String(c.regularFee),
                                    offerFee: String(c.offerFee),
                                    availableSeats: String(c.availableSeats),
                                    descriptionBn: c.description?.bn || '',
                                    descriptionEn: c.description?.en || '',
                                    syllabusText: modLines,
                                    status: c.status === 'archived' ? 'archived' : 'active',
                                  });
                                }}
                                className="px-3 py-1.5 text-xs border border-sky-300 text-[#0B2447] dark:text-sky-300 rounded-md cursor-pointer"
                              >
                                Edit Course
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const nextStatus = c.status === 'archived' ? 'active' : 'archived';
                                    await apiRequest(`/api/courses/${c.id}`, {
                                      method: 'PUT',
                                      token,
                                      body: { status: nextStatus },
                                    });
                                    flash(`Course ${c.code} set to ${nextStatus}.`);
                                    loadWorkspace();
                                    onRefreshPublicData();
                                  } catch (err) {
                                    fail(err);
                                  }
                                }}
                                className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
                              >
                                {c.status === 'archived' ? 'Restore' : 'Archive'}
                              </button>
                              {confirmDeleteCourseId === c.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await apiRequest(`/api/courses/${c.id}`, {
                                          method: 'DELETE',
                                          token,
                                        });
                                        setConfirmDeleteCourseId(null);
                                        flash(`Course ${c.code} deleted.`);
                                        loadWorkspace();
                                        onRefreshPublicData();
                                      } catch (err) {
                                        setConfirmDeleteCourseId(null);
                                        fail(err);
                                      }
                                    }}
                                    className="px-2.5 py-1 text-xs bg-red-600 text-white rounded cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCourseId(null)}
                                    className="px-2 py-1 text-xs border border-slate-300 rounded cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCourseId(c.id)}
                                  className="px-2.5 py-1.5 text-xs border border-red-300 text-red-700 rounded-md cursor-pointer"
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {isAdmin && editingCourseId === c.id && (
                          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs">
                            <div className="sm:col-span-2">
                              <label className="block font-medium mb-1">Course Title (BN)</label>
                              <input
                                value={editingCourseDraft.titleBn}
                                onChange={(e) =>
                                  setEditingCourseDraft((p) => ({ ...p, titleBn: e.target.value }))
                                }
                                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block font-medium mb-1">Course Title (EN)</label>
                              <input
                                value={editingCourseDraft.titleEn}
                                onChange={(e) =>
                                  setEditingCourseDraft((p) => ({ ...p, titleEn: e.target.value }))
                                }
                                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                            </div>
                            <div>
                              <label className="block font-medium mb-1">Duration (BN)</label>
                              <input
                                value={editingCourseDraft.durationBn}
                                onChange={(e) =>
                                  setEditingCourseDraft((p) => ({ ...p, durationBn: e.target.value }))
                                }
                                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                            </div>
                            <div>
                              <label className="block font-medium mb-1">Duration (EN)</label>
                              <input
                                value={editingCourseDraft.durationEn}
                                onChange={(e) =>
                                  setEditingCourseDraft((p) => ({ ...p, durationEn: e.target.value }))
                                }
                                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                            </div>
                            <div>
                              <label className="block font-medium mb-1">Regular Fee (৳)</label>
                              <input
                                type="number"
                                value={editingCourseDraft.regularFee}
                                onChange={(e) =>
                                  setEditingCourseDraft((p) => ({ ...p, regularFee: e.target.value }))
                                }
                                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                            </div>
                            <div>
                              <label className="block font-medium mb-1">Offer Fee (৳)</label>
                              <input
                                type="number"
                                value={editingCourseDraft.offerFee}
                                onChange={(e) =>
                                  setEditingCourseDraft((p) => ({ ...p, offerFee: e.target.value }))
                                }
                                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block font-medium mb-1">Seats / Status</label>
                              <div className="flex gap-1.5">
                                <input
                                  type="number"
                                  value={editingCourseDraft.availableSeats}
                                  onChange={(e) =>
                                    setEditingCourseDraft((p) => ({
                                      ...p,
                                      availableSeats: e.target.value,
                                    }))
                                  }
                                  className="w-1/2 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                                />
                                <select
                                  value={editingCourseDraft.status}
                                  onChange={(e) =>
                                    setEditingCourseDraft((p) => ({
                                      ...p,
                                      status: e.target.value === 'archived' ? 'archived' : 'active',
                                    }))
                                  }
                                  className="w-1/2 px-1.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                                >
                                  <option value="active">Active</option>
                                  <option value="archived">Archived</option>
                                </select>
                              </div>
                            </div>
                            <div className="sm:col-span-3">
                              <label className="block font-medium mb-1">Description (BN)</label>
                              <input
                                value={editingCourseDraft.descriptionBn}
                                onChange={(e) =>
                                  setEditingCourseDraft((p) => ({
                                    ...p,
                                    descriptionBn: e.target.value,
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="block font-medium mb-1">Description (EN)</label>
                              <input
                                value={editingCourseDraft.descriptionEn}
                                onChange={(e) =>
                                  setEditingCourseDraft((p) => ({
                                    ...p,
                                    descriptionEn: e.target.value,
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                            </div>
                            <div className="sm:col-span-6">
                              <label className="block font-medium mb-1">
                                Syllabus Modules (1 module per line: Module Title :: Topic 1, Topic 2)
                              </label>
                              <textarea
                                rows={3}
                                value={editingCourseDraft.syllabusText}
                                onChange={(e) =>
                                  setEditingCourseDraft((p) => ({
                                    ...p,
                                    syllabusText: e.target.value,
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[11px]"
                              />
                            </div>
                            <div className="sm:col-span-6 flex items-end justify-end gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const parsedSyllabus = editingCourseDraft.syllabusText
                                      .split('\n')
                                      .map((line) => line.trim())
                                      .filter(Boolean)
                                      .map((line) => {
                                        const [modTitlePart, topicsPart = ''] = line.split('::');
                                        const modTitle = (modTitlePart || '').trim();
                                        const topics = topicsPart
                                          .split(',')
                                          .map((t) => t.trim())
                                          .filter(Boolean);
                                        return {
                                          title: { bn: modTitle, en: modTitle },
                                          topics,
                                        };
                                      });
                                    await apiRequest(`/api/courses/${c.id}`, {
                                      method: 'PUT',
                                      token,
                                      body: {
                                        titleBn: editingCourseDraft.titleBn,
                                        titleEn: editingCourseDraft.titleEn,
                                        durationBn: editingCourseDraft.durationBn,
                                        durationEn: editingCourseDraft.durationEn,
                                        regularFee: Number(editingCourseDraft.regularFee),
                                        offerFee: Number(editingCourseDraft.offerFee),
                                        availableSeats: Number(editingCourseDraft.availableSeats),
                                        descriptionBn: editingCourseDraft.descriptionBn,
                                        descriptionEn: editingCourseDraft.descriptionEn,
                                        syllabusModules: parsedSyllabus,
                                        status: editingCourseDraft.status,
                                      },
                                    });
                                    setEditingCourseId(null);
                                    flash('Course details & syllabus updated cleanly.');
                                    loadWorkspace();
                                    onRefreshPublicData();
                                  } catch (err) {
                                    fail(err);
                                  }
                                }}
                                className="px-3 py-1.5 bg-emerald-600 text-white rounded font-semibold cursor-pointer"
                              >
                                Save Changes
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCourseId(null)}
                                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Batches Management */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                  <h2 className="text-base font-bold text-[#0B2447] dark:text-white">
                    Batch Schedules & Room Conflict Control ({batchesList.length})
                  </h2>
                  {isAdmin && (
                    <form
                      onSubmit={async (e: FormEvent) => {
                        e.preventDefault();
                        try {
                          await apiRequest('/api/batches', {
                            method: 'POST',
                            token,
                            body: {
                              batchCode: newBatchCode,
                              courseId: newBatchCourseId,
                              instructorName: newBatchInstructor,
                              daysBn: newBatchDays,
                              timeSlot: newBatchTime,
                              room: newBatchRoom,
                              seatsLeft: Number(newBatchSeats),
                            },
                          });
                          setNewBatchCode('');
                          flash('New batch created & published.');
                          loadWorkspace();
                          onRefreshPublicData();
                        } catch (err) {
                          fail(err);
                        }
                      }}
                      className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs"
                    >
                      <input
                        required
                        placeholder="Batch Code (e.g. BC-2607)"
                        value={newBatchCode}
                        onChange={(e) => setNewBatchCode(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <select
                        value={newBatchCourseId}
                        onChange={(e) => setNewBatchCourseId(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        {courses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.code} - {c.title.en}
                          </option>
                        ))}
                      </select>
                      <input
                        required
                        placeholder="Days (e.g. শনি · সোম · বুধ)"
                        value={newBatchDays}
                        onChange={(e) => setNewBatchDays(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        required
                        placeholder="Time Slot (e.g. 3:00 PM - 4:30 PM)"
                        value={newBatchTime}
                        onChange={(e) => setNewBatchTime(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        required
                        placeholder="Room (e.g. Lab 01)"
                        value={newBatchRoom}
                        onChange={(e) => setNewBatchRoom(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        required
                        placeholder="Instructor"
                        value={newBatchInstructor}
                        onChange={(e) => setNewBatchInstructor(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        type="number"
                        min={1}
                        required
                        placeholder="Seats"
                        value={newBatchSeats}
                        onChange={(e) => setNewBatchSeats(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 font-medium text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
                      >
                        + Create Batch
                      </button>
                    </form>
                  )}

                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {batchesList.map((b) => {
                      const bId = Number(b.id);
                      const isEditingBatch = editingBatchId === bId;
                      return (
                        <div key={String(b.id)} className="py-2.5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <strong className="font-mono text-sky-700 dark:text-sky-400">
                                {String(b.batch_code)}
                              </strong>{' '}
                              · {String(b.course_title_en)} · {String(b.days_bn)} ({String(b.time_slot)}) ·{' '}
                              {String(b.room)} · {String(b.instructor_name || '')} · Seats: {String(b.seats_left)}
                            </div>
                            {isAdmin && (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isEditingBatch) {
                                      setEditingBatchId(null);
                                    } else {
                                      setEditingBatchId(bId);
                                      setEditingBatchDraft({
                                        batchCode: String(b.batch_code || ''),
                                        instructorName: String(b.instructor_name || ''),
                                        daysBn: String(b.days_bn || ''),
                                        timeSlot: String(b.time_slot || ''),
                                        room: String(b.room || ''),
                                        seatsLeft: String(b.seats_left ?? 15),
                                        status: String(b.status || 'upcoming'),
                                      });
                                    }
                                  }}
                                  className="px-2 py-1 border border-sky-300 text-[#0B2447] dark:text-sky-300 rounded cursor-pointer"
                                >
                                  {isEditingBatch ? 'Close' : 'Edit'}
                                </button>
                                <select
                                  value={String(b.status)}
                                  onChange={async (e) => {
                                    try {
                                      await apiRequest(`/api/batches/${b.id}`, {
                                        method: 'PUT',
                                        token,
                                        body: { status: e.target.value },
                                      });
                                      flash(`Batch ${b.batch_code} marked ${e.target.value}.`);
                                      loadWorkspace();
                                      onRefreshPublicData();
                                    } catch (err) {
                                      fail(err);
                                    }
                                  }}
                                  className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                                >
                                  <option value="upcoming">upcoming</option>
                                  <option value="running">running</option>
                                  <option value="completed">completed</option>
                                  <option value="cancelled">cancelled</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await apiRequest(`/api/batches/${b.id}`, {
                                        method: 'DELETE',
                                        token,
                                      });
                                      flash(`Batch ${b.batch_code} deleted.`);
                                      loadWorkspace();
                                      onRefreshPublicData();
                                    } catch (err) {
                                      fail(err);
                                    }
                                  }}
                                  className="px-2 py-1 border border-red-300 text-red-700 rounded cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            )}
                          </div>

                          {isAdmin && isEditingBatch && (
                            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-6 gap-2">
                              <input
                                value={editingBatchDraft.batchCode}
                                onChange={(e) =>
                                  setEditingBatchDraft((p) => ({ ...p, batchCode: e.target.value }))
                                }
                                placeholder="Batch Code"
                                className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                              <input
                                value={editingBatchDraft.instructorName}
                                onChange={(e) =>
                                  setEditingBatchDraft((p) => ({ ...p, instructorName: e.target.value }))
                                }
                                placeholder="Instructor"
                                className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                              <input
                                value={editingBatchDraft.daysBn}
                                onChange={(e) =>
                                  setEditingBatchDraft((p) => ({ ...p, daysBn: e.target.value }))
                                }
                                placeholder="Days"
                                className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                              <input
                                value={editingBatchDraft.timeSlot}
                                onChange={(e) =>
                                  setEditingBatchDraft((p) => ({ ...p, timeSlot: e.target.value }))
                                }
                                placeholder="Time Slot"
                                className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                              <input
                                value={editingBatchDraft.room}
                                onChange={(e) =>
                                  setEditingBatchDraft((p) => ({ ...p, room: e.target.value }))
                                }
                                placeholder="Room"
                                className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                              <div className="flex gap-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  value={editingBatchDraft.seatsLeft}
                                  onChange={(e) =>
                                    setEditingBatchDraft((p) => ({ ...p, seatsLeft: e.target.value }))
                                  }
                                  placeholder="Seats"
                                  className="w-16 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                                />
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await apiRequest(`/api/batches/${bId}`, {
                                        method: 'PUT',
                                        token,
                                        body: {
                                          batchCode: editingBatchDraft.batchCode,
                                          instructorName: editingBatchDraft.instructorName,
                                          daysBn: editingBatchDraft.daysBn,
                                          timeSlot: editingBatchDraft.timeSlot,
                                          room: editingBatchDraft.room,
                                          seatsLeft: Number(editingBatchDraft.seatsLeft),
                                          status: editingBatchDraft.status,
                                        },
                                      });
                                      setEditingBatchId(null);
                                      flash(`Batch ${editingBatchDraft.batchCode} updated cleanly.`);
                                      loadWorkspace();
                                      onRefreshPublicData();
                                    } catch (err) {
                                      fail(err);
                                    }
                                  }}
                                  className="flex-1 px-2.5 py-1.5 bg-emerald-600 text-white rounded font-semibold cursor-pointer"
                                >
                                  Save
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {isAdmin && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                    <h2 className="text-base font-bold text-[#0B2447] dark:text-white">
                      Enroll Approved Trainee into Batch (Atomic Seat Tracking)
                    </h2>
                    <form
                      onSubmit={async (e: FormEvent) => {
                        e.preventDefault();
                        try {
                          const res = await apiRequest<{
                            batchCode: string;
                            seatsLeft: number;
                            qrToken: string;
                          }>('/api/enrollments', {
                            method: 'POST',
                            token,
                            body: {
                              studentUserId: Number(enrStudentId),
                              courseId: enrCourseId,
                              batchCode: enrBatchCode,
                              discountAmount: Number(enrDiscount || 0),
                            },
                          });
                          flash(
                            `Enrolled trainee in ${res.batchCode} (${res.seatsLeft} seats remaining) & issued ID Card (${res.qrToken}).`,
                          );
                          setEnrDiscount('0');
                          loadWorkspace();
                          onRefreshPublicData();
                        } catch (err) {
                          fail(err);
                        }
                      }}
                      className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs items-end"
                    >
                      <div>
                        <label className="block font-medium mb-1">Approved Trainee</label>
                        <select
                          required
                          value={enrStudentId}
                          onChange={(e) => setEnrStudentId(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <option value="">Select Trainee...</option>
                          {usersList
                            .filter((u) => u.role === 'trainee' && u.approval_status === 'approved')
                            .map((u) => (
                              <option key={String(u.id)} value={String(u.id)}>
                                {String(u.full_name)} ({String(u.student_id_code || u.mobile)})
                              </option>
                            ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium mb-1">Course</label>
                        <select
                          required
                          value={enrCourseId}
                          onChange={(e) => setEnrCourseId(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          {courses.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.code} - {c.title.en}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium mb-1">Batch (Seats Left)</label>
                        <select
                          required
                          value={enrBatchCode}
                          onChange={(e) => setEnrBatchCode(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          {batchesList.map((b) => (
                            <option key={String(b.id)} value={String(b.batch_code)}>
                              {String(b.batch_code)} ({String(b.seats_left)} seats left)
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium mb-1">Discount (৳)</label>
                        <input
                          type="number"
                          min={0}
                          value={enrDiscount}
                          onChange={(e) => setEnrDiscount(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={!enrStudentId || !enrBatchCode}
                        className="px-4 py-2 font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg cursor-pointer"
                      >
                        + Enroll & Allocate Seat
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}

            {/* 4. USERS, ADMIN ACCOUNT SECURITY, APPROVALS & PASSWORD RESETS */}
            {tab === 'users' && isAdmin && (
              <div className="space-y-6">
                <AdminAccountSecurityPanel
                  lang={lang}
                  token={token}
                  user={user}
                  onUserUpdated={(updated) => {
                    onUserUpdated?.(updated);
                    void loadWorkspace();
                  }}
                  onNotify={flash}
                  onError={fail}
                />
                <form
                  onSubmit={async (e: FormEvent) => {
                    e.preventDefault();
                    try {
                      const res = await apiRequest<{ studentIdCode: string }>('/api/users', {
                        method: 'POST',
                        token,
                        body: {
                          fullName: newUserFullName,
                          mobile: newUserMobile,
                          password: newUserPassword,
                          role: newUserRole,
                          approvalStatus: 'approved',
                        },
                      });
                      setNewUserFullName('');
                      setNewUserMobile('');
                      setNewUserPassword('');
                      flash(`User account created (${res.studentIdCode}).`);
                      loadWorkspace();
                    } catch (err) {
                      fail(err);
                    }
                  }}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
                >
                  <h2 className="text-base font-bold text-[#0B2447] dark:text-white">
                    Create Teacher / Trainee / Staff Account
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
                    <input
                      required
                      placeholder="Full Name"
                      value={newUserFullName}
                      onChange={(e) => setNewUserFullName(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <input
                      required
                      placeholder="Mobile (01XXXXXXXXX)"
                      value={newUserMobile}
                      onChange={(e) => setNewUserMobile(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      placeholder="Initial Password (min 6)"
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <select
                      value={newUserRole}
                      onChange={(e) => setNewUserRole(e.target.value as typeof newUserRole)}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="teacher">Teacher</option>
                      <option value="trainee">Trainee</option>
                      <option value="staff">Staff</option>
                    </select>
                    <button
                      type="submit"
                      className="px-4 py-2 font-medium text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
                    >
                      + Create Account
                    </button>
                  </div>
                </form>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                  <h2 className="text-lg font-bold text-[#0B2447] dark:text-white">
                    User Accounts & Approvals ({usersList.length})
                  </h2>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                    {usersList.map((u) => {
                      const uId = Number(u.id);
                      const isEditingUser = editingUserId === uId;
                      return (
                        <div key={String(u.id)} className="py-3 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-11 rounded border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 flex items-center justify-center">
                                {u.primary_photo_id ? (
                                  <AuthorizedImage
                                    src={`/api/photos/${String(u.primary_photo_id)}/image`}
                                    token={token}
                                    alt={String(u.full_name)}
                                    className="w-full h-full object-cover"
                                    fallback={<User className="w-4 h-4 text-slate-400" />}
                                  />
                                ) : (
                                  <User className="w-4 h-4 text-slate-400" />
                                )}
                              </div>
                              <div>
                                <div className="font-bold">
                                  {String(u.full_name)}{' '}
                                  <span className="font-mono text-xs text-slate-500">({String(u.mobile)})</span>
                                </div>
                                <div className="text-xs text-slate-500">
                                  Role: <strong>{String(u.role)}</strong> · ID: {String(u.student_id_code)} · Status:{' '}
                                  <strong>{String(u.approval_status)}</strong>
                                </div>
                              </div>
                            </div>
                            {String(u.role) !== 'super_admin' && (
                              <div className="flex flex-wrap gap-2 text-xs">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isEditingUser) {
                                      setEditingUserId(null);
                                    } else {
                                      setEditingUserId(uId);
                                      const rawRole = String(u.role);
                                      const safeRole =
                                        rawRole === 'teacher' || rawRole === 'staff' ? rawRole : 'trainee';
                                      const rawStatus = String(u.approval_status);
                                      const safeStatus =
                                        rawStatus === 'pending' || rawStatus === 'suspended' || rawStatus === 'rejected'
                                          ? rawStatus
                                          : 'approved';
                                      setEditingUserDraft({
                                        fullName: String(u.full_name || ''),
                                        mobile: String(u.mobile || ''),
                                        role: safeRole,
                                        approvalStatus: safeStatus,
                                      });
                                    }
                                  }}
                                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-medium cursor-pointer"
                                >
                                  {isEditingUser ? 'Close' : isBn ? 'অ্যাকাউন্ট এডিট' : 'Edit Account'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCorrectionTarget({
                                      userId: uId,
                                      initialSection: 'info',
                                    })
                                  }
                                  className="px-2.5 py-1 rounded border border-sky-300 bg-sky-50 dark:bg-sky-950/40 text-[#0B2447] dark:text-sky-300 font-semibold hover:bg-sky-100 cursor-pointer"
                                >
                                  {isBn ? 'তথ্য ও ছবি সংশোধন' : 'Correct Info / Photo'}
                                </button>
                                {(['approved', 'suspended', 'rejected'] as const).map((st) => (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await apiRequest(`/api/users/${u.id}/status`, {
                                          method: 'PUT',
                                          token,
                                          body: { approvalStatus: st },
                                        });
                                        flash(`User ${u.full_name} set to ${st}.`);
                                        loadWorkspace();
                                      } catch (err) {
                                        fail(err);
                                      }
                                    }}
                                    className={`px-2.5 py-1 rounded border cursor-pointer ${
                                      st === 'approved'
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : st === 'suspended'
                                          ? 'border-amber-300 text-amber-800'
                                          : 'border-red-300 text-red-700'
                                    }`}
                                  >
                                    {st}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await apiRequest(`/api/users/${u.id}`, {
                                        method: 'DELETE',
                                        token,
                                      });
                                      flash(`User ${u.full_name} deleted.`);
                                      loadWorkspace();
                                    } catch (err) {
                                      fail(err);
                                    }
                                  }}
                                  className="px-2.5 py-1 rounded border border-red-400 text-red-700 cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            )}
                          </div>

                          {String(u.role) !== 'super_admin' && isEditingUser && (
                            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
                              <input
                                value={editingUserDraft.fullName}
                                onChange={(e) =>
                                  setEditingUserDraft((p) => ({ ...p, fullName: e.target.value }))
                                }
                                placeholder="Full Name"
                                className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                              <input
                                value={editingUserDraft.mobile}
                                onChange={(e) =>
                                  setEditingUserDraft((p) => ({ ...p, mobile: e.target.value }))
                                }
                                placeholder="Mobile Number"
                                className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                              />
                              <select
                                value={editingUserDraft.role}
                                onChange={(e) =>
                                  setEditingUserDraft((p) => ({
                                    ...p,
                                    role: e.target.value as 'teacher' | 'trainee' | 'staff',
                                  }))
                                }
                                className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              >
                                <option value="teacher">Teacher</option>
                                <option value="trainee">Trainee</option>
                                <option value="staff">Staff</option>
                              </select>
                              <select
                                value={editingUserDraft.approvalStatus}
                                onChange={(e) =>
                                  setEditingUserDraft((p) => ({
                                    ...p,
                                    approvalStatus: e.target.value as 'approved' | 'pending' | 'suspended' | 'rejected',
                                  }))
                                }
                                className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              >
                                <option value="approved">approved</option>
                                <option value="pending">pending</option>
                                <option value="suspended">suspended</option>
                                <option value="rejected">rejected</option>
                              </select>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await apiRequest(`/api/users/${uId}/profile`, {
                                      method: 'PUT',
                                      token,
                                      body: editingUserDraft,
                                    });
                                    setEditingUserId(null);
                                    flash(`User profile updated (${editingUserDraft.fullName}).`);
                                    loadWorkspace();
                                  } catch (err) {
                                    fail(err);
                                  }
                                }}
                                className="px-3 py-1.5 bg-emerald-600 text-white rounded font-semibold cursor-pointer"
                              >
                                Save Account
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Password Reset Requests (No SMS OTP — Admin-Issued 30-Min Recovery Code) */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                  <h2 className="text-base font-bold text-[#0B2447] dark:text-white">
                    Password Reset Requests ({resetRequests.length})
                  </h2>
                  {resetRequests.length === 0 ? (
                    <p className="text-xs text-slate-500">No password reset requests pending.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                      {resetRequests.map((rq) => {
                        const rqId = String(rq.id);
                        const generatedCode = issuedRecoveryCodes[rqId];
                        return (
                          <div key={rqId} className="py-3 flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="font-bold">
                                {String(rq.full_name)}{' '}
                                <span className="font-mono text-xs text-slate-500">({String(rq.mobile)})</span>
                              </div>
                              <div className="text-xs text-slate-500">
                                Status: <strong>{String(rq.status)}</strong>
                                {rq.reason ? ` · Note: ${String(rq.reason)}` : ''}
                              </div>
                              {generatedCode && (
                                <div className="mt-1 px-2.5 py-1 rounded bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 font-mono text-xs text-[#0B2447] dark:text-sky-300 inline-block">
                                  One-Time Recovery Code (30m): <strong>{generatedCode}</strong>
                                </div>
                              )}
                            </div>
                            {String(rq.status) !== 'completed' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const res = await apiRequest<{ ok: boolean; recoveryCode: string }>(
                                      `/api/admin/password-resets/${rqId}/issue`,
                                      { method: 'POST', token },
                                    );
                                    setIssuedRecoveryCodes((prev) => ({
                                      ...prev,
                                      [rqId]: res.recoveryCode,
                                    }));
                                    flash(`Recovery code issued for ${rq.full_name}. Share it directly with the user.`);
                                    loadWorkspace();
                                  } catch (err) {
                                    fail(err);
                                  }
                                }}
                                className="px-3 py-1.5 text-xs font-medium bg-[#0B2447] hover:bg-sky-700 text-white rounded-md cursor-pointer"
                              >
                                Generate Recovery Code
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 5. ATTENDANCE & QR */}
            {tab === 'attendance' && (
              <div className="space-y-6">
                {(isAdmin || isTeacher) && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-lg font-bold text-[#0B2447] dark:text-white">
                        Mark Attendance & Generate Expiring Batch QR
                      </h2>
                      <div className="flex items-center gap-2">
                        <select
                          value={qrBatchCode}
                          onChange={(e) => setQrBatchCode(e.target.value)}
                          className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          {batchesList.length > 0 ? (
                            batchesList.map((b) => (
                              <option key={String(b.id)} value={String(b.batch_code)}>
                                {String(b.batch_code)} ({String(b.room)})
                              </option>
                            ))
                          ) : (
                            <option value="BC-2605">BC-2605</option>
                          )}
                        </select>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await apiRequest<{ token: string }>('/api/attendance/qr-generate', {
                                method: 'POST',
                                token,
                                body: { batchCode: qrBatchCode },
                              });
                              setQrGenerated(res.token);
                              flash(`Expiring QR Code Generated for ${qrBatchCode}: ${res.token}`);
                            } catch (err) {
                              fail(err);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-sky-600 text-white rounded-lg cursor-pointer"
                        >
                          <QrCode className="w-4 h-4" />
                          <span>Generate {qrBatchCode} QR (15m)</span>
                        </button>
                      </div>
                    </div>

                    {qrGenerated && (
                      <div className="p-3 rounded-lg bg-sky-50 dark:bg-slate-800 font-mono text-xs">
                        Active Batch QR Check-In Code: <strong>{qrGenerated}</strong>
                      </div>
                    )}

                    <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                      {enrollments.map((enr) => (
                        <div key={String(enr.id)} className="py-3 flex flex-wrap items-center justify-between gap-3">
                          <span>
                            <strong>{String(enr.student_name)}</strong> ({String(enr.batch_code)})
                          </span>
                          <div className="flex gap-1.5 text-xs">
                            {(['Present', 'Absent', 'Late', 'Leave'] as const).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={async () => {
                                  try {
                                    await apiRequest('/api/attendance', {
                                      method: 'POST',
                                      token,
                                      body: {
                                        batchCode: enr.batch_code,
                                        studentUserId: enr.student_user_id,
                                        studentName: enr.student_name,
                                        status: st,
                                      },
                                    });
                                    flash(`Marked ${enr.student_name} as ${st}.`);
                                    loadWorkspace();
                                  } catch (err) {
                                    fail(err);
                                  }
                                }}
                                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {isTrainee && (
                  <form
                    onSubmit={async (e: FormEvent) => {
                      e.preventDefault();
                      try {
                        const res = await apiRequest<{ batchCode: string }>('/api/attendance/qr-checkin', {
                          method: 'POST',
                          token,
                          body: { token: qrInput },
                        });
                        setQrInput('');
                        flash(`Checked in for batch ${res.batchCode}.`);
                        loadWorkspace();
                      } catch (err) {
                        fail(err);
                      }
                    }}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row gap-3"
                  >
                    <input
                      type="text"
                      required
                      value={qrInput}
                      onChange={(e) => setQrInput(e.target.value)}
                      placeholder="Enter Batch QR Token (e.g. QR-BC-2605-...)"
                      className="flex-1 min-w-0 px-3.5 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button
                      type="submit"
                      className="shrink-0 px-4 py-2 text-sm font-medium text-white bg-[#0B2447] rounded-lg cursor-pointer"
                    >
                      QR Check-In
                    </button>
                  </form>
                )}

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-[#0B2447] dark:text-white">
                      Attendance Log ({attendance.length})
                    </h3>
                    {attendance.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          void downloadAttendanceReportPdf({
                            scopeLabel: isTrainee ? user.fullName : 'Campus Attendance Log',
                            rows: attendance.map((a) => ({
                              studentName: String(a.student_name || ''),
                              batchCode: String(a.batch_code || ''),
                              attDate: String(a.att_date || ''),
                              status: String(a.status || ''),
                              markedBy: String(a.marked_by_name || a.method || 'Faculty'),
                            })),
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Attendance Report PDF</span>
                      </button>
                    )}
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {attendance.map((a) => {
                      const attId = Number(a.id);
                      const isEditingAtt = editingAttendanceId === attId;
                      return (
                        <div key={String(a.id)} className="py-2.5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span>
                              <strong>{String(a.student_name)}</strong> · {String(a.batch_code)} · {String(a.att_date)}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-sky-700 dark:text-sky-400">
                                {String(a.status)}
                              </span>
                              {(isAdmin || isTeacher) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isEditingAtt) {
                                      setEditingAttendanceId(null);
                                    } else {
                                      setEditingAttendanceId(attId);
                                      const st = String(a.status);
                                      const validSt =
                                        st === 'Absent' || st === 'Late' || st === 'Leave' ? st : 'Present';
                                      setEditingAttendanceDraft({
                                        status: validSt,
                                        attDate: String(a.att_date || ''),
                                        correctionNote: '',
                                      });
                                    }
                                  }}
                                  className="px-2 py-0.5 border border-sky-300 text-[#0B2447] dark:text-sky-300 rounded cursor-pointer"
                                >
                                  {isEditingAtt ? 'Close' : 'Correct'}
                                </button>
                              )}
                            </div>
                          </div>

                          {(isAdmin || isTeacher) && isEditingAtt && (
                            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2">
                              <select
                                value={editingAttendanceDraft.status}
                                onChange={(e) =>
                                  setEditingAttendanceDraft((p) => ({
                                    ...p,
                                    status: e.target.value as 'Present' | 'Absent' | 'Late' | 'Leave',
                                  }))
                                }
                                className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              >
                                <option value="Present">Present</option>
                                <option value="Absent">Absent</option>
                                <option value="Late">Late</option>
                                <option value="Leave">Leave</option>
                              </select>
                              <input
                                type="date"
                                value={editingAttendanceDraft.attDate}
                                onChange={(e) =>
                                  setEditingAttendanceDraft((p) => ({ ...p, attDate: e.target.value }))
                                }
                                className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                              <input
                                value={editingAttendanceDraft.correctionNote}
                                onChange={(e) =>
                                  setEditingAttendanceDraft((p) => ({
                                    ...p,
                                    correctionNote: e.target.value,
                                  }))
                                }
                                placeholder="Reason for correction (min 3 chars) *"
                                className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await apiRequest(`/api/attendance/${attId}`, {
                                      method: 'PUT',
                                      token,
                                      body: editingAttendanceDraft,
                                    });
                                    setEditingAttendanceId(null);
                                    flash('Attendance record corrected & audited.');
                                    loadWorkspace();
                                  } catch (err) {
                                    fail(err);
                                  }
                                }}
                                className="px-3 py-1.5 bg-emerald-600 text-white rounded font-semibold cursor-pointer"
                              >
                                Save Correction
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* 6. FINANCE */}
            {tab === 'finance' && (isAdmin || isTrainee) && (
              <div className="space-y-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                  <h2 className="text-lg font-bold text-[#0B2447] dark:text-white">
                    Fee Ledger & Manual Payment Entry (bKash / Nagad / Cash)
                  </h2>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                    {enrollments.map((enr) => (
                      <div key={String(enr.id)} className="py-2.5 flex flex-wrap justify-between gap-2">
                        <span>
                          <strong>{String(enr.student_name)}</strong> ({String(enr.course_title)})
                        </span>
                        <span className="font-mono tabular-nums">
                          Total: ৳{String(enr.total_fee)} · Paid: ৳{String(enr.paid_amount)} · Due:{' '}
                          <strong className="text-red-600">৳{String(enr.due_amount)}</strong>
                        </span>
                      </div>
                    ))}
                  </div>

                  {enrollments.length > 0 && (
                    <form
                      onSubmit={async (e: FormEvent) => {
                        e.preventDefault();
                        try {
                          const res = await apiRequest<{ receiptNo: string }>('/api/finance/payments', {
                            method: 'POST',
                            token,
                            body: {
                              enrollmentId: Number(payEnrollId || enrollments[0].id),
                              amount: Number(payAmount),
                              method: payMethod,
                              txRef: payTxRef,
                            },
                          });
                          setPayAmount('');
                          setPayTxRef('');
                          flash(`Payment recorded (${res.receiptNo}).`);
                          loadWorkspace();
                        } catch (err) {
                          fail(err);
                        }
                      }}
                      className="grid grid-cols-1 sm:grid-cols-5 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800"
                    >
                      <select
                        value={payEnrollId}
                        onChange={(e) => setPayEnrollId(e.target.value)}
                        className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        {enrollments.map((enr) => (
                          <option key={String(enr.id)} value={String(enr.id)}>
                            {String(enr.student_name)} (Due ৳{String(enr.due_amount)})
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        required
                        placeholder="Amount ৳"
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <select
                        value={payMethod}
                        onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
                        className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <option value="Cash">Cash</option>
                        <option value="bKash">bKash</option>
                        <option value="Nagad">Nagad</option>
                        <option value="Rocket">Rocket</option>
                      </select>
                      <input
                        type="text"
                        placeholder="TrxID / Reference"
                        value={payTxRef}
                        onChange={(e) => setPayTxRef(e.target.value)}
                        className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-medium text-white bg-[#0B2447] rounded-lg cursor-pointer"
                      >
                        {isAdmin ? 'Collect Fee' : 'Submit Payment Proof'}
                      </button>
                    </form>
                  )}
                </div>

                {(() => {
                  const inDateRange = (rawDate: unknown) => {
                    const d = String(rawDate || '').slice(0, 10);
                    if (finFromDate && d < finFromDate) return false;
                    if (finToDate && d > finToDate) return false;
                    return true;
                  };
                  const filteredPayments = payments.filter((p) => inDateRange(p.created_at));
                  const filteredExpenses = expenses.filter((ex) => inDateRange(ex.expense_date));
                  const filteredIncomeTotal = filteredPayments
                    .filter((p) => String(p.status) === 'verified')
                    .reduce((acc, p) => acc + Number(p.amount || 0), 0);
                  const filteredExpenseTotal = filteredExpenses.reduce(
                    (acc, ex) => acc + Number(ex.amount || 0),
                    0,
                  );
                  const filteredNet = filteredIncomeTotal - filteredExpenseTotal;

                  const exportCsvStatement = () => {
                    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
                    const lines = [
                      ['Type', 'Date', 'Reference', 'Party/Title', 'Method', 'Status', 'Amount (BDT)'].join(','),
                      ...filteredPayments.map((p) =>
                        [
                          'Income',
                          String(p.created_at || '').slice(0, 10),
                          p.receipt_no,
                          p.student_name,
                          p.method,
                          p.status,
                          p.amount,
                        ]
                          .map(esc)
                          .join(','),
                      ),
                      ...filteredExpenses.map((ex) =>
                        [
                          'Expense',
                          ex.expense_date,
                          `EXP-${ex.id}`,
                          ex.title,
                          ex.category || 'Operations',
                          'recorded',
                          -Number(ex.amount || 0),
                        ]
                          .map(esc)
                          .join(','),
                      ),
                      ['SUMMARY', `${finFromDate || 'ALL'}..${finToDate || 'ALL'}`, 'NET_PROFIT', `Income ${filteredIncomeTotal} - Expense ${filteredExpenseTotal}`, '', '', filteredNet]
                        .map(esc)
                        .join(','),
                    ];
                    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `onnorokom-pnl-${finFromDate || 'start'}-to-${finToDate || 'today'}.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                    flash('Income/Expense P&L statement exported as CSV.');
                  };

                  return (
                    <>
                      {isAdmin && (
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <h3 className="font-bold text-sm text-[#0B2447] dark:text-white">
                                Income, Expense & P&amp;L Statement Filter
                              </h3>
                              <p className="text-xs text-slate-500 font-mono mt-0.5">
                                Verified Income: ৳{filteredIncomeTotal} · Expenses: ৳{filteredExpenseTotal} · Net Profit:{' '}
                                <strong className={filteredNet >= 0 ? 'text-emerald-700' : 'text-red-600'}>
                                  ৳{filteredNet}
                                </strong>
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <input
                                type="date"
                                value={finFromDate}
                                onChange={(e) => setFinFromDate(e.target.value)}
                                aria-label="Finance from date"
                                className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                              />
                              <span className="text-slate-400">to</span>
                              <input
                                type="date"
                                value={finToDate}
                                onChange={(e) => setFinToDate(e.target.value)}
                                aria-label="Finance to date"
                                className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                              />
                              {(finFromDate || finToDate) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFinFromDate('');
                                    setFinToDate('');
                                  }}
                                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                                >
                                  Reset
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={exportCsvStatement}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Export P&amp;L CSV</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className={`grid grid-cols-1 ${isAdmin ? 'md:grid-cols-2' : ''} gap-6`}>
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                          <h3 className="font-bold text-sm">
                            Payments &amp; Money Receipts ({filteredPayments.length})
                          </h3>
                          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                            {filteredPayments.length === 0 ? (
                              <p className="text-slate-500 py-3">No payment records in selected period.</p>
                            ) : (
                              filteredPayments.map((p) => {
                                const linkedEnr = enrollments.find(
                                  (e) => Number(e.id) === Number(p.enrollment_id),
                                );
                                return (
                                  <div
                                    key={String(p.id)}
                                    className="py-2 flex flex-wrap items-center justify-between gap-2"
                                  >
                                    <span>
                                      <strong className="font-mono">{String(p.receipt_no)}</strong> ·{' '}
                                      {String(p.student_name)} · ৳{String(p.amount)} ({String(p.method)}) ·{' '}
                                      <em>{String(p.status)}</em>
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void downloadPaymentReceiptPdf({
                                            receiptNo: String(p.receipt_no),
                                            studentName: String(p.student_name),
                                            studentIdCode: linkedEnr
                                              ? String(linkedEnr.student_id_code)
                                              : user.studentIdCode || undefined,
                                            courseTitle: linkedEnr
                                              ? String(linkedEnr.course_title)
                                              : undefined,
                                            batchCode: linkedEnr
                                              ? String(linkedEnr.batch_code)
                                              : undefined,
                                            amount: Number(p.amount || 0),
                                            method: String(p.method),
                                            txRef: String(p.tx_ref || ''),
                                            status: String(p.status),
                                            paidAt: String(p.created_at || new Date().toISOString().slice(0, 10)).slice(0, 10),
                                            totalFee: linkedEnr ? Number(linkedEnr.total_fee) : undefined,
                                            discountAmount: linkedEnr
                                              ? Number(linkedEnr.discount_amount)
                                              : undefined,
                                            totalPaid: linkedEnr ? Number(linkedEnr.paid_amount) : undefined,
                                            remainingDue: linkedEnr ? Number(linkedEnr.due_amount) : undefined,
                                            note: String(p.note || ''),
                                          }).catch(fail)
                                        }
                                        className="inline-flex items-center gap-1 px-2 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                                      >
                                        <Download className="w-3 h-3" />
                                        <span>Receipt PDF</span>
                                      </button>
                                      {isAdmin &&
                                        String(p.status) !== 'verified' &&
                                        String(p.status) !== 'refunded' && (
                                          <>
                                            <button
                                              type="button"
                                              onClick={async () => {
                                                try {
                                                  await apiRequest(`/api/finance/payments/${p.id}`, {
                                                    method: 'PUT',
                                                    token,
                                                    body: { status: 'verified' },
                                                  });
                                                  flash(`Verified receipt ${p.receipt_no}`);
                                                  loadWorkspace();
                                                } catch (err) {
                                                  fail(err);
                                                }
                                              }}
                                              className="px-2 py-1 bg-emerald-600 text-white rounded cursor-pointer"
                                            >
                                              Verify
                                            </button>
                                            <button
                                              type="button"
                                              onClick={async () => {
                                                try {
                                                  await apiRequest(`/api/finance/payments/${p.id}`, {
                                                    method: 'PUT',
                                                    token,
                                                    body: { status: 'rejected' },
                                                  });
                                                  flash(`Rejected receipt ${p.receipt_no}`);
                                                  loadWorkspace();
                                                } catch (err) {
                                                  fail(err);
                                                }
                                              }}
                                              className="px-2 py-1 border border-red-300 text-red-700 rounded cursor-pointer"
                                            >
                                              Reject
                                            </button>
                                          </>
                                        )}
                                      {isAdmin && String(p.status) === 'verified' && (
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            try {
                                              await apiRequest(`/api/finance/payments/${p.id}`, {
                                                method: 'PUT',
                                                token,
                                                body: { status: 'refunded' },
                                              });
                                              flash(`Refunded receipt ${p.receipt_no} and adjusted ledger.`);
                                              loadWorkspace();
                                            } catch (err) {
                                              fail(err);
                                            }
                                          }}
                                          className="px-2 py-1 border border-amber-300 text-amber-800 rounded cursor-pointer"
                                        >
                                          Refund
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>

                        {isAdmin && (
                          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                            <h3 className="font-bold text-sm">Expenses ({filteredExpenses.length})</h3>
                            <form
                              onSubmit={async (e: FormEvent) => {
                                e.preventDefault();
                                try {
                                  await apiRequest('/api/finance/expenses', {
                                    method: 'POST',
                                    token,
                                    body: { title: expTitle, amount: Number(expAmount) },
                                  });
                                  setExpTitle('');
                                  setExpAmount('');
                                  flash('Expense recorded.');
                                  loadWorkspace();
                                } catch (err) {
                                  fail(err);
                                }
                              }}
                              className="flex flex-col sm:flex-row gap-2"
                            >
                              <input
                                required
                                placeholder="Expense title"
                                value={expTitle}
                                onChange={(e) => setExpTitle(e.target.value)}
                                className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                              />
                              <input
                                type="number"
                                required
                                placeholder="৳"
                                value={expAmount}
                                onChange={(e) => setExpAmount(e.target.value)}
                                className="w-full sm:w-24 px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                              />
                              <button
                                type="submit"
                                className="shrink-0 px-3 py-1.5 text-xs bg-[#0B2447] text-white rounded cursor-pointer"
                              >
                                Add
                              </button>
                            </form>
                            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                              {filteredExpenses.map((ex) => (
                                <div key={String(ex.id)} className="py-2 flex flex-wrap justify-between gap-2">
                                  <span>
                                    {String(ex.title)} ({String(ex.expense_date)})
                                  </span>
                                  <span className="font-mono font-semibold">৳{String(ex.amount)}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            )}

            {/* 7. EXAMS, QUESTION BANK, RESULTS & CERTIFICATES */}
            {tab === 'exams_certs' && (
              <div className="space-y-6">
                {(isAdmin || isTeacher) && (
                  <>
                    <ExamBuilderAndBank
                      token={token}
                      courses={courses}
                      enrollments={enrollments}
                      questionBank={questionBank}
                      exams={exams}
                      includeArchivedBank={includeArchivedBank}
                      onToggleArchivedBank={(show) => {
                        setIncludeArchivedBank(show);
                        void loadWorkspace(show);
                      }}
                      onRefresh={() => void loadWorkspace()}
                      onFlash={flash}
                      onError={fail}
                    />

                    {/* Manual Practical / Written / Viva Marks Entry */}
                    <form
                      onSubmit={async (e: FormEvent) => {
                        e.preventDefault();
                        try {
                          const selectedEnr = enrollments.find(
                            (item) => String(item.id) === String(gradeEnrollmentId),
                          );
                          if (!selectedEnr) {
                            fail(new Error('Please select an enrolled student.'));
                            return;
                          }
                          const res = await apiRequest<{
                            marksObtained: number;
                            grade: string;
                            passed: boolean;
                            approvedByAdmin: boolean;
                          }>(`/api/exams/${gradeExamId}/submit`, {
                            method: 'POST',
                            token,
                            body: {
                              manualMarks: Number(gradeMarks),
                              targetStudentId: Number(selectedEnr.student_user_id),
                              targetStudentName: String(selectedEnr.student_name),
                            },
                          });
                          setGradeMarks('');
                          flash(
                            `Saved ${res.marksObtained} marks (Grade ${res.grade}, ${
                              res.passed ? 'Pass' : 'Fail'
                            })${res.approvedByAdmin ? ' — Published!' : ' — Pending Admin Approval'}`,
                          );
                          loadWorkspace();
                          onRefreshPublicData();
                        } catch (err) {
                          fail(err);
                        }
                      }}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-base font-bold text-[#0B2447] dark:text-white">
                          Enter Practical / Written / Viva Marks
                        </h3>
                        <span className="text-slate-500">
                          Super Admin entries auto-approve; Teacher entries queue for Admin approval.
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                        <div>
                          <label className="block font-medium mb-1">Exam</label>
                          <select
                            required
                            value={gradeExamId}
                            onChange={(e) => setGradeExamId(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            {exams.map((ex) => (
                              <option key={String(ex.id)} value={String(ex.id)}>
                                {String(ex.title)} ({String(ex.exam_type)} · /{String(ex.total_marks)})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block font-medium mb-1">Enrolled Trainee</label>
                          <select
                            required
                            value={gradeEnrollmentId}
                            onChange={(e) => setGradeEnrollmentId(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            {enrollments.length === 0 ? (
                              <option value="">No enrolled students yet</option>
                            ) : (
                              enrollments.map((enr) => (
                                <option key={String(enr.id)} value={String(enr.id)}>
                                  {String(enr.student_name)} ({String(enr.student_id_code)} · {String(enr.batch_code)})
                                </option>
                              ))
                            )}
                          </select>
                        </div>
                        <div>
                          <label className="block font-medium mb-1">Marks Obtained</label>
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            required
                            placeholder="e.g. 44"
                            value={gradeMarks}
                            onChange={(e) => setGradeMarks(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={exams.length === 0 || enrollments.length === 0}
                          className="w-full px-4 py-2 font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg cursor-pointer"
                        >
                          Save Student Marks
                        </button>
                      </div>
                    </form>
                  </>
                )}

                {/* Exams List & Timed Exam Launcher */}
                {exams.map((ex) => {
                  const questions = (ex.questions as ExamQuestionItem[]) || [];
                  const exIdNum = Number(ex.id);
                  const myExistingResult = isTrainee
                    ? examResults.find((r) => Number(r.exam_id) === exIdNum)
                    : null;
                  const activeAttempt = isTrainee ? activeAttemptMap[exIdNum] : undefined;
                  const isEnabled = Number(ex.is_enabled ?? 1) === 1;
                  const scheduleState = String(ex.scheduleState || 'open');
                  const targetIds = Array.isArray(ex.target_trainee_ids)
                    ? (ex.target_trainee_ids as number[])
                    : [];
                  const allowReview = Number(ex.allow_answer_review ?? 1) === 1;
                  const reviewReleased = myExistingResult
                    ? Number(myExistingResult.review_released ?? 1) === 1
                    : false;

                  return (
                    <div
                      key={String(ex.id)}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg font-bold text-[#0B2447] dark:text-white">
                              {String(ex.title)}
                            </h2>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                                isEnabled
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border border-slate-300'
                              }`}
                            >
                              {isEnabled ? 'Enabled' : 'Disabled'}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                                scheduleState === 'open'
                                  ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                  : scheduleState === 'upcoming'
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : 'bg-red-50 text-red-700 border border-red-200'
                              }`}
                            >
                              {scheduleState === 'open'
                                ? 'Open Now'
                                : scheduleState === 'upcoming'
                                  ? 'Upcoming'
                                  : 'Window Closed'}
                            </span>
                            {targetIds.length > 0 && (
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {targetIds.length} Targeted Trainees
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 font-mono">
                            {String(ex.exam_type)} · Batch {String(ex.batch_code)} · Date {String(ex.exam_date)} · Total: {String(ex.total_marks)} · Pass: {String(ex.pass_marks)} · {String(ex.duration_minutes)} min · {questions.length} Qs
                            {ex.start_at ? ` · Opens ${String(ex.start_at).replace('T', ' ')}` : ''}
                            {ex.end_at ? ` · Closes ${String(ex.end_at).replace('T', ' ')}` : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {myExistingResult && (
                            <>
                              <span className="px-2.5 py-1 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-semibold">
                                {!reviewReleased
                                  ? 'Submitted (Result Pending Release)'
                                  : `Score: ${String(myExistingResult.marks_obtained)}/${String(ex.total_marks)} (${String(myExistingResult.grade)})`}
                                {reviewReleased
                                  ? myExistingResult.approved_by_admin
                                    ? ' · Approved'
                                    : ' · Pending Approval'
                                  : ''}
                              </span>
                              {allowReview && reviewReleased && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const res = await apiRequest<{ review: ExamResultReviewPayload }>(
                                        `/api/exam-results/${myExistingResult.id}/review`,
                                        { token },
                                      );
                                      setActiveReviewModal(res.review);
                                    } catch (err) {
                                      fail(err);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B2447] hover:bg-sky-700 text-white font-semibold cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Review Answers</span>
                                </button>
                              )}
                            </>
                          )}

                          {isTrainee && !myExistingResult && questions.length > 0 && (
                            <>
                              {scheduleState === 'open' && isEnabled ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const started = await apiRequest<{
                                        autoSubmitted?: boolean;
                                        attempt?: ExamAttemptState;
                                        result?: {
                                          resultId?: number;
                                          marksObtained: number;
                                          grade: string;
                                          passed: boolean;
                                        };
                                      }>(`/api/exams/${exIdNum}/start`, {
                                        method: 'POST',
                                        token,
                                      });
                                      if (started.autoSubmitted) {
                                        flash(
                                          `Previous attempt expired and was automatically submitted (${started.result?.marksObtained ?? 0} marks).`,
                                        );
                                        loadWorkspace();
                                        return;
                                      }
                                      if (started.attempt) {
                                        setActiveExamRunner({
                                          exam: {
                                            id: exIdNum,
                                            title: String(ex.title),
                                            exam_type: String(ex.exam_type),
                                            total_marks: Number(ex.total_marks),
                                            pass_marks: Number(ex.pass_marks),
                                            duration_minutes: Number(ex.duration_minutes),
                                            questions,
                                          },
                                          attempt: started.attempt,
                                        });
                                      }
                                    } catch (err) {
                                      fail(err);
                                    }
                                  }}
                                  className="px-4 py-2 rounded-lg bg-[#0B2447] hover:bg-sky-700 text-white font-semibold cursor-pointer"
                                >
                                  {activeAttempt
                                    ? `Resume Exam (${Math.ceil(activeAttempt.remainingSeconds / 60)}m left)`
                                    : `Start Timed Exam (${String(ex.duration_minutes)} min)`}
                                </button>
                              ) : (
                                <span className="px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                                  {scheduleState === 'upcoming'
                                    ? 'Exam has not started yet'
                                    : 'Exam window closed'}
                                </span>
                              )}
                            </>
                          )}

                          {(isAdmin || isTeacher) && (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const nextSt = ex.status === 'published' ? 'draft' : 'published';
                                    await apiRequest(`/api/exams/${ex.id}/status`, {
                                      method: 'PUT',
                                      token,
                                      body: { status: nextSt },
                                    });
                                    flash(`Exam marked ${nextSt}.`);
                                    loadWorkspace();
                                  } catch (err) {
                                    fail(err);
                                  }
                                }}
                                className={`px-2.5 py-1 rounded border font-semibold cursor-pointer ${
                                  ex.status === 'published'
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                                    : 'bg-amber-50 border-amber-300 text-amber-800'
                                }`}
                              >
                                {ex.status === 'published' ? 'Published (Set Draft)' : 'Draft (Publish)'}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await apiRequest(`/api/exams/${ex.id}/status`, {
                                      method: 'PUT',
                                      token,
                                      body: { isEnabled: !isEnabled },
                                    });
                                    flash(`Exam ${!isEnabled ? 'enabled' : 'disabled'}.`);
                                    loadWorkspace();
                                  } catch (err) {
                                    fail(err);
                                  }
                                }}
                                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                              >
                                {isEnabled ? 'Disable Exam' : 'Enable Exam'}
                              </button>
                            </>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiRequest(`/api/exams/${ex.id}`, {
                                    method: 'DELETE',
                                    token,
                                  });
                                  flash(`Exam "${ex.title}" deleted.`);
                                  loadWorkspace();
                                } catch (err) {
                                  fail(err);
                                }
                              }}
                              className="px-2.5 py-1 rounded border border-red-300 text-red-700 cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Student ID Cards Management & Preview */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-[#0B2447] dark:text-white">
                        Automatic Student ID Cards ({idCards.length})
                      </h2>
                      <p className="text-xs text-slate-500">
                        Generated automatically from approved admissions with student portrait photo and QR verification link.
                      </p>
                    </div>
                  </div>

                  {idCards.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No Student ID Cards generated yet. Approving an online admission automatically creates one.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                      <div className="lg:col-span-7 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                        {idCards.map((card) => (
                          <div key={String(card.id)} className="py-3 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-12 rounded border border-slate-200 overflow-hidden bg-slate-100 shrink-0 flex items-center justify-center">
                                {card.photo_id ? (
                                  <AuthorizedImage
                                    src={`/api/photos/${String(card.photo_id)}/image`}
                                    token={token}
                                    alt={String(card.full_name)}
                                    className="w-full h-full object-cover"
                                    fallback={<User className="w-4 h-4 text-slate-400" />}
                                  />
                                ) : (
                                  <User className="w-4 h-4 text-slate-400" />
                                )}
                              </div>
                              <div>
                                <div className="font-bold text-slate-900 dark:text-white">
                                  {String(card.full_name)}{' '}
                                  <span className="font-mono text-sky-700 dark:text-sky-400">
                                    ({String(card.student_id_code)})
                                  </span>
                                </div>
                                <div className="text-slate-500">
                                  {String(card.course_title)} · Batch {String(card.batch_code)} ·{' '}
                                  <strong>{String(card.status)}</strong>
                                </div>
                                <div className="font-mono text-[10px] text-slate-400">
                                  QR: {String(card.qr_token)}
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPreviewIdCard(card)}
                                className="inline-flex items-center gap-1 px-2 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Preview / PDF</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const matchEnr = enrollments.find(
                                    (e) => Number(e.id) === Number(card.enrollment_id),
                                  );
                                  void downloadStudentDocumentPdf({
                                    studentName: String(card.full_name),
                                    studentIdCode: String(card.student_id_code),
                                    mobile: String(matchEnr?.student_mobile || ''),
                                    courseTitle: String(card.course_title),
                                    batchCode: String(card.batch_code),
                                    enrollmentStatus: String(matchEnr?.status || card.status || 'Active'),
                                    admissionDate: String(card.admission_date || ''),
                                    totalFee: matchEnr ? Number(matchEnr.total_fee || 0) : undefined,
                                    discountAmount: matchEnr ? Number(matchEnr.discount_amount || 0) : undefined,
                                    paidAmount: matchEnr ? Number(matchEnr.paid_amount || 0) : undefined,
                                    dueAmount: matchEnr ? Number(matchEnr.due_amount || 0) : undefined,
                                    photoUrl: card.photo_id
                                      ? `/api/photos/${String(card.photo_id)}/image`
                                      : null,
                                    token,
                                  });
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 border border-sky-300 text-sky-700 dark:text-sky-300 rounded cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                <span>Doc PDF</span>
                              </button>
                              {isAdmin && (
                                <>
                                  {Boolean(card.student_user_id) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setCorrectionTarget({
                                          userId: Number(card.student_user_id),
                                          initialSection: 'info',
                                        })
                                      }
                                      className="inline-flex items-center gap-1 px-2 py-1 border border-sky-300 bg-sky-50 dark:bg-sky-950/40 text-[#0B2447] dark:text-sky-300 font-semibold rounded cursor-pointer"
                                    >
                                      <span>Correct Info / Photo</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        const res = await apiRequest<{ qrToken: string }>(
                                          '/api/admin/id-cards/generate',
                                          {
                                            method: 'POST',
                                            token,
                                            body: { enrollmentId: card.enrollment_id, isReissue: true },
                                          },
                                        );
                                        flash(`ID Card Reissued with new QR ${res.qrToken}`);
                                        loadWorkspace();
                                      } catch (err) {
                                        fail(err);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1 bg-[#0B2447] text-white rounded cursor-pointer"
                                  >
                                    <RefreshCw className="w-3 h-3" />
                                    <span>Reissue</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        const nextSt = card.status === 'VALID' ? 'REVOKED' : 'VALID';
                                        await apiRequest(`/api/admin/id-cards/${card.id}/status`, {
                                          method: 'PUT',
                                          token,
                                          body: {
                                            status: nextSt,
                                            reason: nextSt === 'REVOKED' ? 'Revoked by Admin' : '',
                                          },
                                        });
                                        flash(`ID Card ${card.student_id_code} set to ${nextSt}.`);
                                        loadWorkspace();
                                      } catch (err) {
                                        fail(err);
                                      }
                                    }}
                                    className="px-2 py-1 border border-red-300 text-red-700 rounded cursor-pointer"
                                  >
                                    {card.status === 'VALID' ? 'Revoke' : 'Restore'}
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="lg:col-span-5 flex justify-center">
                        {previewIdCard && (
                          <BrandedIdCard
                            fullName={String(previewIdCard.full_name)}
                            idCode={String(previewIdCard.student_id_code)}
                            role="Trainee"
                            courseLabel={String(previewIdCard.course_title)}
                            batchCode={String(previewIdCard.batch_code)}
                            admissionDate={String(previewIdCard.admission_date)}
                            issueDate={String(previewIdCard.issue_date)}
                            validUntil={String(previewIdCard.valid_until)}
                            qrToken={String(previewIdCard.qr_token)}
                            photoUrl={
                              previewIdCard.photo_id
                                ? `/api/photos/${String(previewIdCard.photo_id)}/image`
                                : null
                            }
                            token={token}
                            status={String(previewIdCard.status)}
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Course Completion & Automatic Certificate Eligibility */}
                {(isAdmin || isTeacher) && certEligibility.length > 0 && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                    <h3 className="font-bold text-base text-[#0B2447] dark:text-white">
                      Course Completion & Certificate Eligibility (Min Attendance {eligibilityCriteria.minAttendancePct}%)
                    </h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
                          <tr>
                            <th className="py-2 px-3">Student & Photo</th>
                            <th className="py-2 px-3">Course / Batch</th>
                            <th className="py-2 px-3">Attendance</th>
                            <th className="py-2 px-3">Exam</th>
                            <th className="py-2 px-3">Fee Due</th>
                            <th className="py-2 px-3 text-right">Certificate Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {certEligibility.map((cand) => (
                            <tr key={String(cand.enrollmentId)}>
                              <td className="py-2.5 px-3 flex items-center gap-2">
                                {cand.photoId ? (
                                  <AuthorizedImage
                                    src={`/api/photos/${String(cand.photoId)}/image`}
                                    token={token}
                                    alt={String(cand.studentName)}
                                    className="w-8 h-10 rounded object-cover border border-slate-200"
                                    fallback={<User className="w-6 h-6 text-slate-400" />}
                                  />
                                ) : (
                                  <User className="w-6 h-6 text-slate-400" />
                                )}
                                <div>
                                  <div className="font-bold">{String(cand.studentName)}</div>
                                  <div className="font-mono text-[10px] text-slate-500">
                                    {String(cand.studentIdCode)}
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 px-3">
                                {String(cand.courseTitle)} ({String(cand.batchCode)})
                              </td>
                              <td className="py-2.5 px-3 font-mono">{String(cand.attendancePct)}%</td>
                              <td className="py-2.5 px-3">
                                {cand.passedExam ? `Pass (${String(cand.bestGrade)})` : 'Pending'}
                              </td>
                              <td className="py-2.5 px-3 font-mono">৳{String(cand.dueAmount)}</td>
                              <td className="py-2.5 px-3 text-right">
                                {cand.issuedSerial ? (
                                  <span className="font-mono text-emerald-700 font-semibold">
                                    Issued: {String(cand.issuedSerial)}
                                  </span>
                                ) : isAdmin ? (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        const res = await apiRequest<{ serial: string }>(
                                          '/api/certificates',
                                          {
                                            method: 'POST',
                                            token,
                                            body: {
                                              enrollmentId: cand.enrollmentId,
                                              grade: String(cand.bestGrade || 'A+'),
                                            },
                                          },
                                        );
                                        flash(
                                          `Certificate ${res.serial} auto-generated using student's permanent photo!`,
                                        );
                                        loadWorkspace();
                                      } catch (err) {
                                        fail(err);
                                      }
                                    }}
                                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded cursor-pointer"
                                  >
                                    Approve & Generate
                                  </button>
                                ) : (
                                  <span className="text-slate-400">
                                    {cand.eligible ? 'Eligible' : 'In Progress'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Results & Certificates */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-bold text-sm">Exam Results ({examResults.length})</h3>
                      {(isAdmin || isTeacher) && examResults.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const header = ['ID', 'Student', 'Exam', 'Batch', 'Marks', 'Total', 'Grade', 'Passed', 'Mode', 'Grading', 'PublishedReview', 'SubmittedAt'];
                            const lines = examResults.map((r) =>
                              [
                                r.id,
                                r.student_name,
                                r.exam_title || `Exam #${r.exam_id}`,
                                r.batch_code || '',
                                r.marks_obtained,
                                r.total_marks || '',
                                r.grade,
                                r.passed ? 'Pass' : 'Fail',
                                r.submission_mode || 'manual',
                                r.grading_status || 'graded',
                                Number(r.review_released ?? 1) === 1 ? 'Yes' : 'Withheld',
                                r.submitted_at || '',
                              ]
                                .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
                                .join(','),
                            );
                            const blob = new Blob([[header.join(','), ...lines].join('\n')], {
                              type: 'text/csv;charset=utf-8;',
                            });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `ONNOROKOM-Exam-Results-${new Date().toISOString().slice(0, 10)}.csv`;
                            a.click();
                            setTimeout(() => URL.revokeObjectURL(url), 2500);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-slate-300 dark:border-slate-700 rounded cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Download className="w-3 h-3" />
                          <span>Export CSV</span>
                        </button>
                      )}
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {examResults.map((r) => {
                        const released = Number(r.review_released ?? 1) === 1;
                        const allowRev = Number(r.allow_answer_review ?? 1) === 1;
                        let parsedBreakdown: {
                          isCorrect?: boolean | null;
                          unanswered?: boolean;
                        }[] = [];
                        try {
                          const raw = JSON.parse(String(r.answers_json || '[]'));
                          if (Array.isArray(raw)) parsedBreakdown = raw;
                        } catch {
                          // legacy array
                        }
                        const correctCount = parsedBreakdown.filter((b) => b && b.isCorrect === true).length;
                        const incorrectCount = parsedBreakdown.filter((b) => b && b.isCorrect === false && !b.unanswered).length;
                        const unansweredCount = parsedBreakdown.filter((b) => b && b.unanswered).length;

                        return (
                          <div key={String(r.id)} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0 space-y-0.5">
                              <div>
                                <strong>{String(r.student_name)}</strong> ·{' '}
                                {isTrainee && !released ? (
                                  <span className="text-amber-700 font-semibold">Result Withheld Pending Release</span>
                                ) : (
                                  <>
                                    Marks: {String(r.marks_obtained)}/{String(r.total_marks || '-')} ({String(r.grade)})
                                  </>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {String(r.exam_title || `Exam #${r.exam_id}`)} · {String(r.batch_code || '')} ·{' '}
                                <span className={r.approved_by_admin ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                                  {r.approved_by_admin ? 'Approved & Published' : 'Pending Admin Approval'}
                                </span>
                                {r.submission_mode === 'auto_timeout' && ' · Auto-Submitted'}
                                {r.grading_status === 'pending_manual_review' && ' · Written Review Needed'}
                                {!released && ' · Review Withheld'}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              {(isAdmin || isTeacher || (isTrainee && allowRev && released)) && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const res = await apiRequest<{ review: ExamResultReviewPayload }>(
                                        `/api/exam-results/${r.id}/review`,
                                        { token },
                                      );
                                      setActiveReviewModal(res.review);
                                    } catch (err) {
                                      fail(err);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 bg-[#0B2447] text-white rounded cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>{isAdmin || isTeacher ? 'Review / Grade' : 'Review Answers'}</span>
                                </button>
                              )}
                              {(!isTrainee || released) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void downloadExamResultPdf({
                                      examId: Number(r.exam_id),
                                      examTitle: String(r.exam_title || `Exam #${r.exam_id}`),
                                      examType: String(r.exam_type || 'Assessment'),
                                      courseTitle:
                                        courses.find((c) => c.id === String(r.course_id))?.title.en ||
                                        String(r.course_id || ''),
                                      batchCode: String(r.batch_code || ''),
                                      studentName: String(r.student_name),
                                      marksObtained: Number(r.marks_obtained || 0),
                                      totalMarks: Number(r.total_marks || 100),
                                      passMarks:
                                        r.pass_marks !== undefined ? Number(r.pass_marks) : undefined,
                                      grade: String(r.grade),
                                      passed: Boolean(r.passed),
                                      approvedByAdmin: Boolean(r.approved_by_admin),
                                      submittedAt: String(r.submitted_at || '').slice(0, 10),
                                      breakdownSummary:
                                        parsedBreakdown.length > 0 && typeof parsedBreakdown[0] === 'object'
                                          ? {
                                              correctCount,
                                              incorrectCount,
                                              unansweredCount,
                                              teacherFeedback: String(r.teacher_feedback || ''),
                                            }
                                          : undefined,
                                    }).catch(fail)
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>Result PDF</span>
                                </button>
                              )}
                              {(isAdmin || isTeacher) && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await apiRequest(`/api/exam-results/${r.id}/publish`, {
                                        method: 'PUT',
                                        token,
                                        body: { reviewReleased: !released },
                                      });
                                      flash(!released ? 'Result released for student review.' : 'Result review withheld.');
                                      loadWorkspace();
                                    } catch (err) {
                                      fail(err);
                                    }
                                  }}
                                  className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                                >
                                  {released ? 'Withhold' : 'Publish'}
                                </button>
                              )}
                              {isAdmin && !r.approved_by_admin && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await apiRequest(`/api/exam-results/${r.id}/approve`, {
                                        method: 'PUT',
                                        token,
                                      });
                                      flash('Result approved for publication.');
                                      loadWorkspace();
                                      onRefreshPublicData();
                                    } catch (err) {
                                      fail(err);
                                    }
                                  }}
                                  className="px-2 py-1 bg-sky-600 text-white rounded cursor-pointer shrink-0"
                                >
                                  Approve
                                </button>
                              )}
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const resId = Number(r.id);
                                    if (editingResultId === resId) {
                                      setEditingResultId(null);
                                    } else {
                                      setEditingResultId(resId);
                                      setEditingResultDraft({
                                        marksObtained: String(r.marks_obtained ?? 0),
                                        teacherFeedback: String(r.teacher_feedback || ''),
                                        reason: '',
                                      });
                                    }
                                  }}
                                  className="px-2 py-1 border border-sky-300 text-[#0B2447] dark:text-sky-300 rounded cursor-pointer shrink-0"
                                >
                                  {editingResultId === Number(r.id) ? 'Close' : 'Correct Marks'}
                                </button>
                              )}
                            </div>

                            {isAdmin && editingResultId === Number(r.id) && (
                              <div className="w-full mt-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2">
                                <input
                                  type="number"
                                  min={0}
                                  step="0.5"
                                  value={editingResultDraft.marksObtained}
                                  onChange={(e) =>
                                    setEditingResultDraft((p) => ({
                                      ...p,
                                      marksObtained: e.target.value,
                                    }))
                                  }
                                  placeholder="Marks"
                                  className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                                />
                                <input
                                  value={editingResultDraft.teacherFeedback}
                                  onChange={(e) =>
                                    setEditingResultDraft((p) => ({
                                      ...p,
                                      teacherFeedback: e.target.value,
                                    }))
                                  }
                                  placeholder="Feedback / Remark"
                                  className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                                />
                                <input
                                  value={editingResultDraft.reason}
                                  onChange={(e) =>
                                    setEditingResultDraft((p) => ({
                                      ...p,
                                      reason: e.target.value,
                                    }))
                                  }
                                  placeholder="Correction Reason (min 3 chars) *"
                                  className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                                />
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await apiRequest(`/api/exam-results/${r.id}/correct`, {
                                        method: 'PUT',
                                        token,
                                        body: {
                                          marksObtained: Number(editingResultDraft.marksObtained),
                                          teacherFeedback: editingResultDraft.teacherFeedback,
                                          reason: editingResultDraft.reason,
                                        },
                                      });
                                      setEditingResultId(null);
                                      flash('Exam marks & grade corrected with audit record.');
                                      loadWorkspace();
                                      onRefreshPublicData();
                                    } catch (err) {
                                      fail(err);
                                    }
                                  }}
                                  className="px-3 py-1.5 bg-emerald-600 text-white rounded font-semibold cursor-pointer"
                                >
                                  Save Marks
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                    <h3 className="font-bold text-sm">
                      Certificates Registry ({certificates.length})
                    </h3>
                    {isAdmin && (
                      <form
                        onSubmit={async (e: FormEvent) => {
                          e.preventDefault();
                          try {
                            const res = await apiRequest<{ serial: string }>('/api/certificates', {
                              method: 'POST',
                              token,
                              body: {
                                studentName: certName,
                                studentIdCode: certStuCode,
                                courseTitle: certCourse,
                                grade: certGrade,
                              },
                            });
                            setCertName('');
                            setCertStuCode('');
                            flash(`Certificate Issued: ${res.serial}`);
                            loadWorkspace();
                          } catch (err) {
                            fail(err);
                          }
                        }}
                        className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                      >
                        <input
                          required
                          placeholder="Trainee Name"
                          value={certName}
                          onChange={(e) => setCertName(e.target.value)}
                          className="px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                        <input
                          required
                          placeholder="Student ID (OIT-STU-...)"
                          value={certStuCode}
                          onChange={(e) => setCertStuCode(e.target.value)}
                          className="px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                        <input
                          required
                          value={certCourse}
                          onChange={(e) => setCertCourse(e.target.value)}
                          className="px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                        <div className="flex gap-1">
                          <input
                            required
                            value={certGrade}
                            onChange={(e) => setCertGrade(e.target.value)}
                            className="w-16 px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                          <button type="submit" className="flex-1 px-2 py-1.5 text-xs bg-[#0B2447] text-white rounded cursor-pointer">
                            Issue Cert
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {certificates.map((c) => (
                        <div key={String(c.serial)} className="py-2 flex flex-wrap items-center justify-between gap-2">
                          <span>
                            <strong className="font-mono">{String(c.serial)}</strong> · {String(c.student_name)} · <strong>{String(c.status)}</strong>
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewCert(c)}
                              className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                            >
                              Preview / PDF
                            </button>
                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const res = await apiRequest<{ qrToken: string }>(
                                        `/api/admin/certificates/${c.serial}/reissue`,
                                        { method: 'POST', token },
                                      );
                                      flash(`Certificate ${c.serial} reissued with QR ${res.qrToken}`);
                                      loadWorkspace();
                                    } catch (err) {
                                      fail(err);
                                    }
                                  }}
                                  className="px-2 py-1 bg-[#0B2447] text-white rounded cursor-pointer"
                                >
                                  Reissue
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const nextSt = c.status === 'Valid' ? 'Revoked' : 'Valid';
                                      await apiRequest(`/api/certificates/${c.serial}/status`, {
                                        method: 'PUT',
                                        token,
                                        body: {
                                          status: nextSt,
                                          revokeReason: nextSt === 'Revoked' ? 'Revoked by Admin' : '',
                                        },
                                      });
                                      flash(`Certificate ${c.serial} marked ${nextSt}.`);
                                      loadWorkspace();
                                    } catch (err) {
                                      fail(err);
                                    }
                                  }}
                                  className="px-2 py-1 border border-red-300 text-red-700 rounded cursor-pointer"
                                >
                                  {c.status === 'Valid' ? 'Revoke' : 'Restore'}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {previewCert && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-[#0B2447] dark:text-white">
                        Certificate Preview & Export ({String(previewCert.serial)})
                      </h3>
                    </div>
                    <BrandedCertificateCard
                      serial={String(previewCert.serial)}
                      qrToken={previewCert.qr_token ? String(previewCert.qr_token) : undefined}
                      studentName={String(previewCert.student_name)}
                      studentId={String(previewCert.student_id_code)}
                      courseTitle={String(previewCert.course_title)}
                      duration={String(previewCert.duration)}
                      completionDate={
                        previewCert.completion_date ? String(previewCert.completion_date) : undefined
                      }
                      issueDate={String(previewCert.issue_date)}
                      grade={String(previewCert.grade)}
                      status={String(previewCert.status)}
                      photoUrl={
                        previewCert.photo_id
                          ? `/api/photos/${String(previewCert.photo_id)}/image`
                          : null
                      }
                      token={token}
                      ceoLine={certTemplate.ceoSignatureLine}
                      sealText={certTemplate.sealText}
                    />
                  </div>
                )}
              </div>
            )}

            {/* 8. LMS MATERIALS & HOMEWORK */}
            {tab === 'lms' && (
              <div className="space-y-6">
                <ExternalLinksSection
                  links={externalLinks}
                  locations={['learning_resources']}
                  lang={lang}
                  compact
                  eyebrowBn="অনলাইন রিসোর্স"
                  eyebrowEn="Online Learning Resources"
                  headingBn="নির্বাচিত লার্নিং ও প্র্যাকটিস ওয়েবসাইট"
                  headingEn="Curated External Practice & Study Websites"
                />

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                  <h2 className="text-lg font-bold text-[#0B2447] dark:text-white">
                    Study Materials Library ({materials.length})
                  </h2>
                  {(isAdmin || isTeacher) && (
                    <form
                      onSubmit={async (e: FormEvent) => {
                        e.preventDefault();
                        try {
                          await apiRequest('/api/lms/materials', {
                            method: 'POST',
                            token,
                            body: {
                              courseId: matCourseId,
                              title: matTitle,
                              materialType: matType,
                              description: matDesc,
                              resourceLink: matLink,
                            },
                          });
                          setMatTitle('');
                          setMatDesc('');
                          setMatLink('');
                          flash('Material added to library.');
                          loadWorkspace();
                        } catch (err) {
                          fail(err);
                        }
                      }}
                      className="grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs"
                    >
                      <select
                        value={matCourseId}
                        onChange={(e) => setMatCourseId(e.target.value)}
                        className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        {courses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.code}
                          </option>
                        ))}
                      </select>
                      <select
                        value={matType}
                        onChange={(e) => setMatType(e.target.value as typeof matType)}
                        className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <option value="PDF">PDF</option>
                        <option value="Video">Video</option>
                        <option value="Notes">Notes</option>
                        <option value="Slide">Slide</option>
                      </select>
                      <input
                        required
                        placeholder="Material Title"
                        value={matTitle}
                        onChange={(e) => setMatTitle(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        required
                        placeholder="Short Description"
                        value={matDesc}
                        onChange={(e) => setMatDesc(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        placeholder="Resource URL (optional)"
                        value={matLink}
                        onChange={(e) => setMatLink(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <button type="submit" className="px-4 py-2 font-medium bg-[#0B2447] text-white rounded-lg cursor-pointer">
                        + Add Material
                      </button>
                    </form>
                  )}

                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                    {materials.map((m) => (
                      <div key={String(m.id)} className="py-2.5">
                        <div className="font-bold">
                          [{String(m.material_type)}] {String(m.title)}
                        </div>
                        <div className="text-xs text-slate-500">
                          {String(m.description)} · Uploaded by {String(m.uploaded_by)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-[#0B2447] dark:text-white">
                      Homework & Assignments ({assignments.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        const rows =
                          submissions.length > 0
                            ? submissions.map((s) => {
                                const asg = assignments.find((a) => Number(a.id) === Number(s.assignment_id));
                                return {
                                  assignmentTitle: String(asg?.title || `Assignment #${s.assignment_id}`),
                                  studentName: String(s.student_name || 'Trainee'),
                                  batchCode: String(asg?.batch_code || 'Main'),
                                  dueDate: String(asg?.due_date || '-'),
                                  status: String(s.status || 'Submitted'),
                                  marks: s.marks !== null && s.marks !== undefined ? String(s.marks) : '-',
                                };
                              })
                            : assignments.map((a) => ({
                                assignmentTitle: String(a.title || 'Assignment'),
                                studentName: isTrainee ? user.fullName : 'All Batch Trainees',
                                batchCode: String(a.batch_code || 'Main'),
                                dueDate: String(a.due_date || '-'),
                                status: 'Assigned',
                                marks: '-',
                              }));
                        void downloadAssignmentReportPdf({
                          scopeLabel: isTrainee
                            ? `${user.fullName} — Homework & Assignments`
                            : 'Institution Homework & Assignment Submissions',
                          rows,
                        }).catch(fail);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Assignment Report PDF</span>
                    </button>
                  </div>

                  {(isAdmin || isTeacher) && (
                    <form
                      onSubmit={async (e: FormEvent) => {
                        e.preventDefault();
                        try {
                          await apiRequest('/api/lms/assignments', {
                            method: 'POST',
                            token,
                            body: {
                              courseId: assignCourseId,
                              batchCode: assignBatchCode,
                              title: assignTitle,
                              instructions: assignInst,
                            },
                          });
                          setAssignTitle('');
                          setAssignInst('');
                          flash('Assignment published to students.');
                          loadWorkspace();
                        } catch (err) {
                          fail(err);
                        }
                      }}
                      className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs"
                    >
                      <select
                        value={assignCourseId}
                        onChange={(e) => setAssignCourseId(e.target.value)}
                        className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        {courses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.code}
                          </option>
                        ))}
                      </select>
                      <select
                        value={assignBatchCode}
                        onChange={(e) => setAssignBatchCode(e.target.value)}
                        className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        {batchesList.length > 0 ? (
                          batchesList.map((b) => (
                            <option key={String(b.id)} value={String(b.batch_code)}>
                              {String(b.batch_code)}
                            </option>
                          ))
                        ) : (
                          <option value="BC-2605">BC-2605</option>
                        )}
                      </select>
                      <input
                        required
                        placeholder="Assignment Title"
                        value={assignTitle}
                        onChange={(e) => setAssignTitle(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        required
                        placeholder="Instructions"
                        value={assignInst}
                        onChange={(e) => setAssignInst(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <button type="submit" className="px-4 py-2 font-medium bg-[#0B2447] text-white rounded-lg cursor-pointer">
                        + Assign Homework
                      </button>
                    </form>
                  )}

                  <div className="space-y-3">
                    {assignments.map((a) => (
                      <div key={String(a.id)} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                        <div className="font-bold text-sm">{String(a.title)} (Due: {String(a.due_date)})</div>
                        <p className="text-slate-600 dark:text-slate-300">{String(a.instructions)}</p>
                        {isTrainee && (
                          <div className="flex flex-col sm:flex-row gap-2 pt-1">
                            <input
                              placeholder="Write your homework answer..."
                              value={subAnswer[Number(a.id)] || ''}
                              onChange={(e) => setSubAnswer((p) => ({ ...p, [Number(a.id)]: e.target.value }))}
                              className="flex-1 min-w-0 px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiRequest('/api/lms/submissions', {
                                    method: 'POST',
                                    token,
                                    body: { assignmentId: a.id, answerText: subAnswer[Number(a.id)] || '' },
                                  });
                                  flash('Homework submitted!');
                                  loadWorkspace();
                                } catch (err) {
                                  fail(err);
                                }
                              }}
                              className="shrink-0 px-3 py-1.5 bg-sky-600 text-white rounded cursor-pointer"
                            >
                              Submit
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {submissions.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs space-y-2">
                      <div className="font-bold">Submissions ({submissions.length})</div>
                      {submissions.map((s) => (
                        <div key={String(s.id)} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                          <span>
                            <strong>{String(s.student_name)}</strong>: {String(s.answer_text)} · Status: <strong>{String(s.status)}</strong> {s.marks !== null ? `(${String(s.marks)} marks)` : ''}
                          </span>
                          {(isAdmin || isTeacher) && (
                            <div className="flex items-center gap-1.5">
                              {gradingSubId === Number(s.id) ? (
                                <>
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={gradingSubMarks}
                                    onChange={(e) => setGradingSubMarks(e.target.value)}
                                    className="w-16 px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                                  />
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await apiRequest(`/api/lms/submissions/${s.id}/grade`, {
                                          method: 'PUT',
                                          token,
                                          body: {
                                            marks: Number(gradingSubMarks),
                                            feedback: 'Checked by instructor',
                                            status: 'Graded',
                                          },
                                        });
                                        setGradingSubId(null);
                                        flash('Submission graded.');
                                        loadWorkspace();
                                      } catch (err) {
                                        fail(err);
                                      }
                                    }}
                                    className="px-2 py-1 bg-emerald-600 text-white rounded cursor-pointer"
                                  >
                                    Save
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setGradingSubId(Number(s.id));
                                    setGradingSubMarks(String(s.marks ?? 90));
                                  }}
                                  className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                                >
                                  Grade
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 9. TYPING & MOUSE LAB */}
            {tab === 'practice' && (
              <PracticeApps token={token} lang={lang} externalLinks={externalLinks} />
            )}

            {/* 10. SMART NOTIFICATION CENTER (ADMIN & TEACHER) */}
            {tab === 'notifications' && (isAdmin || isTeacher) && (
              <NotificationCenterPanel
                lang={lang}
                token={token}
                role={user.role}
                onUnreadChange={updateUnreadCount}
                onPrefsUpdated={onNotifPrefsUpdated}
                refreshSignal={notificationRefreshSignal}
                onNavigateTarget={(item: SmartNotificationItem) => {
                  const allowedTabs: PortalTab[] = [
                    'overview',
                    'notifications',
                    'admissions',
                    'courses',
                    'routine',
                    'users',
                    'attendance',
                    'finance',
                    'exams_certs',
                    'lms',
                    'practice',
                    'chat',
                    'ai',
                    'ops_admin',
                    'dev_tracker',
                  ];
                  const next = allowedTabs.includes(item.actionTab as PortalTab)
                    ? (item.actionTab as PortalTab)
                    : 'overview';
                  setTab(next);
                  flash(
                    isBn
                      ? `নোটিফিকেশন লক্ষ্য (${item.title}) খোলা হয়েছে।`
                      : `Opened target section for: ${item.title}`,
                  );
                }}
                onNotify={flash}
                onError={fail}
              />
            )}

            {/* 10B. CHAT & NOTIFICATIONS */}
            {tab === 'chat' && (
              <ChatAndNotificationsPanel
                token={token}
                user={user}
                lang={lang}
                onUnreadChange={updateUnreadCount}
              />
            )}

            {/* 11. AI ASSISTANT */}
            {tab === 'ai' && <AiAssistantPanel token={token} lang={lang} />}

            {/* 12. ADMIN OPERATIONS, CMS, HR, INVENTORY, BACKUP & AUDIT */}
            {tab === 'ops_admin' && isAdmin && opsData && (
              <div className="space-y-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-[#0B2447] dark:text-white flex items-center gap-2">
                      <Database className="w-5 h-5 text-sky-600" />
                      <span>CMS, Settings, Backup & Operations Center</span>
                    </h2>
                    <p className="text-xs text-slate-500">
                      Open Public CMS Drawer, configure payment numbers, manage notices, HR, inventory, appointments & full SQLite JSON backup.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {onOpenCms && (
                      <button
                        type="button"
                        onClick={onOpenCms}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-sky-600 hover:bg-sky-700 rounded-lg cursor-pointer"
                      >
                        <Settings className="w-4 h-4" />
                        <span>Open Public CMS Editor</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleBackupDownload}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Export Full Backup (JSON)</span>
                    </button>
                    <input
                      ref={restoreInputRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        try {
                          const text = await file.text();
                          const parsed = JSON.parse(text) as Record<string, unknown>;
                          setPendingRestoreSnap({
                            filename: file.name,
                            exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
                            data: parsed,
                          });
                        } catch {
                          fail(new Error('Invalid JSON backup file. Please select a valid ONNOROKOM IT backup JSON.'));
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => restoreInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-[#0B2447] dark:text-sky-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Restore Backup (JSON)</span>
                    </button>
                  </div>
                </div>

                {pendingRestoreSnap && (
                  <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-bold text-amber-900 dark:text-amber-200">
                        Confirm JSON Database Restore: {pendingRestoreSnap.filename}
                      </p>
                      <p className="text-amber-800 dark:text-amber-300">
                        Exported: {pendingRestoreSnap.exportedAt || 'Unknown timestamp'} · Restores courses, batches, admissions, students, payments, exams, certificates, branding &amp; CMS while preserving your Super Admin login &amp; password hashes.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={restoringBackup}
                        onClick={handleConfirmBackupRestore}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {restoringBackup ? 'Restoring...' : 'Confirm & Restore'}
                      </button>
                      <button
                        type="button"
                        disabled={restoringBackup}
                        onClick={() => setPendingRestoreSnap(null)}
                        className="px-3 py-1.5 rounded-lg border border-amber-400 text-amber-900 dark:text-amber-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* CEO Signature, Official Branding, Document Toggles, Social QR & ID Card Studio */}
                <AdminBrandingQrManager
                  lang={lang}
                  token={token}
                  onSaved={() => {
                    loadWorkspace();
                    onRefreshPublicData();
                  }}
                  onNotify={flash}
                  onError={fail}
                />

                {/* External Website & Useful Links Manager */}
                <AdminExternalLinksManager
                  lang={lang}
                  token={token}
                  onSaved={() => {
                    loadWorkspace();
                    onRefreshPublicData();
                  }}
                  onNotify={flash}
                  onError={fail}
                />

                {/* Classroom Photo & Video Gallery CMS */}
                <div id="admin-media-gallery-cms">
                  <AdminClassroomMediaManager
                    lang={lang}
                    token={token}
                    onSaved={() => {
                      loadWorkspace();
                      onRefreshPublicData();
                    }}
                    onNotify={flash}
                    onError={fail}
                  />
                </div>

                {/* Dynamic Custom Website Pages, FAQs & Contact Info Manager */}
                <AdminSiteContentManager
                  lang={lang}
                  token={token}
                  onSaved={() => {
                    loadWorkspace();
                    onRefreshPublicData();
                  }}
                  onNotify={flash}
                  onError={fail}
                />

                {/* System, Feature Module Toggles & Payment Settings */}
                <form
                  onSubmit={async (e: FormEvent) => {
                    e.preventDefault();
                    try {
                      await apiRequest('/api/admin/settings', {
                        method: 'PUT',
                        token,
                        body: {
                          maintenanceMode: sysMaintenance,
                          autoApproveAdmissions: sysAutoApprove,
                          enableAiAssistant: sysEnableAi,
                          enableChat: sysEnableChat,
                          enableGamification: sysEnableGamification,
                          enableExternalLinks: sysEnableExternalLinks,
                          enableClassroomGallery: sysEnableClassroomGallery,
                          bkashNumber: sysBkash,
                          nagadNumber: sysNagad,
                          rocketNumber: sysRocket,
                        },
                      });
                      flash('System settings & feature module toggles saved to SQLite database.');
                      loadWorkspace();
                      onRefreshPublicData();
                    } catch (err) {
                      fail(err);
                    }
                  }}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs"
                >
                  <h3 className="text-sm font-bold text-[#0B2447] dark:text-white">
                    System, Feature Module Toggles &amp; Payment Channel Settings
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-medium mb-1">bKash Number</label>
                      <input
                        value={sysBkash}
                        onChange={(e) => setSysBkash(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Nagad Number</label>
                      <input
                        value={sysNagad}
                        onChange={(e) => setSysNagad(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Rocket Number</label>
                      <input
                        value={sysRocket}
                        onChange={(e) => setSysRocket(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sysEnableExternalLinks}
                        onChange={(e) => setSysEnableExternalLinks(e.target.checked)}
                      />
                      <span>Show External Website Links</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sysEnableClassroomGallery}
                        onChange={(e) => setSysEnableClassroomGallery(e.target.checked)}
                      />
                      <span>Show Classroom Photo/Video Gallery</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sysEnableGamification}
                        onChange={(e) => setSysEnableGamification(e.target.checked)}
                      />
                      <span>Enable Typing &amp; Mouse Lab</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sysEnableChat}
                        onChange={(e) => setSysEnableChat(e.target.checked)}
                      />
                      <span>Enable Student-Teacher Chat</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sysEnableAi}
                        onChange={(e) => setSysEnableAi(e.target.checked)}
                      />
                      <span>Enable AI Assistant Module</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sysMaintenance}
                        onChange={(e) => setSysMaintenance(e.target.checked)}
                      />
                      <span>Maintenance Mode Flag</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sysAutoApprove}
                        onChange={(e) => setSysAutoApprove(e.target.checked)}
                      />
                      <span>Auto-Approve Admissions</span>
                    </label>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 font-medium bg-[#0B2447] hover:bg-sky-700 text-white rounded-lg cursor-pointer"
                  >
                    Save System &amp; Feature Settings
                  </button>
                </form>

                {/* Publish & Manage Real Notices */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                  <h3 className="text-sm font-bold">Public Notices ({adminNotices.length})</h3>
                  <form
                    onSubmit={async (e: FormEvent) => {
                      e.preventDefault();
                      try {
                        await apiRequest('/api/admin/cms/notices', {
                          method: 'POST',
                          token,
                          body: { titleBn: noticeTitle, summaryBn: noticeBody, isUrgent: true },
                        });
                        setNoticeTitle('');
                        setNoticeBody('');
                        flash('Notice published to Public Website & Notice Board.');
                        loadWorkspace();
                        onRefreshPublicData();
                      } catch (err) {
                        fail(err);
                      }
                    }}
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                  >
                    <input
                      required
                      placeholder="Notice Headline (Bengali / English)"
                      value={noticeTitle}
                      onChange={(e) => setNoticeTitle(e.target.value)}
                      className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <input
                      required
                      placeholder="Notice Details"
                      value={noticeBody}
                      onChange={(e) => setNoticeBody(e.target.value)}
                      className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button type="submit" className="px-4 py-2 text-xs font-medium bg-sky-600 text-white rounded-lg cursor-pointer">
                      Publish Notice
                    </button>
                  </form>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {adminNotices.map((nt) => {
                      const ntId = Number(nt.id);
                      const isEditingNt = editingNoticeId === ntId;
                      return (
                        <div key={String(nt.id)} className="py-2.5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="min-w-0 break-words flex-1">
                              <strong>{String(nt.title_bn)}</strong> · {String(nt.date)}
                              {Number(nt.is_urgent) === 1 && (
                                <span className="ml-1.5 text-amber-700 font-semibold">[Urgent]</span>
                              )}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditingNt) {
                                    setEditingNoticeId(null);
                                  } else {
                                    setEditingNoticeId(ntId);
                                    setEditingNoticeDraft({
                                      titleBn: String(nt.title_bn || ''),
                                      summaryBn: String(nt.summary_bn || ''),
                                      date: String(nt.date || ''),
                                      isUrgent: Number(nt.is_urgent) === 1,
                                    });
                                  }
                                }}
                                className="px-2 py-1 border border-sky-300 text-[#0B2447] dark:text-sky-300 rounded cursor-pointer"
                              >
                                {isEditingNt ? 'Close' : 'Edit'}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await apiRequest(`/api/admin/cms/notices/${nt.id}`, {
                                      method: 'DELETE',
                                      token,
                                    });
                                    flash('Notice deleted.');
                                    loadWorkspace();
                                    onRefreshPublicData();
                                  } catch (err) {
                                    fail(err);
                                  }
                                }}
                                className="px-2 py-1 border border-red-300 text-red-700 rounded cursor-pointer"
                              >
                                Delete
                              </button>
                            </div>
                          </div>

                          {isEditingNt && (
                            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-6 gap-2">
                              <input
                                value={editingNoticeDraft.titleBn}
                                onChange={(e) =>
                                  setEditingNoticeDraft((p) => ({ ...p, titleBn: e.target.value }))
                                }
                                placeholder="Notice Title"
                                className="sm:col-span-2 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                              <input
                                value={editingNoticeDraft.summaryBn}
                                onChange={(e) =>
                                  setEditingNoticeDraft((p) => ({ ...p, summaryBn: e.target.value }))
                                }
                                placeholder="Notice Details"
                                className="sm:col-span-2 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                              <input
                                type="date"
                                value={editingNoticeDraft.date}
                                onChange={(e) =>
                                  setEditingNoticeDraft((p) => ({ ...p, date: e.target.value }))
                                }
                                className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                              <div className="flex items-center justify-between gap-2">
                                <label className="inline-flex items-center gap-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={editingNoticeDraft.isUrgent}
                                    onChange={(e) =>
                                      setEditingNoticeDraft((p) => ({
                                        ...p,
                                        isUrgent: e.target.checked,
                                      }))
                                    }
                                  />
                                  <span>Urgent</span>
                                </label>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await apiRequest(`/api/admin/cms/notices/${ntId}`, {
                                        method: 'PUT',
                                        token,
                                        body: editingNoticeDraft,
                                      });
                                      setEditingNoticeId(null);
                                      flash('Notice updated cleanly.');
                                      loadWorkspace();
                                      onRefreshPublicData();
                                    } catch (err) {
                                      fail(err);
                                    }
                                  }}
                                  className="px-2.5 py-1.5 bg-emerald-600 text-white rounded font-semibold cursor-pointer"
                                >
                                  Save
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* ID Card, Certificate Template, Seal & Eligibility Settings */}
                <form
                  onSubmit={async (e: FormEvent) => {
                    e.preventDefault();
                    try {
                      await apiRequest('/api/admin/templates', {
                        method: 'PUT',
                        token,
                        body: {
                          idCardTemplate,
                          certificateTemplate: certTemplate,
                          eligibilityCriteria,
                        },
                      });
                      flash('ID Card, Certificate templates, Official Seal & Eligibility criteria updated.');
                      loadWorkspace();
                    } catch (err) {
                      fail(err);
                    }
                  }}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
                >
                  <h3 className="text-sm font-bold text-[#0B2447] dark:text-white">
                    ID Card & Certificate Templates, Official Seal & Eligibility Rules
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block font-medium mb-1">Official Seal Label</label>
                      <input
                        value={certTemplate.sealText}
                        onChange={(e) =>
                          setCertTemplate((p) => ({ ...p, sealText: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Authorized CEO Signature Line</label>
                      <input
                        value={certTemplate.ceoSignatureLine}
                        onChange={(e) =>
                          setCertTemplate((p) => ({ ...p, ceoSignatureLine: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Min Attendance % for Certificate</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={eligibilityCriteria.minAttendancePct}
                        onChange={(e) =>
                          setEligibilityCriteria((p) => ({
                            ...p,
                            minAttendancePct: Number(e.target.value),
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={idCardTemplate.showPhotoPublicly}
                        onChange={(e) =>
                          setIdCardTemplate((p) => ({ ...p, showPhotoPublicly: e.target.checked }))
                        }
                      />
                      <span>Show approved photo on public ID QR verification</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={certTemplate.showPhotoOnCert}
                        onChange={(e) =>
                          setCertTemplate((p) => ({ ...p, showPhotoOnCert: e.target.checked }))
                        }
                      />
                      <span>Show approved photo on Course Certificate</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={eligibilityCriteria.requireExamPass}
                        onChange={(e) =>
                          setEligibilityCriteria((p) => ({ ...p, requireExamPass: e.target.checked }))
                        }
                      />
                      <span>Require Exam Pass</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={eligibilityCriteria.requireFullFeePaid}
                        onChange={(e) =>
                          setEligibilityCriteria((p) => ({
                            ...p,
                            requireFullFeePaid: e.target.checked,
                          }))
                        }
                      />
                      <span>Require Full Fee Paid</span>
                    </label>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-medium bg-[#0B2447] hover:bg-sky-700 text-white rounded-lg cursor-pointer"
                  >
                    Save Credential Templates & Criteria
                  </button>
                </form>

                {/* HR, Inventory, Appointments, Tickets & Audit */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <Briefcase className="w-4 h-4 text-sky-600" />
                      <span>HR & Staff ({opsData.hrStaff.length})</span>
                    </h3>
                    <form
                      onSubmit={async (e: FormEvent) => {
                        e.preventDefault();
                        try {
                          await apiRequest('/api/ops/hr', {
                            method: 'POST',
                            token,
                            body: {
                              staffCode: hrCode,
                              name: hrName,
                              roleTitle: hrRole,
                              phone: hrPhone,
                              monthlySalary: Number(hrSalary || 0),
                            },
                          });
                          setHrCode('');
                          setHrName('');
                          setHrPhone('');
                          setHrSalary('');
                          flash('HR staff member added.');
                          loadWorkspace();
                        } catch (err) {
                          fail(err);
                        }
                      }}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
                    >
                      <input
                        required
                        placeholder="Staff Code (OIT-STF-02)"
                        value={hrCode}
                        onChange={(e) => setHrCode(e.target.value)}
                        className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        required
                        placeholder="Full Name"
                        value={hrName}
                        onChange={(e) => setHrName(e.target.value)}
                        className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        placeholder="Role Title"
                        value={hrRole}
                        onChange={(e) => setHrRole(e.target.value)}
                        className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        type="number"
                        placeholder="Monthly Salary ৳"
                        value={hrSalary}
                        onChange={(e) => setHrSalary(e.target.value)}
                        className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <button
                        type="submit"
                        className="sm:col-span-2 px-3 py-1.5 bg-[#0B2447] text-white rounded cursor-pointer"
                      >
                        + Add HR Staff
                      </button>
                    </form>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {opsData.hrStaff.map((s) => (
                        <div key={String(s.id)} className="py-2 flex flex-wrap justify-between gap-2">
                          <span className="min-w-0 break-words"><strong>{String(s.name)}</strong> · {String(s.role_title)}</span>
                          <span className="font-mono shrink-0">৳{String(s.monthly_salary)}/mo</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                    <h3 className="text-sm font-bold">Lab Inventory Assets ({opsData.inventory.length})</h3>
                    <form
                      onSubmit={async (e: FormEvent) => {
                        e.preventDefault();
                        try {
                          await apiRequest('/api/ops/inventory', {
                            method: 'POST',
                            token,
                            body: {
                              assetCode: invCode,
                              name: invName,
                              category: invCat,
                              conditionStatus: invCond,
                              location: invLoc,
                            },
                          });
                          setInvCode('');
                          setInvName('');
                          flash('Inventory asset registered.');
                          loadWorkspace();
                        } catch (err) {
                          fail(err);
                        }
                      }}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
                    >
                      <input
                        required
                        placeholder="Asset Code (PC-LAB1-12)"
                        value={invCode}
                        onChange={(e) => setInvCode(e.target.value)}
                        className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        required
                        placeholder="Asset Name"
                        value={invName}
                        onChange={(e) => setInvName(e.target.value)}
                        className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        placeholder="Category"
                        value={invCat}
                        onChange={(e) => setInvCat(e.target.value)}
                        className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        placeholder="Location"
                        value={invLoc}
                        onChange={(e) => setInvLoc(e.target.value)}
                        className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <button
                        type="submit"
                        className="sm:col-span-2 px-3 py-1.5 bg-[#0B2447] text-white rounded cursor-pointer"
                      >
                        + Add Asset
                      </button>
                    </form>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {opsData.inventory.map((inv) => (
                        <div key={String(inv.id)} className="py-2 flex flex-wrap justify-between gap-2">
                          <span><strong className="font-mono">{String(inv.asset_code)}</strong> · {String(inv.name)}</span>
                          <span className="text-emerald-700 dark:text-emerald-400">{String(inv.condition_status)}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                    <h3 className="text-sm font-bold">Counseling Appointments ({opsData.appointments.length})</h3>
                    {opsData.appointments.length === 0 ? (
                      <p className="text-xs text-slate-500">No campus counseling appointments booked yet.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                        {opsData.appointments.map((apt) => (
                          <div key={String(apt.id)} className="py-2 flex flex-wrap items-center justify-between gap-2">
                            <span>
                              <strong>{String(apt.name)}</strong> ({String(apt.phone)}) · {String(apt.topic)} · {String(apt.appt_date)} {String(apt.time_slot)}
                            </span>
                            <select
                              value={String(apt.status)}
                              onChange={async (e) => {
                                try {
                                  await apiRequest(`/api/ops/appointments/${apt.id}`, {
                                    method: 'PUT',
                                    token,
                                    body: { status: e.target.value },
                                  });
                                  flash(`Appointment status set to ${e.target.value}.`);
                                  loadWorkspace();
                                } catch (err) {
                                  fail(err);
                                }
                              }}
                              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                            >
                              <option value="Scheduled">Scheduled</option>
                              <option value="Completed">Completed</option>
                              <option value="Cancelled">Cancelled</option>
                            </select>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                    <h3 className="text-sm font-bold">Support Tickets ({opsData.tickets.length})</h3>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {opsData.tickets.map((tk) => (
                        <div key={String(tk.id)} className="py-2 flex flex-wrap items-center justify-between gap-2">
                          <span><strong>{String(tk.ticket_code)}</strong>: {String(tk.subject)} ({String(tk.status)})</span>
                          {String(tk.status) !== 'Resolved' && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiRequest(`/api/ops/tickets/${tk.id}`, {
                                    method: 'PUT',
                                    token,
                                    body: { status: 'Resolved', resolutionNote: 'Resolved by Admin' },
                                  });
                                  flash(`Ticket ${tk.ticket_code} resolved.`);
                                  loadWorkspace();
                                } catch (err) {
                                  fail(err);
                                }
                              }}
                              className="px-2 py-1 bg-emerald-600 text-white rounded cursor-pointer"
                            >
                              Resolve
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="md:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                    <h3 className="text-sm font-bold">Recent Audit Logs ({opsData.auditLogs.length})</h3>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 text-[11px] max-h-48 overflow-y-auto">
                      {opsData.auditLogs.map((log) => (
                        <div key={String(log.id)} className="py-1.5 font-mono">
                          [{String(log.created_at)}] {String(log.actor_name)} ({String(log.actor_role)}) →{' '}
                          <strong>{String(log.action)}</strong> {String(log.target_type)}:{String(log.target_id)}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* INTERACTIVE WEEKLY CLASS ROUTINE & SCHEDULING */}
            {tab === 'routine' && (
              <ClassRoutinePanel
                lang={lang}
                token={token}
                user={user}
                onRefreshNotices={loadWorkspace}
              />
            )}

            {/* 13. ADMIN ONLY: DEVELOPMENT STATUS & FEATURE TRACKER */}
            {tab === 'dev_tracker' && isAdmin && (
              <Suspense
                fallback={
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500">
                    Loading Development Status &amp; Feature Tracker...
                  </div>
                }
              >
                <DevTrackerDashboard lang={lang} token={token} />
              </Suspense>
            )}
          </div>
        </div>
      </div>

      {activeExamRunner && (
        <TraineeExamRunner
          token={token}
          userId={user.id}
          exam={activeExamRunner.exam}
          initialAttempt={activeExamRunner.attempt}
          onClose={() => {
            setActiveExamRunner(null);
            void loadWorkspace();
          }}
          onSubmitted={(res) => {
            setActiveExamRunner(null);
            flash(
              res.submissionMode === 'auto_timeout'
                ? `Time expired — exam auto-submitted! Score: ${res.marksObtained} (${res.grade})`
                : `Exam submitted! Score: ${res.marksObtained} (${res.grade})`,
            );
            void loadWorkspace();
            onRefreshPublicData();
          }}
          onFlash={flash}
          onError={fail}
        />
      )}

      {activeReviewModal && (
        <ExamResultReviewModal
          token={token}
          review={activeReviewModal}
          canGrade={isAdmin || isTeacher}
          isAdmin={isAdmin}
          courses={courses}
          onClose={() => setActiveReviewModal(null)}
          onUpdated={(updated) => {
            setActiveReviewModal(updated);
            void loadWorkspace();
            onRefreshPublicData();
          }}
          onFlash={flash}
          onError={fail}
        />
      )}

      {isAdmin && correctionTarget && (
        <AdminStudentCorrectionModal
          lang={lang}
          token={token}
          userId={correctionTarget.userId}
          courses={courses}
          batches={batchesList}
          initialSection={correctionTarget.initialSection}
          onClose={() => setCorrectionTarget(null)}
          onSaved={(msg) => {
            flash(msg);
            void loadWorkspace();
            onRefreshPublicData();
          }}
          onError={fail}
        />
      )}
    </section>
  );
}
