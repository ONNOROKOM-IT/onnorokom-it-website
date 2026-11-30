export type Language = 'bn' | 'en';

export type PublicPageId =
  | 'home'
  | 'courses'
  | 'admission'
  | 'batches'
  | 'verify'
  | 'about'
  | 'gallery'
  | 'career'
  | 'support'
  | 'legal'
  | 'social-links'
  | 'custom-page'
  | 'portal';

export type HomeSectionId =
  | 'hero'
  | 'stats'
  | 'courses'
  | 'whyUs'
  | 'ceoAndLab'
  | 'gallery'
  | 'notices'
  | 'reviews'
  | 'contact';

export interface BilingualText {
  bn: string;
  en: string;
}

export interface CourseItem {
  id: string;
  code: string;
  title: BilingualText;
  category: 'office' | 'creative' | 'marketing' | 'ai';
  categoryLabel: BilingualText;
  duration: BilingualText;
  regularFee: number;
  offerFee: number;
  scheduleSummary: BilingualText;
  totalSeats: number;
  availableSeats: number;
  eligibility: BilingualText;
  description: BilingualText;
  syllabusModules: {
    moduleNo: string;
    title: BilingualText;
    topics: BilingualText[];
  }[];
  outcomes: BilingualText[];
  status?: 'active' | 'archived';
}

export interface BatchItem {
  id: string;
  batchCode: string;
  courseId: string;
  courseTitle: BilingualText;
  instructor: string;
  days: BilingualText;
  timeSlot: string;
  room: string;
  seatsLeft: number;
  status: 'upcoming' | 'running';
}

export interface NoticeItem {
  id: string;
  date: string;
  category: BilingualText;
  title: BilingualText;
  summary: BilingualText;
  isUrgent?: boolean;
}

export interface WorkshopEventItem {
  id: string;
  date: string;
  time: string;
  title: BilingualText;
  mode: BilingualText;
  seats: number;
  feeLabel: BilingualText;
}

export interface FaqItem {
  id: string;
  question: BilingualText;
  answer: BilingualText;
}

export interface ReviewItem {
  id: string;
  name: string;
  course: string;
  batch: string;
  quote: BilingualText;
  outcome: BilingualText;
}

export interface PublishedBatchResultSummary {
  courseId: string;
  courseTitle: BilingualText;
  batchCode: string;
  totalCandidates: number;
  passedCount: number;
  passRatePct: number;
  latestExamDate: string;
}

export type ExamQuestionType = 'mcq' | 'image_mcq' | 'written' | 'practical';

export interface QuestionBankItem {
  id: number;
  courseId: string;
  questionType: ExamQuestionType;
  question: string;
  imageUrl?: string;
  options: string[];
  optionImages?: string[];
  correctIndex: number;
  marks: number;
  explanation: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  isArchived?: boolean;
  createdBy: string;
  createdAt: string;
}

export interface ExamQuestionItem {
  id: string;
  questionType: ExamQuestionType;
  question: string;
  imageUrl?: string;
  options: string[];
  optionImages?: string[];
  correctIndex?: number;
  marks: number;
  explanation?: string;
  difficulty?: 'Easy' | 'Medium' | 'Hard';
}

export interface ExamAttemptState {
  id?: number;
  examId: number;
  status: 'in_progress' | 'submitted' | 'auto_submitted';
  startedAt: string;
  expiresAt: string;
  lastSavedAt?: string;
  remainingSeconds: number;
  serverNow: string;
  draftAnswers: Record<string, { selectedIndex?: number; writtenAnswer?: string }>;
  markedReview: string[];
  currentQuestionIndex: number;
}

export interface ExamAnswerReviewItem {
  questionId: string;
  questionIndex: number;
  questionType: ExamQuestionType;
  question: string;
  imageUrl?: string;
  options: string[];
  optionImages?: string[];
  selectedIndex: number | null;
  writtenAnswer: string;
  correctIndex?: number | null;
  explanation?: string;
  maxMarks: number;
  marksAwarded: number;
  isCorrect: boolean | null;
  unanswered: boolean;
  markedForReview?: boolean;
  feedback?: string;
}

export interface ExamResultReviewPayload {
  resultId: number;
  examId: number;
  examTitle: string;
  examType: string;
  courseId: string;
  batchCode: string;
  studentUserId: number;
  studentName: string;
  marksObtained: number;
  totalMarks: number;
  passMarks: number;
  grade: string;
  passed: boolean;
  approvedByAdmin: boolean;
  reviewReleased: boolean;
  gradingStatus: 'graded' | 'pending_manual_review';
  submissionMode: 'manual' | 'auto_timeout' | 'teacher_graded';
  startedAt: string;
  endedAt: string;
  submittedAt: string;
  teacherFeedback: string;
  reviewAllowed: boolean;
  showCorrectAnswers: boolean;
  summary: {
    totalQuestions: number;
    correctCount: number;
    incorrectCount: number;
    unansweredCount: number;
    pendingManualCount: number;
  };
  breakdown: ExamAnswerReviewItem[];
}

export interface TeacherProfile {
  id: string;
  name: string;
  role: BilingualText;
  specialization: BilingualText;
  experience: BilingualText;
  isCeo?: boolean;
}

export interface CertificateRecord {
  serial: string;
  qrToken?: string;
  studentName: string;
  studentId: string;
  courseTitle: string;
  duration: string;
  completionDate?: string;
  issueDate: string;
  grade: string;
  status: 'Valid' | 'Revoked';
  verificationStatus?: 'VALID' | 'REVOKED' | 'NOT_FOUND';
  revokeReason?: string;
  ceoLine?: string;
  sealText?: string;
  photoUrl?: string | null;
}

export interface VerifiedIdCardPayload {
  verificationStatus: 'VALID' | 'REVOKED' | 'INVALID' | 'NOT_FOUND';
  rawStatus?: string;
  statusReason?: string;
  studentName?: string;
  studentIdCode?: string;
  courseTitle?: string;
  batchCode?: string;
  enrollmentStatus?: string;
  admissionDate?: string;
  issueDate?: string;
  validUntil?: string;
  qrToken?: string;
  photoUrl?: string | null;
}

export interface IdCardTemplateConfig {
  headerBg: string;
  accentColor: string;
  showPhotoPublicly: boolean;
  validityMonths: number;
  footerNote: string;
}

export interface CertificateTemplateConfig {
  titleEn: string;
  titleBn: string;
  subtitle: string;
  sealText: string;
  ceoSignatureLine: string;
  showPhotoOnCert: boolean;
}

export interface CertEligibilityCriteriaConfig {
  minAttendancePct: number;
  requireExamPass: boolean;
  requireAdminApproval: boolean;
  requireFullFeePaid: boolean;
}

export type DocumentControlKey =
  | 'certificate'
  | 'idCard'
  | 'admissionForm'
  | 'admissionAgreement'
  | 'paymentReceipt'
  | 'examResult'
  | 'attendanceReport'
  | 'classRoutine'
  | 'studentDocument'
  | 'assignmentReport';

export interface DocumentBrandingToggle {
  signatureEnabled: boolean;
  sealEnabled: boolean;
  socialQrEnabled: boolean;
  watermarkEnabled?: boolean;
}

export interface OfficialWatermarkConfig {
  enabled: boolean;
  logoImageDataUrl: string;
  opacity: number;
  sizeScale: number;
  position: 'center' | 'top-center' | 'bottom-center' | 'diagonal-center';
}

export interface SocialChannelItem {
  key: 'whatsapp' | 'facebook' | 'tiktok' | 'website';
  label: string;
  url: string;
  enabled: boolean;
}

export interface OfficialBrandingConfig {
  institutionNameBn: string;
  institutionNameEn: string;
  address: string;
  mobile: string;
  email: string;
  websiteUrl: string;
  headerSubtext: string;
  footerNote: string;
  ceoSignature: {
    nameText: string;
    titleText: string;
    signatureImageDataUrl: string;
    fontFamily: string;
    fontSize: number;
    position: 'left' | 'center' | 'right';
    color: string;
    visible: boolean;
    showSeal: boolean;
    sealText: string;
    sealImageDataUrl: string;
  };
  socialLinks: {
    whatsappUrl: string;
    facebookUrl: string;
    tiktokUrl: string;
    websiteUrl: string;
    enableWhatsappQr: boolean;
    enableFacebookQr: boolean;
    enableTiktokQr: boolean;
    enableWebsiteQr: boolean;
    enableCombinedLanding: boolean;
    showSocialQrOnIdBack: boolean;
    showSocialQrOnDocuments: boolean;
  };
  idCardLayout: {
    layoutStyle: 'classic-navy' | 'modern-split' | 'compact-minimal';
    showLogo: boolean;
    showPhoto: boolean;
    showVerificationQr: boolean;
    showSocialQrBack: boolean;
    backInstructions: string;
    emergencyNote: string;
  };
  watermark: OfficialWatermarkConfig;
  documentControls: Record<DocumentControlKey, DocumentBrandingToggle>;
}

export interface AdmissionRuleItem {
  ruleNo: number;
  titleBn: string;
  titleEn: string;
  textBn: string;
  textEn: string;
}

export interface AdmissionRulesVersion {
  id: number;
  version: string;
  titleBn: string;
  titleEn: string;
  undertakingBn: string;
  undertakingEn: string;
  rules: AdmissionRuleItem[];
  changeNote: string;
  updatedBy: string;
  isActive: boolean;
  createdAt: string;
}

export interface AdmissionAgreementRecord {
  id: number;
  agreementCode: string;
  sourceType: 'admission' | 'existing_trainee';
  admissionId: number | null;
  applicationId: string;
  studentUserId: number | null;
  studentIdCode: string;
  studentName: string;
  phone: string;
  courseTitle: string;
  batchCode: string;
  rulesVersionId: number;
  rulesVersion: string;
  rulesSnapshot: AdmissionRuleItem[];
  undertakingText: string;
  agreed: boolean;
  digitalSignature: string;
  acceptedAt: string;
  recordedBy: string;
}

export interface AdmissionApplication {
  applicationId: string;
  studentName: string;
  guardianName: string;
  dob: string;
  phone: string;
  whatsapp: string;
  address: string;
  education: string;
  emergencyContact: string;
  courseId: string;
  courseTitle: string;
  preferredBatch: string;
  preferredStartDate: string;
  status: 'Pending' | 'Under Review' | 'Approved' | 'Correction Required' | 'Enrolled';
  submittedAt: string;
  rulesAccepted?: boolean;
  rulesAcceptedAt?: string;
  rulesVersion?: string;
  agreementCode?: string;
  digitalSignature?: string;
}

export interface CmsConfig {
  showAnnouncement: boolean;
  announcementText: BilingualText;
  heroTitle: BilingualText;
  heroSubtitle: BilingualText;
  seoTitle: string;
  seoDescription: string;
  sectionOrder: HomeSectionId[];
  hiddenSections: HomeSectionId[];
  isDraftPreview: boolean;
}

export type DevFeatureStatus =
  | 'NOT STARTED'
  | 'IN PROGRESS'
  | 'UI COMPLETED'
  | 'BACKEND COMPLETED'
  | 'DATABASE CONNECTED'
  | 'PENDING INTEGRATION'
  | 'COMPLETED BUT NOT TESTED'
  | 'COMPLETED AND TESTED'
  | 'FAILED / BUG'
  | 'BLOCKED / CONFIGURATION REQUIRED';

export type DevTestStatus = 'PASS' | 'FAIL' | 'NOT TESTED' | 'BLOCKED';

export interface DevFeatureRecord {
  featureKey: string;
  categoryKey: string;
  categoryBn: string;
  categoryEn: string;
  titleBn: string;
  titleEn: string;
  description: string;
  expectedFunctionality: string;
  status: DevFeatureStatus;
  frontendStatus: string;
  backendStatus: string;
  databaseStatus: string;
  apiIntegrationStatus: string;
  permissionsStatus: string;
  testingStatus: DevTestStatus;
  testResults: string;
  knownBugs: string;
  resolutionNotes: string;
  missingFunctionality: string;
  dependencies: string;
  requiredConfiguration: string;
  nextSteps: string;
  devNotes: string;
  assignedTo: string;
  updatedBy: string;
  isCritical: boolean;
  lastUpdated: string;
}

export interface DevTrackerHistoryEntry {
  id: number;
  featureKey: string;
  featureTitle: string;
  oldStatus: string;
  newStatus: string;
  changeSummary: string;
  commentNote: string;
  issueNote: string;
  resolutionNote: string;
  responsiblePerson: string;
  changedBy: string;
  changedAt: string;
}

export interface DevTestRecord {
  testKey: string;
  titleBn: string;
  titleEn: string;
  category: string;
  expectedResult: string;
  status: DevTestStatus;
  evidence: string;
  testedBy: string;
  testedAt: string;
  linkedFeatureKeys: string[];
}

export interface DevTrackerSummary {
  totalFeatures: number;
  completedAndTested: number;
  completedNotTested: number;
  inProgress: number;
  pendingIntegration: number;
  notStarted: number;
  failedOrBugs: number;
  blockedByConfig: number;
  incompleteCount: number;
  untestedCount: number;
  issueCount: number;
  overallCompletionPct: number;
  implementationCoveragePct: number;
  uiCompletionPct: number;
  backendCompletionPct: number;
  databaseCompletionPct: number;
  testingCompletionPct: number;
  recommendedNextFeature?: {
    featureKey: string;
    titleBn: string;
    titleEn: string;
    status: DevFeatureStatus;
    nextSteps: string;
  } | null;
  statusCounts: Record<DevFeatureStatus, number>;
  categoryStats: {
    categoryKey: string;
    categoryBn: string;
    categoryEn: string;
    total: number;
    completedAndTested: number;
    completedNotTested: number;
    inProgress: number;
    pendingIntegration: number;
    notStarted: number;
    blockedOrFailed: number;
  }[];
  testSummary: {
    totalTests: number;
    passed: number;
    failed: number;
    notTested: number;
    blocked: number;
  };
  environmentChecks: {
    geminiApiKeyConfigured: boolean;
    sessionSecretConfigured: boolean;
    adminInitialPasswordConfigured: boolean;
    adminSetupCompleted: boolean;
    photoStorageReady: boolean;
    sqliteWalActive: boolean;
  };
}

export interface FeatureAuditReport {
  auditedAt: string;
  summary: DevTrackerSummary;
  findings: {
    severity: 'critical' | 'warning' | 'info';
    featureKey?: string;
    title: string;
    detail: string;
    recommendation: string;
  }[];
  liveTableCounts: Record<string, number>;
}

export type SavedAuditStatusCategory =
  | 'COMPLETED AND TESTED'
  | 'COMPLETED BUT NOT TESTED'
  | 'UI ONLY'
  | 'BACKEND INCOMPLETE'
  | 'DATABASE NOT CONNECTED'
  | 'IN PROGRESS'
  | 'PENDING INTEGRATION'
  | 'NOT STARTED'
  | 'FAILED / BUG'
  | 'CONFIGURATION REQUIRED';

export interface SavedAuditChecklistItem {
  featureKey: string;
  categoryEn: string;
  titleEn: string;
  dbStatus: DevFeatureStatus;
  auditStatus10: SavedAuditStatusCategory;
  testingStatus: DevTestStatus;
  frontendStatus: string;
  backendStatus: string;
  databaseStatus: string;
  knownBugs: string;
  missingFunctionality: string;
  isCritical: boolean;
}

export interface SavedProjectAuditReport {
  reportVersion: string;
  generatedAt: string;
  generatedBy: string;
  publishedStatus: 'NOT_PUBLISHED';
  totalMasterFeatures: number;
  completedAndTestedCount: number;
  overallActualCompletionPct: number;
  builtIncludingUntestedCount: number;
  builtIncludingUntestedPct: number;
  layerBreakdown?: {
    uiCompletionPct: number;
    backendCompletionPct: number;
    databaseCompletionPct: number;
    testingCompletionPct: number;
  };
  statusCounts10: Record<SavedAuditStatusCategory, number>;
  sections15: {
    number: number;
    title: string;
    verdict: string;
    details: string[];
  }[];
  errorsAndWarnings: {
    source: string;
    status: 'FIXED' | 'REMAINING' | 'EXPECTED_ENV';
    title: string;
    explanation: string;
    resolution: string;
  }[];
  checklistItems: SavedAuditChecklistItem[];
  next5Tasks: {
    priority: number;
    featureKey: string;
    title: string;
    reason: string;
    nextAction: string;
  }[];
  manualTestItems: {
    testKey: string;
    category: string;
    title: string;
    steps: string;
  }[];
}

export type SmartNotificationPriority = 'Normal' | 'Important' | 'Urgent';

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

export interface SmartNotificationItem {
  id: number;
  targetUserId: number | null;
  title: string;
  body: string;
  category: SmartNotificationCategory | string;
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
  is_read?: number;
  isArchived: boolean;
  isGlobalArchived: boolean;
  readAt: string;
  createdAt: string;
  created_at?: string;
  metadata?: Record<string, unknown>;
}

export interface NotificationPreferences {
  desktopSound: boolean;
  muteLowPriority: boolean;
  disabledTypes: string[];
  emailDigest: boolean;
  updatedAt: string;
}

export interface NotificationChannelConfig {
  emailEnabled: boolean;
  smsEnabled: boolean;
  whatsappEnabled: boolean;
  providerNote?: string;
}

export interface NotificationGlobalSettings {
  notificationsEnabled?: boolean;
  enabledTypes: Record<string, boolean>;
  defaultPriorities: Record<string, SmartNotificationPriority>;
  teacherCanViewPayments: boolean;
  teacherCanViewSystemSecurity: boolean;
  retentionDays: number;
  overdueFeeDays: number;
  consecutiveAbsenceThreshold: number;
  lowAttendancePctThreshold: number;
  channels?: NotificationChannelConfig;
}

export interface AdminAccountSummary {
  id: number;
  fullName: string;
  mobile: string;
  role: string;
  studentIdCode: string;
  passwordConfigured: boolean;
  createdAt: string;
}

export type ExternalLinkLocation =
  | 'homepage'
  | 'student_dashboard'
  | 'learning_resources'
  | 'practice_tools'
  | 'footer'
  | 'useful_links';

export interface ExternalWebsiteLink {
  id: number;
  title: string;
  url: string;
  description: string;
  iconType: 'lucide' | 'image';
  iconValue: string;
  iconImageUrl: string;
  category: string;
  locations: ExternalLinkLocation[];
  displayOrder: number;
  isEnabled: boolean;
  isPinned: boolean;
  openInNewTab: boolean;
  isArchived: boolean;
  archivedAt: string;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export type ClassroomMediaSection =
  | 'homepage'
  | 'gallery'
  | 'about'
  | 'facilities'
  | 'events';

export type ClassroomMediaCategory =
  | 'Classroom Practice'
  | 'Computer Lab'
  | 'Student Activities'
  | 'Exams & Practical Tests'
  | 'Institution Exterior & Signboard'
  | 'Awards & Certificates'
  | 'Events & Seminars'
  | 'Success Stories'
  | 'Training Videos'
  | 'Student Projects'
  | 'Promotional';

export interface GalleryLayoutConfig {
  layout: 'grid' | 'bento' | 'showcase';
  showDates: boolean;
  showCaptions: boolean;
}

export interface ClassroomMediaItem {
  id: number;
  mediaType: 'image' | 'video';
  titleBn: string;
  titleEn: string;
  captionBn: string;
  captionEn: string;
  description: string;
  category: ClassroomMediaCategory | string;
  mediaDate: string;
  targetSections: ClassroomMediaSection[];
  sourceKind: 'upload' | 'asset';
  storedFilename: string;
  fileUrl: string;
  thumbnailUrl: string;
  mimeType: string;
  displayOrder: number;
  isFeaturedHome: boolean;
  isPublished: boolean;
  isEnabled: boolean;
  isArchived: boolean;
  uploadedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomPageItem {
  id: number;
  slug: string;
  titleBn: string;
  titleEn: string;
  summaryBn: string;
  summaryEn: string;
  contentBn: string;
  contentEn: string;
  ctaLabel: string;
  ctaUrl: string;
  showInNav: boolean;
  showInFooter: boolean;
  displayOrder: number;
  isPublished: boolean;
  isArchived: boolean;
  archivedAt: string;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicContactInfo {
  publicPhone: string;
  email: string;
  whatsappUrl: string;
  facebookUrl: string;
  tiktokUrl: string;
  addressBn: string;
  addressEn: string;
  officeHoursBn: string;
  officeHoursEn: string;
}
