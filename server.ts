import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import {
  ADMIN_ACCOUNT_DEFAULTS,
  db,
  hashPassword,
  initDatabase,
  verifyPassword,
  writeAuditLog,
} from './server/db.ts';
import {
  AuthenticatedRequest,
  clearSessionCookie,
  createSession,
  extractRequestToken,
  getUserByToken,
  hashToken,
  rateLimit,
  requireApproved,
  requireAuth,
  requireRole,
  setSessionCookie,
} from './server/security.ts';
import { readStoredPhotoFile, saveStudentPhotoPair } from './server/photoStorage.ts';
import { ALL_DEV_STATUSES } from './server/devTrackerData.ts';
import {
  buildAndSaveProjectAuditReport,
  generateContinueDevelopmentPlan,
  getDevTrackerPayload,
  getSavedProjectAuditReport,
  recordTrackerHistory,
  runLiveFeatureAudit,
  runLiveVerificationProbe,
} from './server/devTrackerService.ts';
import { registerRoutineRoutes } from './server/routineRoutes.ts';
import { registerExamRoutes } from './server/examRoutes.ts';
import { registerNotificationRoutes } from './server/notificationRoutes.ts';
import { getPublicExternalLinks, registerExternalLinksRoutes } from './server/externalLinksRoutes.ts';
import {
  getAllGalleryCategories,
  getGalleryLayoutConfig,
  getPublicClassroomMedia,
  registerClassroomMediaRoutes,
} from './server/classroomMediaRoutes.ts';
import { registerStudentCorrectionRoutes } from './server/studentCorrectionRoutes.ts';
import { getPublicCustomPages, registerCustomPagesRoutes } from './server/customPagesRoutes.ts';
import {
  checkAttendanceAnomalyForStudent,
  createSmartNotification,
  evaluateOverduePaymentAlerts,
} from './server/notificationService.ts';
import { mergeOfficialBranding } from './src/lib/brandingConfig.ts';
import {
  ensureDefaultAdmissionRulesSeeded,
  getActiveAdmissionRules,
  getAgreementByApplicationOrCode,
  getTraineeAgreements,
  listAdmissionAgreements,
  listAdmissionRulesVersions,
  listPendingLegacyTrainees,
  recordAdmissionAgreement,
  saveNewAdmissionRulesVersion,
} from './server/admissionRulesService.ts';
import { INSTITUTION_INFO } from './src/data/onnorokomData.ts';

initDatabase();
ensureDefaultAdmissionRulesSeeded();

const app = express();
app.set('trust proxy', true);
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  const configuredAppUrl = (process.env.APP_URL || '').trim().replace(/\/$/, '');
  const origin = String(req.headers.origin || '');
  if (configuredAppUrl && origin === configuredAppUrl) {
    res.setHeader('Access-Control-Allow-Origin', configuredAppUrl);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
  }
  next();
});
app.use(express.json({ limit: '38mb' }));

const BENGALI_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

function normalizeMobile(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const ascii = raw.replace(/[০-৯]/g, (d) => BENGALI_DIGITS[d] || d);
  let digits = ascii.replace(/[\s\-()+]/g, '').trim();
  if (digits.startsWith('8801') && digits.length === 13) {
    digits = digits.slice(2);
  }
  return digits;
}

function normalizeName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().toLowerCase();
}

function mapCourseRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    code: row.code,
    title: { bn: row.title_bn, en: row.title_en },
    category: row.category,
    categoryLabel: { bn: row.category_label_bn, en: row.category_label_en },
    duration: { bn: row.duration_bn, en: row.duration_en },
    regularFee: row.regular_fee,
    offerFee: row.offer_fee,
    scheduleSummary: { bn: row.schedule_summary_bn, en: row.schedule_summary_en },
    totalSeats: row.total_seats,
    availableSeats: row.available_seats,
    eligibility: { bn: row.eligibility_bn, en: row.eligibility_en },
    description: { bn: row.description_bn, en: row.description_en },
    syllabusModules: JSON.parse(String(row.syllabus_json || '[]')),
    outcomes: JSON.parse(String(row.outcomes_json || '[]')),
    status: row.status,
  };
}

// ---------------- HEALTH ----------------
app.get('/api/health', (_req, res) => {
  const settingsRow = db
    .prepare("SELECT value_json FROM cms_settings WHERE key = 'system_settings'")
    .get() as { value_json: string } | undefined;
  const settings = settingsRow ? JSON.parse(settingsRow.value_json) : {};
  res.json({
    ok: true,
    database: 'SQLite Persistent WAL',
    geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
    maintenanceMode: Boolean(settings.maintenanceMode),
    timestamp: new Date().toISOString(),
  });
});

function getSetting<T>(key: string, fallback: T): T {
  const row = db
    .prepare('SELECT value_json FROM cms_settings WHERE key = ?')
    .get(key) as { value_json: string } | undefined;
  return row ? (JSON.parse(row.value_json) as T) : fallback;
}

// ---------------- PUBLIC BOOTSTRAP ----------------
app.get('/api/public/bootstrap', (_req, res) => {

  const courseRows = db
    .prepare("SELECT * FROM courses WHERE status = 'active' ORDER BY code ASC")
    .all() as Record<string, unknown>[];
  const batchRows = db
    .prepare("SELECT * FROM batches WHERE status != 'cancelled' ORDER BY batch_code ASC")
    .all() as Record<string, unknown>[];
  const noticeRows = db
    .prepare('SELECT * FROM notices ORDER BY date DESC')
    .all() as Record<string, unknown>[];
  const workshopRows = db
    .prepare('SELECT * FROM workshops ORDER BY date ASC')
    .all() as Record<string, unknown>[];

  const publishedResultRows = db
    .prepare(
      `SELECT e.course_id, COALESCE(c.title_bn, e.title) AS course_title_bn, COALESCE(c.title_en, e.title) AS course_title_en,
              e.batch_code, COUNT(er.id) AS total_candidates,
              SUM(CASE WHEN er.passed = 1 THEN 1 ELSE 0 END) AS passed_count,
              MAX(e.exam_date) AS latest_exam_date
       FROM exam_results er
       JOIN exams e ON e.id = er.exam_id
       LEFT JOIN courses c ON c.id = e.course_id
       WHERE er.approved_by_admin = 1
       GROUP BY e.course_id, e.batch_code
       ORDER BY latest_exam_date DESC`,
    )
    .all() as {
    course_id: string;
    course_title_bn: string;
    course_title_en: string;
    batch_code: string;
    total_candidates: number;
    passed_count: number;
    latest_exam_date: string;
  }[];

  res.json({
    cms: getSetting('cms_config', {}),
    systemSettings: getSetting('system_settings', {}),
    officialBranding: mergeOfficialBranding(getSetting('official_branding', {})),
    idCardTemplate: getSetting('id_card_template', {}),
    certificateTemplate: getSetting('certificate_template', {}),
    faqs: getSetting('faqs', []),
    contactInfo: getSetting('contact_info', {
      publicPhone: INSTITUTION_INFO.publicPhone,
      email: INSTITUTION_INFO.email,
      whatsappUrl: INSTITUTION_INFO.whatsappUrl,
      facebookUrl: INSTITUTION_INFO.facebookUrl,
      tiktokUrl: INSTITUTION_INFO.tiktokUrl,
      addressBn: INSTITUTION_INFO.addressBn,
      addressEn: INSTITUTION_INFO.addressEn,
      officeHoursBn: 'শনি – বৃহঃ · সকাল ৯:০০ – রাত ৯:০০',
      officeHoursEn: 'Sat – Thu · 9:00 AM – 9:00 PM',
    }),
    reviews: getSetting('reviews', []),
    teachers: getSetting('teachers', []),
    courses: courseRows.map(mapCourseRow),
    batches: batchRows.map((b) => ({
      id: b.id,
      batchCode: b.batch_code,
      courseId: b.course_id,
      courseTitle: { bn: b.course_title_bn, en: b.course_title_en },
      instructor: b.instructor_name,
      days: { bn: b.days_bn, en: b.days_en },
      timeSlot: b.time_slot,
      room: b.room,
      seatsLeft: b.seats_left,
      status: b.status,
    })),
    notices: noticeRows.map((n) => ({
      id: n.id,
      date: n.date,
      category: { bn: n.category_bn, en: n.category_en },
      title: { bn: n.title_bn, en: n.title_en },
      summary: { bn: n.summary_bn, en: n.summary_en },
      isUrgent: Boolean(n.is_urgent),
    })),
    workshops: workshopRows.map((w) => ({
      id: w.id,
      date: w.date,
      time: w.time,
      title: { bn: w.title_bn, en: w.title_en },
      mode: { bn: w.mode_bn, en: w.mode_en },
      seats: w.seats,
      feeLabel: { bn: w.fee_label_bn, en: w.fee_label_en },
    })),
    publishedBatchResults: publishedResultRows.map((r) => ({
      courseId: r.course_id,
      courseTitle: { bn: r.course_title_bn, en: r.course_title_en },
      batchCode: r.batch_code,
      totalCandidates: Number(r.total_candidates || 0),
      passedCount: Number(r.passed_count || 0),
      passRatePct:
        r.total_candidates > 0 ? Math.round((Number(r.passed_count || 0) / Number(r.total_candidates)) * 100) : 0,
      latestExamDate: r.latest_exam_date || '',
    })),
    externalLinks: getPublicExternalLinks(),
    classroomMedia: getPublicClassroomMedia(),
    customPages: getPublicCustomPages(),
    galleryConfig: getGalleryLayoutConfig(),
    galleryCategories: getAllGalleryCategories(),
  });
});

// ---------------- PUBLIC BRANDING, ADMISSIONS, CERTIFICATES, APPOINTMENTS, WORKSHOPS, SUPPORT ----------------
app.get('/api/public/branding', (_req, res) => {
  const row = db
    .prepare("SELECT value_json FROM cms_settings WHERE key = 'official_branding'")
    .get() as { value_json: string } | undefined;
  const parsed = row ? JSON.parse(row.value_json) : {};
  res.json({ officialBranding: mergeOfficialBranding(parsed) });
});

app.get('/api/public/admission-rules', (_req, res) => {
  res.json({ activeRules: getActiveAdmissionRules() });
});

app.post('/api/public/admissions', rateLimit(15, 60_000), (req, res) => {
  const {
    studentName,
    guardianName,
    dob,
    phone,
    whatsapp,
    address,
    education,
    emergencyContact,
    courseId,
    preferredBatch,
    preferredStartDate,
    photoCroppedDataUrl,
    photoOriginalDataUrl,
    rulesAccepted,
    digitalSignature,
  } = req.body || {};

  const cleanPhone = normalizeMobile(phone);
  if (
    typeof studentName !== 'string' ||
    studentName.trim().length < 2 ||
    typeof guardianName !== 'string' ||
    guardianName.trim().length < 2 ||
    cleanPhone.length < 10 ||
    typeof address !== 'string' ||
    address.trim().length < 3 ||
    typeof courseId !== 'string'
  ) {
    res.status(400).json({ error: 'Please complete all required admission fields.' });
    return;
  }

  if (rulesAccepted !== true && rulesAccepted !== 'true') {
    res.status(400).json({
      error:
        'ভর্তির ১০টি নিয়মাবলি পড়ে সম্মতি প্রদান বাধ্যতামূলক। You must read and accept all 10 Admission Rules & Undertaking Agreement before submitting.',
    });
    return;
  }

  if (!photoCroppedDataUrl) {
    res.status(400).json({ error: 'Student portrait photograph upload is mandatory.' });
    return;
  }

  const course = db
    .prepare('SELECT id, title_bn, title_en FROM courses WHERE id = ?')
    .get(courseId) as { id: string; title_bn: string; title_en: string } | undefined;
  if (!course) {
    res.status(400).json({ error: 'Selected course does not exist.' });
    return;
  }

  const duplicate = db
    .prepare(
      "SELECT application_id FROM admissions WHERE phone = ? AND course_id = ? AND status != 'Rejected'",
    )
    .get(cleanPhone, courseId) as { application_id: string } | undefined;
  if (duplicate) {
    res.status(409).json({
      error: `Duplicate application detected (${duplicate.application_id}) for this mobile number and course.`,
    });
    return;
  }

  let savedPhoto: ReturnType<typeof saveStudentPhotoPair>;
  try {
    savedPhoto = saveStudentPhotoPair({
      croppedDataUrl: photoCroppedDataUrl,
      originalDataUrl: photoOriginalDataUrl,
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Invalid student photograph file.',
    });
    return;
  }

  const applicationId = `OIT-2026-${Math.floor(1100 + Math.random() * 8800)}`;
  const submittedAt = new Date().toISOString().slice(0, 10);
  const acceptedAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const activeRules = getActiveAdmissionRules();
  const cleanSignature = String(digitalSignature || studentName).trim();

  const photoInsert = db.prepare(`
    INSERT INTO student_photos (
      photo_uuid, original_filename, cropped_filename, mime_type, file_size, status, uploaded_by
    ) VALUES (?, ?, ?, ?, ?, 'pending_review', ?)
  `).run(
    savedPhoto.photoUuid,
    savedPhoto.originalFilename,
    savedPhoto.croppedFilename,
    savedPhoto.mimeType,
    savedPhoto.fileSize,
    studentName.trim(),
  );
  const photoId = Number(photoInsert.lastInsertRowid);

  const admInsert = db.prepare(`
    INSERT INTO admissions (
      application_id, student_name, guardian_name, dob, phone, whatsapp, address,
      education, emergency_contact, course_id, course_title, preferred_batch, preferred_start_date,
      status, submitted_at, photo_id, rules_accepted, rules_accepted_at, rules_version, digital_signature
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, 1, ?, ?, ?)
  `).run(
    applicationId,
    studentName.trim(),
    guardianName.trim(),
    String(dob || '2005-01-01'),
    cleanPhone,
    normalizeMobile(whatsapp) || cleanPhone,
    address.trim(),
    String(education || 'Student').trim(),
    normalizeMobile(emergencyContact) || cleanPhone,
    course.id,
    `${course.title_bn}`,
    String(preferredBatch || 'Next Available Batch'),
    String(preferredStartDate || submittedAt),
    submittedAt,
    photoId,
    acceptedAt,
    activeRules.version,
    cleanSignature,
  );
  const admissionRowId = Number(admInsert.lastInsertRowid);

  const agreementRecord = recordAdmissionAgreement({
    sourceType: 'admission',
    admissionId: admissionRowId,
    applicationId,
    studentName: studentName.trim(),
    phone: cleanPhone,
    courseTitle: course.title_bn,
    batchCode: String(preferredBatch || 'Next Available Batch'),
    digitalSignature: cleanSignature,
    acceptedAt,
    acceptedIp: req.ip || '',
    recordedBy: 'Online Applicant',
  });

  db.prepare('UPDATE admissions SET agreement_code = ? WHERE id = ?').run(
    agreementRecord.agreementCode,
    admissionRowId,
  );
  db.prepare('UPDATE student_photos SET admission_id = ? WHERE id = ?').run(admissionRowId, photoId);

  // Automatically log a CRM lead & notification for Admin
  db.prepare(`
    INSERT INTO crm_leads (name, phone, source, interest_course, follow_up_date, notes, status, score)
    VALUES (?, ?, 'Website Admission', ?, ?, ?, 'Interested', 85)
  `).run(
    studentName.trim(),
    cleanPhone,
    course.title_en,
    submittedAt,
    `Online Application ${applicationId} (${agreementRecord.agreementCode})`,
  );

  createSmartNotification({
    notifType: 'admission_new',
    category: 'admission',
    priority: 'Important',
    targetRole: 'super_admin',
    title: `নতুন ভর্তি আবেদন (রিভিউ বাকি): ${applicationId}`,
    body: `${studentName.trim()} (${course.title_en}, ব্যাচ: ${String(preferredBatch || 'Next Available Batch')}) ছবিসহ এবং নিয়মাবলিতে সম্মতি (${agreementRecord.agreementCode}) দিয়ে আবেদন করেছেন।`,
    courseId: course.id,
    batchCode: String(preferredBatch || '').split(' ')[0] || '',
    studentName: studentName.trim(),
    applicationId,
    relatedEntityType: 'admission',
    relatedEntityId: String(admissionRowId),
    actionTab: 'admissions',
    statusLabel: 'Pending Review',
    dedupeKey: `adm_new:${applicationId}`,
  });

  res.status(201).json({
    applicationId,
    studentName: studentName.trim(),
    guardianName: guardianName.trim(),
    dob: String(dob || '2005-01-01'),
    phone: cleanPhone,
    whatsapp: normalizeMobile(whatsapp) || cleanPhone,
    address: address.trim(),
    education: String(education || 'Student').trim(),
    emergencyContact: normalizeMobile(emergencyContact) || cleanPhone,
    courseId: course.id,
    courseTitle: course.title_bn,
    preferredBatch: String(preferredBatch || 'Next Available Batch'),
    status: 'Pending',
    submittedAt,
    photoUuid: savedPhoto.photoUuid,
    rulesAccepted: true,
    rulesAcceptedAt: acceptedAt,
    rulesVersion: activeRules.version,
    agreementCode: agreementRecord.agreementCode,
    digitalSignature: cleanSignature,
    agreementRecord,
  });
});

app.get('/api/public/admissions/status', rateLimit(20, 60_000), (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    res.status(400).json({ error: 'Provide Application ID or mobile number.' });
    return;
  }
  const cleanPhone = normalizeMobile(q);
  const row = db
    .prepare(
      `SELECT a.application_id, a.student_name, a.phone,
              a.education, a.course_title, a.preferred_batch,
              a.status, a.review_note, a.submitted_at,
              a.rules_accepted, a.rules_accepted_at, a.rules_version, a.agreement_code, a.digital_signature,
              sp.status AS photo_status, sp.review_note AS photo_review_note
       FROM admissions a
       LEFT JOIN student_photos sp ON sp.id = a.photo_id
       WHERE UPPER(a.application_id) = UPPER(?) OR a.phone = ?
       ORDER BY a.id DESC LIMIT 1`,
    )
    .get(q, cleanPhone) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }

  const rawPhone = String(row.phone || '');
  const maskedPhone =
    rawPhone.length >= 7
      ? `${rawPhone.slice(0, 3)}****${rawPhone.slice(-4)}`
      : 'On File';

  const agreementRecord = getAgreementByApplicationOrCode(
    String(row.application_id),
    String(row.agreement_code || ''),
  );
  const safeAgreementRecord = agreementRecord
    ? { ...agreementRecord, phone: maskedPhone, acceptedIp: '' }
    : null;

  res.json({
    applicationId: row.application_id,
    studentName: row.student_name,
    phone: maskedPhone,
    education: row.education,
    courseTitle: row.course_title,
    preferredBatch: row.preferred_batch,
    status: row.status,
    reviewNote: row.review_note,
    photoStatus: row.photo_status,
    photoReviewNote: row.photo_review_note,
    submittedAt: row.submitted_at,
    rulesAccepted: Boolean(row.rules_accepted),
    rulesAcceptedAt: String(row.rules_accepted_at || ''),
    rulesVersion: String(row.rules_version || ''),
    agreementCode: String(row.agreement_code || ''),
    digitalSignature: String(row.digital_signature || ''),
    agreementRecord: safeAgreementRecord,
  });
});

// Public approved photo delivery ONLY when linked to a valid/issued ID Card or Certificate & public display permitted
app.get('/api/public/photos/:uuid', (req, res) => {
  const uuid = String(req.params.uuid || '').trim();
  if (!/^[a-f0-9-]{36}$/i.test(uuid)) {
    res.status(404).json({ error: 'Not found.' });
    return;
  }
  const photo = db
    .prepare('SELECT id, cropped_filename, mime_type, status, public_display_allowed FROM student_photos WHERE photo_uuid = ?')
    .get(uuid) as
    | { id: number; cropped_filename: string; mime_type: string; status: string; public_display_allowed: number }
    | undefined;

  if (!photo || photo.status !== 'approved' || !photo.public_display_allowed) {
    res.status(403).json({ error: 'Photo not approved for public verification display.' });
    return;
  }

  const hasPublicCard = db
    .prepare("SELECT id FROM student_id_cards WHERE photo_id = ? AND status = 'VALID' LIMIT 1")
    .get(photo.id);
  const hasPublicCert = db
    .prepare("SELECT id FROM certificates WHERE photo_id = ? AND status = 'Valid' LIMIT 1")
    .get(photo.id);

  if (!hasPublicCard && !hasPublicCert) {
    res.status(403).json({ error: 'Photo is not linked to a currently valid public credential.' });
    return;
  }

  const bytes = readStoredPhotoFile(photo.cropped_filename);
  if (!bytes) {
    res.status(404).json({ error: 'Photo file missing.' });
    return;
  }
  res.setHeader('Content-Type', photo.mime_type);
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.send(bytes);
});

// Public Student ID Card QR Verification (Non-sensitive data only!)
app.get('/api/public/id-cards/verify', (req, res) => {
  const token = String(req.query.token || '').trim();
  const studentId = String(req.query.studentId || '').trim();
  if (!token && !studentId) {
    res.status(400).json({ error: 'Verification token or Student ID is required.' });
    return;
  }

  const card = db
    .prepare(
      `SELECT c.*, sp.photo_uuid, sp.status AS photo_status, sp.public_display_allowed, e.status AS enrollment_status
       FROM student_id_cards c
       LEFT JOIN student_photos sp ON sp.id = c.photo_id
       LEFT JOIN enrollments e ON e.id = c.enrollment_id
       WHERE (? != '' AND UPPER(c.qr_token) = UPPER(?)) OR (? != '' AND UPPER(c.student_id_code) = UPPER(?))
       ORDER BY c.id DESC LIMIT 1`,
    )
    .get(token, token, studentId, studentId) as Record<string, unknown> | undefined;

  if (!card) {
    res.status(404).json({ verificationStatus: 'NOT_FOUND' });
    return;
  }

  const templateRow = db
    .prepare("SELECT value_json FROM cms_settings WHERE key = 'id_card_template'")
    .get() as { value_json: string } | undefined;
  const template = templateRow ? JSON.parse(templateRow.value_json) : { showPhotoPublicly: true };

  const today = new Date().toISOString().slice(0, 10);
  const isExpired = String(card.valid_until || '') < today;
  let verificationStatus: 'VALID' | 'REVOKED' | 'INVALID' = 'VALID';
  if (card.status === 'REVOKED') {
    verificationStatus = 'REVOKED';
  } else if (card.status === 'SUSPENDED' || isExpired) {
    verificationStatus = 'INVALID';
  }

  const allowPhoto =
    verificationStatus === 'VALID' &&
    Boolean(card.photo_uuid) &&
    card.photo_status === 'approved' &&
    Boolean(card.public_display_allowed) &&
    template.showPhotoPublicly !== false;

  res.json({
    verificationStatus,
    rawStatus: card.status,
    statusReason: card.status_reason || (isExpired ? 'ID Card Validity Expired' : ''),
    studentName: card.full_name,
    studentIdCode: card.student_id_code,
    courseTitle: card.course_title,
    batchCode: card.batch_code,
    enrollmentStatus: card.enrollment_status || 'active',
    admissionDate: card.admission_date,
    issueDate: card.issue_date,
    validUntil: card.valid_until,
    qrToken: card.qr_token,
    photoUrl: allowPhoto ? `/api/public/photos/${String(card.photo_uuid)}` : null,
  });
});

app.get('/api/public/certificates/verify', (req, res) => {
  const serial = String(req.query.serial || '').trim();
  const token = String(req.query.token || '').trim();
  const lookup = token || serial;
  if (!lookup) {
    res.status(400).json({ error: 'Certificate serial number or QR verification token is required.' });
    return;
  }

  const cert = db
    .prepare(
      `SELECT c.serial, c.qr_token, c.student_id_code, c.student_name, c.course_title, c.duration,
              c.completion_date, c.issue_date, c.grade, c.status, c.revoke_reason,
              sp.photo_uuid, sp.status AS photo_status, sp.public_display_allowed
       FROM certificates c
       LEFT JOIN student_photos sp ON sp.id = c.photo_id
       WHERE UPPER(c.serial) = UPPER(?) OR UPPER(c.qr_token) = UPPER(?)`,
    )
    .get(lookup, lookup) as Record<string, unknown> | undefined;

  if (!cert) {
    res.status(404).json({ status: 'Not Found', verificationStatus: 'NOT_FOUND' });
    return;
  }

  const tplRow = db
    .prepare("SELECT value_json FROM cms_settings WHERE key = 'certificate_template'")
    .get() as { value_json: string } | undefined;
  const tpl = tplRow ? JSON.parse(tplRow.value_json) : {};

  const verificationStatus = cert.status === 'Valid' ? 'VALID' : 'REVOKED';
  const allowPhoto =
    verificationStatus === 'VALID' &&
    Boolean(cert.photo_uuid) &&
    cert.photo_status === 'approved' &&
    Boolean(cert.public_display_allowed) &&
    tpl.showPhotoOnCert !== false;

  const brandRow = db
    .prepare("SELECT value_json FROM cms_settings WHERE key = 'official_branding'")
    .get() as { value_json: string } | undefined;
  const brand = mergeOfficialBranding(brandRow ? JSON.parse(brandRow.value_json) : {});

  res.json({
    verificationStatus,
    serial: cert.serial,
    qrToken: cert.qr_token,
    studentId: cert.student_id_code,
    studentName: cert.student_name,
    courseTitle: cert.course_title,
    duration: cert.duration,
    completionDate: cert.completion_date || cert.issue_date,
    issueDate: cert.issue_date,
    grade: cert.grade,
    status: cert.status,
    revokeReason: cert.revoke_reason,
    ceoLine:
      brand.ceoSignature?.nameText && brand.ceoSignature?.titleText
        ? `${brand.ceoSignature.nameText} · ${brand.ceoSignature.titleText}`
        : tpl.ceoSignatureLine || INSTITUTION_INFO.ceoSignatureLine,
    sealText:
      brand.ceoSignature?.sealText ||
      tpl.sealText ||
      'OFFICIAL SEAL · ONNOROKOM IT · BISHWANATH, SYLHET',
    photoUrl: allowPhoto ? `/api/public/photos/${String(cert.photo_uuid)}` : null,
  });
});

app.post('/api/public/appointments', rateLimit(15, 60_000), (req, res) => {
  const { name, phone, topic, apptDate, timeSlot } = req.body || {};
  const cleanPhone = normalizeMobile(phone);
  if (!name || cleanPhone.length < 10 || !topic) {
    res.status(400).json({ error: 'Name, mobile number, and topic are required.' });
    return;
  }
  const dateVal = String(apptDate || new Date().toISOString().slice(0, 10));
  const slotVal = String(timeSlot || '11:00 AM');
  const collision = db
    .prepare(
      "SELECT id FROM appointments WHERE appt_date = ? AND time_slot = ? AND status = 'Scheduled'",
    )
    .get(dateVal, slotVal);
  if (collision) {
    res.status(409).json({
      error: `Time slot ${slotVal} on ${dateVal} is already booked. Please choose another slot.`,
    });
    return;
  }
  const aptInfo = db.prepare(
    'INSERT INTO appointments (name, phone, topic, appt_date, time_slot) VALUES (?, ?, ?, ?, ?)',
  ).run(String(name).trim(), cleanPhone, String(topic).trim(), dateVal, slotVal);
  createSmartNotification({
    notifType: 'appointment_request',
    category: 'appointment',
    priority: 'Normal',
    targetRole: 'super_admin',
    title: `নতুন অ্যাপয়েন্টমেন্ট অনুরোধ: ${String(name).trim()}`,
    body: `${String(name).trim()} (${dateVal}, ${slotVal}) "${String(topic).trim()}" বিষয়ে ক্যাম্পাস কাউন্সেলিং অ্যাপয়েন্টমেন্ট বুক করেছেন।`,
    studentName: String(name).trim(),
    relatedEntityType: 'appointment',
    relatedEntityId: String(aptInfo.lastInsertRowid),
    actionTab: 'ops_admin',
    statusLabel: 'Scheduled',
    dedupeKey: `appt:${aptInfo.lastInsertRowid}`,
  });
  res.status(201).json({ ok: true, date: dateVal, timeSlot: slotVal });
});

app.post('/api/public/workshops/register', rateLimit(15, 60_000), (req, res) => {
  const { workshopId, name, phone } = req.body || {};
  const cleanPhone = normalizeMobile(phone);
  if (!workshopId || !name || cleanPhone.length < 10) {
    res.status(400).json({ error: 'Workshop, name, and mobile are required.' });
    return;
  }
  const workshop = db
    .prepare('SELECT id, seats FROM workshops WHERE id = ?')
    .get(String(workshopId)) as { id: string; seats: number } | undefined;
  if (!workshop) {
    res.status(404).json({ error: 'Selected workshop was not found.' });
    return;
  }
  if (Number(workshop.seats) <= 0) {
    res.status(409).json({ error: 'All seats for this workshop are currently full.' });
    return;
  }
  const seatUpdate = db
    .prepare('UPDATE workshops SET seats = seats - 1 WHERE id = ? AND seats > 0')
    .run(String(workshopId));
  if (seatUpdate.changes !== 1) {
    res.status(409).json({ error: 'All seats for this workshop are currently full.' });
    return;
  }
  const ticketCode = `OIT-WS-${Math.floor(1000 + Math.random() * 8999)}`;
  const wsReg = db.prepare(
    'INSERT INTO workshop_registrations (workshop_id, name, phone, ticket_code) VALUES (?, ?, ?, ?)',
  ).run(String(workshopId), String(name).trim(), cleanPhone, ticketCode);
  createSmartNotification({
    notifType: 'enrollment_request',
    category: 'enrollment',
    priority: 'Normal',
    targetRole: 'super_admin',
    title: `ওয়ার্কশপ নিবন্ধন: ${String(name).trim()} (${ticketCode})`,
    body: `${String(name).trim()} ওয়ার্কশপ (${String(workshopId)})-এ নিবন্ধন করেছেন (টিকেট: ${ticketCode})।`,
    studentName: String(name).trim(),
    relatedEntityType: 'workshop_registration',
    relatedEntityId: String(wsReg.lastInsertRowid),
    actionTab: 'ops_admin',
    statusLabel: 'Registered',
  });
  res.status(201).json({
    ok: true,
    ticketCode,
    seatsRemaining: Math.max(0, Number(workshop.seats) - 1),
  });
});

app.post('/api/public/support', rateLimit(15, 60_000), (req, res) => {
  const { name, phone, category, priority, subject } = req.body || {};
  const cleanPhone = normalizeMobile(phone);
  if (cleanPhone.length < 10 || !subject || String(subject).trim().length < 5) {
    res.status(400).json({ error: 'Valid mobile number and issue details are required.' });
    return;
  }
  const ticketCode = `TKT-${Math.floor(1000 + Math.random() * 8999)}`;
  const tktRes = db.prepare(
    `INSERT INTO support_tickets (ticket_code, name, phone, category, priority, subject)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    ticketCode,
    String(name || 'Visitor').trim(),
    cleanPhone,
    String(category || 'General'),
    String(priority || 'Normal'),
    String(subject).trim(),
  );
  createSmartNotification({
    notifType: 'support_ticket',
    category: 'support',
    priority: String(priority) === 'Urgent' || String(priority) === 'High' ? 'Urgent' : 'Important',
    targetRole: 'super_admin',
    title: `নতুন সাপোর্ট টিকেট / অভিযোগ: ${ticketCode}`,
    body: `${String(name || 'Visitor').trim()} [${String(category || 'General')}]: ${String(subject).trim()}`,
    studentName: String(name || 'Visitor').trim(),
    relatedEntityType: 'support_ticket',
    relatedEntityId: String(tktRes.lastInsertRowid),
    actionTab: 'ops_admin',
    statusLabel: 'Open',
    dedupeKey: `ticket:${ticketCode}`,
  });
  res.status(201).json({ ok: true, ticketCode });
});

// ---------------- AUTHENTICATION (Full Name + Mobile + Password — NO SMS OTP) ----------------
function getPrimarySuperAdmin() {
  return db
    .prepare(
      `SELECT id, full_name, mobile, password_hash, role, approval_status, student_id_code, created_at
       FROM users
       WHERE role = 'super_admin'
       ORDER BY id ASC LIMIT 1`,
    )
    .get() as
    | {
        id: number;
        full_name: string;
        mobile: string;
        password_hash: string;
        role: string;
        approval_status: string;
        student_id_code: string | null;
        created_at: string;
      }
    | undefined;
}

app.get('/api/auth/status', (_req, res) => {
  const admin = getPrimarySuperAdmin();
  res.json({
    adminSetupRequired: !admin || !admin.password_hash,
    adminName: admin?.full_name || ADMIN_ACCOUNT_DEFAULTS.fullName,
    adminMobile: admin?.mobile || ADMIN_ACCOUNT_DEFAULTS.mobile,
  });
});

app.post('/api/auth/setup-admin', rateLimit(10, 60_000), (req, res) => {
  const { fullName, mobile, password } = req.body || {};
  const cleanMobile = normalizeMobile(mobile);

  const admin = getPrimarySuperAdmin();

  if (!admin || admin.password_hash) {
    res.status(403).json({
      code: 'ADMIN_ALREADY_CONFIGURED',
      error: 'Initial Super Admin password is already configured. Please log in with your password.',
    });
    return;
  }

  if (
    normalizeName(fullName) !== normalizeName(admin.full_name) ||
    cleanMobile !== normalizeMobile(admin.mobile)
  ) {
    res.status(400).json({
      code: 'ADMIN_IDENTITY_MISMATCH',
      error: `Admin identity must match ${admin.full_name} and mobile ${admin.mobile}.`,
    });
    return;
  }

  if (typeof password !== 'string' || password.length < 8) {
    res.status(400).json({
      code: 'WEAK_ADMIN_PASSWORD',
      error: 'Admin password must be at least 8 characters long.',
    });
    return;
  }

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
    hashPassword(password),
    admin.id,
  );

  writeAuditLog({
    actorId: admin.id,
    actorName: admin.full_name,
    actorRole: 'super_admin',
    action: 'ADMIN_INITIAL_SETUP',
    targetType: 'user',
    targetId: String(admin.id),
    details: 'Super Admin credential claimed securely via one-time bootstrap.',
  });

  createSmartNotification({
    notifType: 'system_security',
    category: 'system',
    priority: 'Important',
    targetRole: 'super_admin',
    targetUserId: admin.id,
    title: 'সুপার অ্যাডমিন পাসওয়ার্ড সেটআপ সম্পন্ন',
    body: `${admin.full_name} (${admin.mobile}) অ্যাকাউন্টের প্রাথমিক নিরাপত্তা পাসওয়ার্ড সেট করা হয়েছে।`,
    relatedEntityType: 'user',
    relatedEntityId: String(admin.id),
    actionTab: 'users',
    statusLabel: 'Configured',
  });

  const token = createSession(admin.id);
  setSessionCookie(req, res, token);
  res.json({
    token,
    user: {
      id: admin.id,
      fullName: admin.full_name,
      mobile: admin.mobile,
      role: 'super_admin',
      approvalStatus: 'approved',
      profileCompleted: true,
      studentIdCode: admin.student_id_code || ADMIN_ACCOUNT_DEFAULTS.studentIdCode,
    },
  });
});

app.post('/api/auth/register', rateLimit(10, 60_000), (req, res) => {
  const { fullName, mobile, password, role } = req.body || {};
  const cleanMobile = normalizeMobile(mobile);
  const safeRole = role === 'teacher' ? 'teacher' : 'trainee';

  if (
    typeof fullName !== 'string' ||
    fullName.trim().length < 2 ||
    cleanMobile.length < 10 ||
    typeof password !== 'string' ||
    password.length < 6
  ) {
    res.status(400).json({
      code: 'INVALID_REGISTRATION_INPUT',
      error: 'Full Name, valid Mobile Number, and Password (min 6 chars) are required.',
    });
    return;
  }

  const exists = db.prepare('SELECT id FROM users WHERE mobile = ?').get(cleanMobile);
  if (exists) {
    res.status(409).json({
      code: 'DUPLICATE_MOBILE',
      error: 'An account with this mobile number already exists.',
    });
    return;
  }

  const codePrefix = safeRole === 'teacher' ? 'OIT-TCH' : 'OIT-STU';
  const idCode = `${codePrefix}-${Math.floor(26000 + Math.random() * 999)}`;
  const result = db
    .prepare(
      `INSERT INTO users (full_name, mobile, password_hash, role, approval_status, profile_completed, student_id_code)
       VALUES (?, ?, ?, ?, 'pending', 1, ?)`,
    )
    .run(fullName.trim(), cleanMobile, hashPassword(password), safeRole, idCode);

  const userId = Number(result.lastInsertRowid);
  writeAuditLog({
    actorId: userId,
    actorName: fullName.trim(),
    actorRole: safeRole,
    action: 'USER_REGISTERED',
    targetType: 'user',
    targetId: String(userId),
    details: `Pending Admin approval (${safeRole})`,
  });

  createSmartNotification({
    notifType: 'student_account_activity',
    category: 'student',
    priority: 'Important',
    targetRole: 'super_admin',
    title: `নতুন অ্যাকাউন্ট নিবন্ধন (${safeRole === 'teacher' ? 'প্রশিক্ষক' : 'শিক্ষার্থী'}): ${fullName.trim()}`,
    body: `${fullName.trim()} (${idCode}) নতুন পোর্টাল অ্যাকাউন্ট নিবন্ধন করেছেন এবং অ্যাডমিন অনুমোদনের অপেক্ষায় আছেন।`,
    studentUserId: safeRole === 'trainee' ? userId : null,
    studentName: fullName.trim(),
    studentIdCode: idCode,
    relatedEntityType: 'user',
    relatedEntityId: String(userId),
    actionTab: 'users',
    statusLabel: 'Pending Approval',
    dedupeKey: `user_reg:${userId}`,
  });

  const token = createSession(userId);
  setSessionCookie(req, res, token);
  res.status(201).json({
    token,
    user: {
      id: userId,
      fullName: fullName.trim(),
      mobile: cleanMobile,
      role: safeRole,
      approvalStatus: 'pending',
      profileCompleted: true,
      studentIdCode: idCode,
    },
  });
});

app.post('/api/auth/login', rateLimit(20, 60_000), (req, res) => {
  const { fullName, mobile, password } = req.body || {};
  const cleanMobile = normalizeMobile(mobile);
  const cleanName = normalizeName(fullName);

  if (!cleanName || !cleanMobile || typeof password !== 'string' || !password) {
    res.status(400).json({
      code: 'MISSING_LOGIN_FIELDS',
      error: 'Full Name, Mobile Number, and Password are all required.',
    });
    return;
  }

  const user = db
    .prepare('SELECT * FROM users WHERE mobile = ?')
    .get(cleanMobile) as
    | {
        id: number;
        full_name: string;
        mobile: string;
        password_hash: string;
        role: 'super_admin' | 'teacher' | 'trainee' | 'guardian' | 'staff';
        approval_status: 'pending' | 'approved' | 'suspended' | 'rejected';
        profile_completed: number;
        student_id_code: string | null;
        failed_attempts: number;
        locked_until: number | null;
      }
    | undefined;

  if (!user) {
    res.status(401).json({ code: 'INVALID_CREDENTIALS', error: 'Invalid credentials.' });
    return;
  }

  if (user.locked_until && user.locked_until > Date.now()) {
    res.status(423).json({
      code: 'ACCOUNT_LOCKED',
      error: 'Account temporarily locked due to multiple failed login attempts. Try again later.',
    });
    return;
  }

  if (!user.password_hash) {
    res.status(403).json({
      code: 'ADMIN_SETUP_REQUIRED',
      error: 'Admin initial password is not yet configured. Complete first-time Admin setup.',
    });
    return;
  }

  const nameMatches = normalizeName(user.full_name) === cleanName;
  const passMatches = verifyPassword(password, user.password_hash);

  if (!nameMatches || !passMatches) {
    const nextFailed = user.failed_attempts + 1;
    const lockUntil = nextFailed >= 5 ? Date.now() + 10 * 60_000 : null;
    db.prepare('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?').run(
      nextFailed,
      lockUntil,
      user.id,
    );
    writeAuditLog({
      actorId: user.id,
      actorName: user.full_name,
      actorRole: user.role,
      action: 'LOGIN_FAILED',
      targetType: 'user',
      targetId: String(user.id),
      details: `Attempt #${nextFailed}`,
    });
    if (nextFailed >= 3 || lockUntil) {
      createSmartNotification({
        notifType: 'system_security',
        category: 'system',
        priority: lockUntil ? 'Urgent' : 'Important',
        targetRole: 'super_admin',
        title: lockUntil
          ? `নিরাপত্তা সতর্কতা: অ্যাকাউন্ট লক (${user.full_name})`
          : `ব্যর্থ লগইন চেষ্টা (#${nextFailed}): ${user.full_name}`,
        body: lockUntil
          ? `${user.full_name} (${user.role}) অ্যাকাউন্টে ৫ বার ভুল লগইন চেষ্টার কারণে ১০ মিনিটের জন্য লক করা হয়েছে।`
          : `${user.full_name} (${user.role}) অ্যাকাউন্টে একাধিক ভুল লগইন চেষ্টা (#${nextFailed}) শনাক্ত হয়েছে।`,
        relatedEntityType: 'user',
        relatedEntityId: String(user.id),
        actionTab: 'users',
        statusLabel: lockUntil ? 'Locked' : `Failed #${nextFailed}`,
        dedupeKey: `login_sec:${user.id}:${lockUntil ? 'locked' : nextFailed}`,
        dedupeWindowMinutes: 10,
      });
    }
    res.status(401).json({
      code: 'INVALID_CREDENTIALS',
      error: 'Full Name, Mobile Number, or Password did not match.',
    });
    return;
  }

  if (user.approval_status === 'suspended' || user.approval_status === 'rejected') {
    res.status(403).json({
      code: 'ACCOUNT_SUSPENDED',
      error: 'This account is suspended or rejected.',
    });
    return;
  }

  db.prepare('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?').run(
    user.id,
  );
  const token = createSession(user.id);
  setSessionCookie(req, res, token);
  writeAuditLog({
    actorId: user.id,
    actorName: user.full_name,
    actorRole: user.role,
    action: 'LOGIN_SUCCESS',
    targetType: 'user',
    targetId: String(user.id),
  });

  res.json({
    token,
    user: {
      id: user.id,
      fullName: user.full_name,
      mobile: user.mobile,
      role: user.role,
      approvalStatus: user.approval_status,
      profileCompleted: Boolean(user.profile_completed),
      studentIdCode: user.student_id_code,
    },
  });
});

app.get('/api/auth/session', (req, res) => {
  const { token } = extractRequestToken(req);
  const user = getUserByToken(token);
  if (!user || user.approvalStatus === 'suspended' || user.approvalStatus === 'rejected') {
    res.json({ authenticated: false, user: null });
    return;
  }
  res.json({ authenticated: true, user });
});

app.post('/api/auth/logout', (req, res) => {
  const { token } = extractRequestToken(req);
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'super_admin') {
    res.status(403).json({
      code: 'OTP_REQUIRED',
      error:
        'Super Admin password changes require 6-digit OTP verification in Users -> Admin Account & Security.',
    });
    return;
  }
  const { currentPassword, newPassword } = req.body || {};
  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters.' });
    return;
  }
  const user = db
    .prepare('SELECT id, password_hash FROM users WHERE id = ?')
    .get(req.user!.id) as { id: number; password_hash: string };
  if (!verifyPassword(String(currentPassword || ''), user.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
    hashPassword(newPassword),
    user.id,
  );
  const currentTok = extractRequestToken(req).token;
  if (currentTok) {
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(
      user.id,
      hashToken(currentTok),
    );
  }
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'PASSWORD_CHANGED',
    targetType: 'user',
    targetId: String(req.user!.id),
  });
  res.json({ ok: true });
});

app.post('/api/auth/forgot-password', rateLimit(10, 60_000), (req, res) => {
  const { fullName, mobile, reason } = req.body || {};
  const cleanName = normalizeName(fullName);
  const cleanMobile = normalizeMobile(mobile);

  if (cleanName.length < 2 || cleanMobile.length < 10) {
    res.status(400).json({
      code: 'INVALID_FORGOT_INPUT',
      error: 'Full Name and valid Mobile Number are required.',
    });
    return;
  }

  const user = db
    .prepare('SELECT id, full_name, mobile, role FROM users WHERE mobile = ?')
    .get(cleanMobile) as
    | { id: number; full_name: string; mobile: string; role: string }
    | undefined;

  if (user && user.role === 'super_admin' && normalizeName(user.full_name) === cleanName) {
    res.status(403).json({
      code: 'ADMIN_RECOVERY_RESTRICTED',
      error:
        'Super Admin recovery is protected and cannot be submitted via the public form. Update ADMIN_INITIAL_PASSWORD in server environment secrets or use Change Password inside the Admin Dashboard.',
    });
    return;
  }

  if (user && normalizeName(user.full_name) === cleanName) {
    db.prepare(`
      INSERT INTO password_reset_requests (user_id, full_name, mobile, reason, status)
      VALUES (?, ?, ?, ?, 'pending')
    `).run(user.id, user.full_name, user.mobile, String(reason || '').trim());

    createSmartNotification({
      notifType: 'system_security',
      category: 'system',
      priority: 'Important',
      targetRole: 'super_admin',
      title: `পাসওয়ার্ড রিসেট অনুরোধ: ${user.full_name}`,
      body: `${user.full_name} (${user.mobile}) পোর্টাল পাসওয়ার্ড রিসেটের অনুরোধ করেছেন।`,
      studentUserId: user.role === 'trainee' ? user.id : null,
      studentName: user.full_name,
      relatedEntityType: 'user',
      relatedEntityId: String(user.id),
      actionTab: 'users',
      statusLabel: 'Pending Reset',
    });

    writeAuditLog({
      actorId: user.id,
      actorName: user.full_name,
      actorRole: user.role,
      action: 'PASSWORD_RESET_REQUESTED',
      targetType: 'user',
      targetId: String(user.id),
    });
  }

  const currentAdmin = getPrimarySuperAdmin();
  res.json({
    ok: true,
    message:
      `If your Full Name and Mobile Number match a registered Teacher or Trainee account, your password reset request has been sent to Super Admin (${currentAdmin?.full_name || ADMIN_ACCOUNT_DEFAULTS.fullName}). Contact ${INSTITUTION_INFO.publicPhone} to receive your one-time recovery code (no SMS OTP).`,
  });
});

app.post('/api/auth/reset-password', rateLimit(10, 60_000), (req, res) => {
  const { fullName, mobile, recoveryCode, newPassword } = req.body || {};
  const cleanName = normalizeName(fullName);
  const cleanMobile = normalizeMobile(mobile);
  const cleanCode = String(recoveryCode || '').trim().toUpperCase();

  if (!cleanName || cleanMobile.length < 10 || !cleanCode || typeof newPassword !== 'string' || newPassword.length < 6) {
    res.status(400).json({
      code: 'INVALID_RESET_INPUT',
      error: 'Full Name, Mobile Number, Recovery Code, and New Password (min 6 chars) are required.',
    });
    return;
  }

  const user = db
    .prepare('SELECT id, full_name, mobile, role FROM users WHERE mobile = ?')
    .get(cleanMobile) as { id: number; full_name: string; mobile: string; role: string } | undefined;

  if (!user || user.role === 'super_admin' || normalizeName(user.full_name) !== cleanName) {
    res.status(400).json({
      code: 'INVALID_RECOVERY_CODE',
      error: 'Invalid account details or recovery code.',
    });
    return;
  }

  const resetReq = db
    .prepare(
      `SELECT id, recovery_code_hash, expires_at
       FROM password_reset_requests
       WHERE user_id = ? AND status = 'code_issued'
       ORDER BY id DESC LIMIT 1`,
    )
    .get(user.id) as { id: number; recovery_code_hash: string; expires_at: number | null } | undefined;

  if (
    !resetReq ||
    !resetReq.expires_at ||
    resetReq.expires_at < Date.now() ||
    !verifyPassword(cleanCode, resetReq.recovery_code_hash)
  ) {
    res.status(400).json({
      code: 'INVALID_RECOVERY_CODE',
      error: 'Recovery code is invalid or expired. Request a new code from Super Admin.',
    });
    return;
  }

  db.prepare('UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = NULL WHERE id = ?').run(
    hashPassword(newPassword),
    user.id,
  );
  db.prepare("UPDATE password_reset_requests SET status = 'completed' WHERE id = ?").run(resetReq.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);

  writeAuditLog({
    actorId: user.id,
    actorName: user.full_name,
    actorRole: user.role,
    action: 'PASSWORD_RESET_COMPLETED',
    targetType: 'user',
    targetId: String(user.id),
  });

  res.json({ ok: true, message: 'Password updated successfully. You may now log in with your new password.' });
});

app.get('/api/admin/password-resets', requireAuth, requireRole('super_admin'), (_req, res) => {
  const requests = db
    .prepare(
      `SELECT id, user_id, full_name, mobile, reason, status, expires_at, created_at
       FROM password_reset_requests
       ORDER BY id DESC LIMIT 30`,
    )
    .all();
  res.json({ requests });
});

app.post('/api/admin/password-resets/:id/issue', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const reqId = Number(req.params.id);
  const row = db
    .prepare('SELECT id, user_id, full_name FROM password_reset_requests WHERE id = ?')
    .get(reqId) as { id: number; user_id: number; full_name: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Password reset request not found.' });
    return;
  }
  const code = `OIT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const expiresAt = Date.now() + 30 * 60_000;
  db.prepare(
    "UPDATE password_reset_requests SET recovery_code_hash = ?, expires_at = ?, status = 'code_issued' WHERE id = ?",
  ).run(hashPassword(code), expiresAt, row.id);

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'RECOVERY_CODE_ISSUED',
    targetType: 'password_reset_request',
    targetId: String(row.id),
    details: `Issued for ${row.full_name} (30m expiry)`,
  });

  res.json({ ok: true, recoveryCode: code, expiresAt });
});

// ---------------- SUPER ADMIN ACCOUNT IDENTITY & SECURITY SETTINGS (OTP-VERIFIED) ----------------
app.get('/api/admin/account', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const row = db
    .prepare(
      'SELECT id, full_name, mobile, role, student_id_code, password_hash, created_at FROM users WHERE id = ?',
    )
    .get(req.user!.id) as
    | {
        id: number;
        full_name: string;
        mobile: string;
        role: string;
        student_id_code: string | null;
        password_hash: string;
        created_at: string;
      }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Super Admin account not found.' });
    return;
  }
  res.json({
    account: {
      id: row.id,
      fullName: row.full_name,
      mobile: row.mobile,
      role: row.role,
      studentIdCode: row.student_id_code || ADMIN_ACCOUNT_DEFAULTS.studentIdCode,
      passwordConfigured: Boolean(row.password_hash),
      createdAt: row.created_at,
    },
  });
});

app.post(
  '/api/admin/account/request-otp',
  requireAuth,
  requireRole('super_admin'),
  rateLimit(10, 60_000),
  (req: AuthenticatedRequest, res) => {
    const purpose =
      req.body?.purpose === 'change_password' ? 'change_password' : 'update_identity';
    const rawTarget = req.body?.targetMobile ? normalizeMobile(req.body.targetMobile) : req.user!.mobile;
    if (!/^(01[3-9]\d{8}|\d{10,13})$/.test(rawTarget)) {
      res.status(400).json({ error: 'Valid Bangladesh mobile number is required for OTP verification.' });
      return;
    }

    const code = String(crypto.randomInt(100000, 999999));
    const expiresAt = Date.now() + 10 * 60_000;
    const ins = db
      .prepare(
        `INSERT INTO account_verification_challenges (user_id, purpose, target_mobile, otp_hash, expires_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(req.user!.id, purpose, rawTarget, hashPassword(code), expiresAt);

    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'ADMIN_OTP_CHALLENGE_CREATED',
      targetType: 'account_verification_challenge',
      targetId: String(ins.lastInsertRowid),
      details: `Purpose: ${purpose} (${rawTarget.slice(0, 3)}****${rawTarget.slice(-3)})`,
    });

    const maskedMobile = `${rawTarget.slice(0, 3)}****${rawTarget.slice(-4)}`;
    res.status(201).json({
      ok: true,
      challengeId: Number(ins.lastInsertRowid),
      purpose,
      maskedMobile,
      expiresAt,
      verificationCode: code,
    });
  },
);

app.post(
  '/api/admin/account/verify-otp',
  requireAuth,
  requireRole('super_admin'),
  rateLimit(15, 60_000),
  (req: AuthenticatedRequest, res) => {
    const challengeId = Number(req.body?.challengeId);
    const otpCode = String(req.body?.otpCode || '').trim();
    if (!challengeId || !otpCode) {
      res.status(400).json({ error: 'Challenge ID and 6-digit verification code are required.' });
      return;
    }
    const ch = db
      .prepare('SELECT * FROM account_verification_challenges WHERE id = ? AND user_id = ?')
      .get(challengeId, req.user!.id) as
      | {
          id: number;
          otp_hash: string;
          attempt_count: number;
          max_attempts: number;
          expires_at: number;
          verified_at: string;
          used_at: string;
        }
      | undefined;

    if (!ch || ch.used_at) {
      res.status(404).json({ error: 'Verification challenge not found or already used.' });
      return;
    }
    if (ch.expires_at < Date.now()) {
      res.status(400).json({ error: 'Verification code expired. Request a new code.' });
      return;
    }
    if (ch.attempt_count >= ch.max_attempts) {
      res.status(429).json({ error: 'Maximum OTP attempts reached. Request a new verification code.' });
      return;
    }
    if (!verifyPassword(otpCode, ch.otp_hash)) {
      db.prepare('UPDATE account_verification_challenges SET attempt_count = attempt_count + 1 WHERE id = ?').run(
        ch.id,
      );
      res.status(401).json({ error: 'Invalid 6-digit verification code.' });
      return;
    }

    db.prepare("UPDATE account_verification_challenges SET verified_at = datetime('now') WHERE id = ?").run(
      ch.id,
    );
    res.json({ ok: true, verified: true, challengeId: ch.id });
  },
);

app.put(
  '/api/admin/account/identity',
  requireAuth,
  requireRole('super_admin'),
  rateLimit(10, 60_000),
  (req: AuthenticatedRequest, res) => {
    const { fullName, mobile, currentPassword, challengeId, otpCode } = req.body || {};
    const cleanName = String(fullName || '').trim();
    const cleanMobile = normalizeMobile(mobile);

    if (cleanName.length < 3) {
      res.status(400).json({ error: 'Admin display name must be at least 3 characters.' });
      return;
    }
    if (!/^(01[3-9]\d{8}|\d{10,13})$/.test(cleanMobile)) {
      res.status(400).json({ error: 'Enter a valid 11-digit Bangladesh mobile number (01XXXXXXXXX).' });
      return;
    }

    const adminRow = db
      .prepare('SELECT id, full_name, mobile, password_hash, student_id_code FROM users WHERE id = ?')
      .get(req.user!.id) as
      | { id: number; full_name: string; mobile: string; password_hash: string; student_id_code: string | null }
      | undefined;

    if (!adminRow) {
      res.status(404).json({ error: 'Admin account not found.' });
      return;
    }

    if (adminRow.password_hash && !verifyPassword(String(currentPassword || ''), adminRow.password_hash)) {
      res.status(401).json({ error: 'Current password verification failed.' });
      return;
    }

    const dup = db
      .prepare('SELECT id FROM users WHERE mobile = ? AND id != ?')
      .get(cleanMobile, adminRow.id);
    if (dup) {
      res.status(409).json({ error: 'This mobile number is already assigned to another user account.' });
      return;
    }

    const mobileChanged = cleanMobile !== adminRow.mobile;
    if (mobileChanged || challengeId) {
      const ch = db
        .prepare(
          `SELECT * FROM account_verification_challenges
           WHERE id = ? AND user_id = ? AND purpose = 'update_identity'`,
        )
        .get(Number(challengeId || 0), adminRow.id) as
        | {
            id: number;
            target_mobile: string;
            otp_hash: string;
            attempt_count: number;
            max_attempts: number;
            expires_at: number;
            verified_at: string;
            used_at: string;
          }
        | undefined;

      if (!ch || ch.used_at || ch.expires_at < Date.now()) {
        res.status(400).json({
          error: 'OTP verification required before changing Super Admin mobile number.',
        });
        return;
      }
      if (ch.target_mobile !== cleanMobile) {
        res.status(400).json({ error: 'Verified mobile number does not match requested mobile number.' });
        return;
      }
      if (!ch.verified_at) {
        if (ch.attempt_count >= ch.max_attempts || !verifyPassword(String(otpCode || '').trim(), ch.otp_hash)) {
          db.prepare('UPDATE account_verification_challenges SET attempt_count = attempt_count + 1 WHERE id = ?').run(
            ch.id,
          );
          res.status(401).json({ error: 'Invalid or unverified 6-digit OTP code.' });
          return;
        }
      }
      db.prepare("UPDATE account_verification_challenges SET verified_at = COALESCE(NULLIF(verified_at,''), datetime('now')), used_at = datetime('now') WHERE id = ?").run(
        ch.id,
      );
    }

    db.prepare('UPDATE users SET full_name = ?, mobile = ? WHERE id = ?').run(
      cleanName,
      cleanMobile,
      adminRow.id,
    );

    writeAuditLog({
      actorId: adminRow.id,
      actorName: cleanName,
      actorRole: 'super_admin',
      action: 'ADMIN_IDENTITY_UPDATED',
      targetType: 'user',
      targetId: String(adminRow.id),
      details: `Updated identity from ${adminRow.full_name} (${adminRow.mobile}) to ${cleanName} (${cleanMobile}). CEO document signature preserved.`,
    });

    createSmartNotification({
      notifType: 'system_security',
      category: 'system',
      priority: 'Important',
      targetRole: 'super_admin',
      targetUserId: adminRow.id,
      title: `অ্যাডমিন অ্যাকাউন্ট তথ্য আপডেট: ${cleanName}`,
      body: `সুপার অ্যাডমিন প্রোফাইল আপডেট হয়েছে: নাম ${cleanName}, মোবাইল ${cleanMobile}। অফিসিয়াল সিইও স্বাক্ষর অপরিবর্তিত রয়েছে।`,
      relatedEntityType: 'user',
      relatedEntityId: String(adminRow.id),
      actionTab: 'users',
      statusLabel: 'Updated',
    });

    res.json({
      ok: true,
      user: {
        id: adminRow.id,
        fullName: cleanName,
        mobile: cleanMobile,
        role: 'super_admin',
        approvalStatus: 'approved',
        profileCompleted: true,
        studentIdCode: adminRow.student_id_code || ADMIN_ACCOUNT_DEFAULTS.studentIdCode,
      },
    });
  },
);

app.post(
  '/api/admin/account/password',
  requireAuth,
  requireRole('super_admin'),
  rateLimit(10, 60_000),
  (req: AuthenticatedRequest, res) => {
    const { currentPassword, newPassword, challengeId, otpCode } = req.body || {};
    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      res.status(400).json({ error: 'New Super Admin password must be at least 8 characters long.' });
      return;
    }

    const adminRow = db
      .prepare('SELECT id, full_name, password_hash FROM users WHERE id = ?')
      .get(req.user!.id) as { id: number; full_name: string; password_hash: string } | undefined;
    if (!adminRow) {
      res.status(404).json({ error: 'Admin account not found.' });
      return;
    }

    if (adminRow.password_hash && !verifyPassword(String(currentPassword || ''), adminRow.password_hash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const ch = db
      .prepare(
        `SELECT * FROM account_verification_challenges
         WHERE id = ? AND user_id = ? AND purpose = 'change_password'`,
      )
      .get(Number(challengeId || 0), adminRow.id) as
      | {
          id: number;
          otp_hash: string;
          attempt_count: number;
          max_attempts: number;
          expires_at: number;
          verified_at: string;
          used_at: string;
        }
      | undefined;

    if (!ch || ch.used_at || ch.expires_at < Date.now()) {
      res.status(400).json({ error: 'OTP confirmation is required to update Super Admin password.' });
      return;
    }
    if (!ch.verified_at) {
      if (ch.attempt_count >= ch.max_attempts || !verifyPassword(String(otpCode || '').trim(), ch.otp_hash)) {
        db.prepare('UPDATE account_verification_challenges SET attempt_count = attempt_count + 1 WHERE id = ?').run(
          ch.id,
        );
        res.status(401).json({ error: 'Invalid or expired 6-digit OTP verification code.' });
        return;
      }
    }

    db.prepare("UPDATE account_verification_challenges SET verified_at = COALESCE(NULLIF(verified_at,''), datetime('now')), used_at = datetime('now') WHERE id = ?").run(
      ch.id,
    );
    db.prepare('UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = NULL WHERE id = ?').run(
      hashPassword(newPassword),
      adminRow.id,
    );
    const currentAdminTok = extractRequestToken(req).token;
    if (currentAdminTok) {
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(
        adminRow.id,
        hashToken(currentAdminTok),
      );
    }

    writeAuditLog({
      actorId: adminRow.id,
      actorName: adminRow.full_name,
      actorRole: 'super_admin',
      action: 'ADMIN_PASSWORD_UPDATED',
      targetType: 'user',
      targetId: String(adminRow.id),
      details: 'Super Admin password updated securely with OTP confirmation.',
    });

    createSmartNotification({
      notifType: 'system_security',
      category: 'system',
      priority: 'Urgent',
      targetRole: 'super_admin',
      targetUserId: adminRow.id,
      title: 'সুপার অ্যাডমিন পাসওয়ার্ড পরিবর্তিত হয়েছে',
      body: `${adminRow.full_name} অ্যাকাউন্টের পাসওয়ার্ড OTP যাচাইকরণের মাধ্যমে নিরাপদভাবে হালনাগাদ করা হয়েছে।`,
      relatedEntityType: 'user',
      relatedEntityId: String(adminRow.id),
      actionTab: 'users',
      statusLabel: 'Password Updated',
    });

    res.json({ ok: true });
  },
);

// ---------------- ADMIN OVERVIEW, CMS & SETTINGS ----------------
app.get('/api/admin/overview', requireAuth, requireRole('super_admin'), (_req, res) => {
  const studentsCount = (
    db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'trainee'").get() as { c: number }
  ).c;
  const teachersCount = (
    db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'teacher'").get() as { c: number }
  ).c;
  const pendingUsers = (
    db.prepare("SELECT COUNT(*) as c FROM users WHERE approval_status = 'pending'").get() as {
      c: number;
    }
  ).c;
  const coursesCount = (
    db.prepare("SELECT COUNT(*) as c FROM courses WHERE status = 'active'").get() as { c: number }
  ).c;
  const batchesCount = (
    db.prepare("SELECT COUNT(*) as c FROM batches WHERE status != 'cancelled'").get() as {
      c: number;
    }
  ).c;
  const pendingAdmissions = (
    db
      .prepare(
        "SELECT COUNT(*) as c FROM admissions WHERE status IN ('Pending', 'Under Review')",
      )
      .get() as { c: number }
  ).c;
  const revenue = (
    db
      .prepare(
        "SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE status = 'verified'",
      )
      .get() as { total: number }
  ).total;
  const totalDue = (
    db.prepare('SELECT COALESCE(SUM(due_amount), 0) as total FROM enrollments').get() as {
      total: number;
    }
  ).total;
  const totalExpenses = (
    db.prepare('SELECT COALESCE(SUM(amount), 0) as total FROM expenses').get() as { total: number }
  ).total;
  const openTickets = (
    db.prepare("SELECT COUNT(*) as c FROM support_tickets WHERE status != 'Resolved'").get() as {
      c: number;
    }
  ).c;
  const leadsCount = (db.prepare('SELECT COUNT(*) as c FROM crm_leads').get() as { c: number }).c;
  const certsCount = (
    db.prepare("SELECT COUNT(*) as c FROM certificates WHERE status = 'Valid'").get() as {
      c: number;
    }
  ).c;

  const settingsRow = db
    .prepare("SELECT value_json FROM cms_settings WHERE key = 'system_settings'")
    .get() as { value_json: string } | undefined;

  res.json({
    kpis: {
      studentsCount,
      teachersCount,
      pendingUsers,
      coursesCount,
      batchesCount,
      pendingAdmissions,
      revenue,
      totalDue,
      totalExpenses,
      netProfit: revenue - totalExpenses,
      openTickets,
      leadsCount,
      certsCount,
    },
    systemSettings: settingsRow ? JSON.parse(settingsRow.value_json) : {},
  });
});

app.put('/api/admin/cms', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const cmsPayload = req.body;
  if (!cmsPayload || typeof cmsPayload !== 'object') {
    res.status(400).json({ error: 'Invalid CMS payload.' });
    return;
  }
  db.prepare(
    `INSERT INTO cms_settings (key, value_json, updated_at)
     VALUES ('cms_config', ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
  ).run(JSON.stringify(cmsPayload));
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'CMS_UPDATED',
    targetType: 'cms_config',
    targetId: 'cms_config',
  });
  res.json({ ok: true, cms: cmsPayload });
});

app.get('/api/admin/branding', requireAuth, requireRole('super_admin'), (_req, res) => {
  const row = db
    .prepare("SELECT value_json FROM cms_settings WHERE key = 'official_branding'")
    .get() as { value_json: string } | undefined;
  const officialBranding = mergeOfficialBranding(row ? JSON.parse(row.value_json) : {});
  const brandingAuditLogs = db
    .prepare(
      `SELECT id, actor_name, actor_role, action, target_type, details, created_at
       FROM audit_logs
       WHERE target_type IN ('official_branding', 'templates', 'cms_config')
       ORDER BY id DESC LIMIT 30`,
    )
    .all();
  res.json({ officialBranding, auditLogs: brandingAuditLogs });
});

app.put('/api/admin/branding', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const payload = req.body;
  if (!payload || typeof payload !== 'object') {
    res.status(400).json({ error: 'Invalid official branding payload.' });
    return;
  }

  const isValidOptionalHttpUrl = (val: unknown) => {
    const s = String(val ?? '').trim();
    if (!s) return true;
    return /^https?:\/\/[^\s]+$/i.test(s);
  };

  const isValidOptionalImageDataUrl = (val: unknown) => {
    const s = String(val ?? '').trim();
    if (!s) return true;
    if (s.length > 2_000_000) return false;
    return /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(s);
  };

  const merged = mergeOfficialBranding(payload);

  if (
    !isValidOptionalHttpUrl(merged.websiteUrl) ||
    !isValidOptionalHttpUrl(merged.socialLinks.whatsappUrl) ||
    !isValidOptionalHttpUrl(merged.socialLinks.facebookUrl) ||
    !isValidOptionalHttpUrl(merged.socialLinks.tiktokUrl) ||
    !isValidOptionalHttpUrl(merged.socialLinks.websiteUrl)
  ) {
    res.status(400).json({
      error: 'All configured Social & Website URLs must start with https:// or http:// (or remain blank for automatic website URL).',
    });
    return;
  }

  if (
    !isValidOptionalImageDataUrl(merged.ceoSignature.signatureImageDataUrl) ||
    !isValidOptionalImageDataUrl(merged.ceoSignature.sealImageDataUrl) ||
    !isValidOptionalImageDataUrl(merged.watermark.logoImageDataUrl)
  ) {
    res.status(400).json({
      error: 'Signature, Seal, and Watermark Logo images must be valid PNG, JPEG, WebP, or SVG files under 1.5 MB.',
    });
    return;
  }

  db.prepare(
    `INSERT INTO cms_settings (key, value_json, updated_at)
     VALUES ('official_branding', ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
  ).run(JSON.stringify(merged));

  // Keep legacy certificate_template signature & seal synced for backward compatibility
  const certRow = db
    .prepare("SELECT value_json FROM cms_settings WHERE key = 'certificate_template'")
    .get() as { value_json: string } | undefined;
  if (certRow) {
    try {
      const certTpl = JSON.parse(certRow.value_json);
      certTpl.ceoSignatureLine = `${merged.ceoSignature.nameText} · ${merged.ceoSignature.titleText}`;
      certTpl.sealText = merged.ceoSignature.sealText;
      db.prepare("UPDATE cms_settings SET value_json = ?, updated_at = datetime('now') WHERE key = 'certificate_template'").run(
        JSON.stringify(certTpl),
      );
    } catch {
      // Ignore malformed JSON
    }
  }

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'OFFICIAL_BRANDING_UPDATED',
    targetType: 'official_branding',
    targetId: 'official_branding',
    details: `Signature: ${merged.ceoSignature.nameText} (${merged.ceoSignature.titleText}), Font: ${merged.ceoSignature.fontFamily.split(',')[0]}, Seal: ${merged.ceoSignature.showSeal ? 'ON' : 'OFF'}, ID Layout: ${merged.idCardLayout.layoutStyle}, Watermark: ${merged.watermark.enabled ? 'ON' : 'OFF'} (${Math.round(merged.watermark.opacity * 100)}% · ${Math.round(merged.watermark.sizeScale * 100)}% · ${merged.watermark.position})`,
  });

  const brandingAuditLogs = db
    .prepare(
      `SELECT id, actor_name, actor_role, action, target_type, details, created_at
       FROM audit_logs
       WHERE target_type IN ('official_branding', 'templates', 'cms_config')
       ORDER BY id DESC LIMIT 30`,
    )
    .all();

  res.json({ ok: true, officialBranding: merged, auditLogs: brandingAuditLogs });
});

app.put('/api/admin/settings', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const incoming = req.body;
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
    res.status(400).json({ error: 'Invalid settings payload.' });
    return;
  }
  const prevRow = db
    .prepare("SELECT value_json FROM cms_settings WHERE key = 'system_settings'")
    .get() as { value_json: string } | undefined;
  const prevSettings = prevRow ? (JSON.parse(prevRow.value_json) as Record<string, unknown>) : {};
  const mergedSettings = { ...prevSettings, ...incoming };
  const changedKeys = Object.keys(incoming).filter(
    (k) => JSON.stringify(prevSettings[k]) !== JSON.stringify(mergedSettings[k]),
  );

  db.prepare(
    `INSERT INTO cms_settings (key, value_json, updated_at)
     VALUES ('system_settings', ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
  ).run(JSON.stringify(mergedSettings));
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'SYSTEM_SETTINGS_UPDATED',
    targetType: 'settings',
    targetId: 'system_settings',
    details: changedKeys.length > 0 ? `Updated keys: ${changedKeys.join(', ')}` : 'Saved settings',
  });
  res.json({ ok: true, systemSettings: mergedSettings });
});

app.put('/api/admin/cms/faqs', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const { faqs } = req.body || {};
  if (!Array.isArray(faqs)) {
    res.status(400).json({ error: 'faqs array is required.' });
    return;
  }
  const normalized = faqs
    .map((item: Record<string, unknown>, idx: number) => {
      const q = (item?.question || {}) as Record<string, unknown>;
      const a = (item?.answer || {}) as Record<string, unknown>;
      const qBn = String(q.bn || q.en || '').trim();
      const qEn = String(q.en || q.bn || '').trim();
      const aBn = String(a.bn || a.en || '').trim();
      const aEn = String(a.en || a.bn || '').trim();
      if (!qBn || !aBn) return null;
      return {
        id: String(item?.id || `faq-${Date.now()}-${idx}`),
        question: { bn: qBn, en: qEn },
        answer: { bn: aBn, en: aEn },
      };
    })
    .filter(Boolean);

  db.prepare(
    `INSERT INTO cms_settings (key, value_json, updated_at)
     VALUES ('faqs', ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
  ).run(JSON.stringify(normalized));

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'FAQS_UPDATED',
    targetType: 'cms_config',
    targetId: 'faqs',
    details: `${normalized.length} FAQs saved`,
  });
  res.json({ ok: true, faqs: normalized });
});

app.put('/api/admin/cms/contact', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const body = req.body || {};
  const isValidHttpUrl = (val: unknown) => {
    const s = String(val ?? '').trim();
    if (!s) return true;
    return /^https?:\/\/[^\s]+$/i.test(s);
  };
  if (
    !isValidHttpUrl(body.whatsappUrl) ||
    !isValidHttpUrl(body.facebookUrl) ||
    !isValidHttpUrl(body.tiktokUrl)
  ) {
    res.status(400).json({ error: 'WhatsApp, Facebook, and TikTok URLs must start with https:// or http://.' });
    return;
  }

  const prev = getSetting('contact_info', {
    publicPhone: INSTITUTION_INFO.publicPhone,
    email: INSTITUTION_INFO.email,
    whatsappUrl: INSTITUTION_INFO.whatsappUrl,
    facebookUrl: INSTITUTION_INFO.facebookUrl,
    tiktokUrl: INSTITUTION_INFO.tiktokUrl,
    addressBn: INSTITUTION_INFO.addressBn,
    addressEn: INSTITUTION_INFO.addressEn,
    officeHoursBn: 'শনি – বৃহঃ · সকাল ৯:০০ – রাত ৯:০০',
    officeHoursEn: 'Sat – Thu · 9:00 AM – 9:00 PM',
  });

  const next = {
    publicPhone: String(body.publicPhone ?? prev.publicPhone).trim() || INSTITUTION_INFO.publicPhone,
    email: String(body.email ?? prev.email).trim() || INSTITUTION_INFO.email,
    whatsappUrl: String(body.whatsappUrl ?? prev.whatsappUrl).trim() || INSTITUTION_INFO.whatsappUrl,
    facebookUrl: String(body.facebookUrl ?? prev.facebookUrl).trim() || INSTITUTION_INFO.facebookUrl,
    tiktokUrl: String(body.tiktokUrl ?? prev.tiktokUrl).trim() || INSTITUTION_INFO.tiktokUrl,
    addressBn: String(body.addressBn ?? prev.addressBn).trim() || INSTITUTION_INFO.addressBn,
    addressEn: String(body.addressEn ?? prev.addressEn).trim() || INSTITUTION_INFO.addressEn,
    officeHoursBn: String(body.officeHoursBn ?? prev.officeHoursBn).trim(),
    officeHoursEn: String(body.officeHoursEn ?? prev.officeHoursEn).trim(),
  };

  db.prepare(
    `INSERT INTO cms_settings (key, value_json, updated_at)
     VALUES ('contact_info', ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
  ).run(JSON.stringify(next));

  // Keep official_branding address, mobile, email & social links synchronized
  const brandRow = db
    .prepare("SELECT value_json FROM cms_settings WHERE key = 'official_branding'")
    .get() as { value_json: string } | undefined;
  const currentBrand = mergeOfficialBranding(brandRow ? JSON.parse(brandRow.value_json) : {});
  currentBrand.mobile = next.publicPhone;
  currentBrand.email = next.email;
  currentBrand.address = next.addressEn;
  currentBrand.socialLinks.whatsappUrl = next.whatsappUrl;
  currentBrand.socialLinks.facebookUrl = next.facebookUrl;
  currentBrand.socialLinks.tiktokUrl = next.tiktokUrl;
  db.prepare(
    `INSERT INTO cms_settings (key, value_json, updated_at)
     VALUES ('official_branding', ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
  ).run(JSON.stringify(currentBrand));

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'CONTACT_INFO_UPDATED',
    targetType: 'cms_config',
    targetId: 'contact_info',
    details: `${next.publicPhone} · ${next.email}`,
  });

  res.json({ ok: true, contactInfo: next });
});

app.post('/api/admin/cms/notices', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const { titleBn, titleEn, summaryBn, categoryBn, isUrgent } = req.body || {};
  if (!titleBn || !summaryBn) {
    res.status(400).json({ error: 'Notice title and summary are required.' });
    return;
  }
  const id = `n-${Date.now()}`;
  const date = new Date().toISOString().slice(0, 10);
  db.prepare(`
    INSERT INTO notices (id, date, category_bn, category_en, title_bn, title_en, summary_bn, summary_en, is_urgent)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    date,
    String(categoryBn || 'নোটিশ'),
    'Notice',
    String(titleBn).trim(),
    String(titleEn || titleBn).trim(),
    String(summaryBn).trim(),
    String(summaryBn).trim(),
    isUrgent ? 1 : 0,
  );
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'NOTICE_CREATED',
    targetType: 'notice',
    targetId: id,
  });
  createSmartNotification({
    notifType: 'notice_published',
    category: 'routine',
    priority: isUrgent ? 'Urgent' : 'Normal',
    targetRole: 'all',
    title: `নতুন প্রাতিষ্ঠানিক নোটিশ: ${String(titleBn).trim()}`,
    body: String(summaryBn).trim().slice(0, 180),
    relatedEntityType: 'notice',
    relatedEntityId: id,
    actionTab: 'chat',
    statusLabel: isUrgent ? 'Urgent Notice' : 'Published',
    dedupeKey: `notice_pub:${id}`,
  });
  res.status(201).json({ ok: true, id });
});

app.get('/api/admin/notices', requireAuth, requireRole('super_admin'), (_req, res) => {
  const rows = db.prepare('SELECT * FROM notices ORDER BY date DESC, id DESC').all();
  res.json({ notices: rows });
});

app.put('/api/admin/cms/notices/:id', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT * FROM notices WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Notice not found.' });
    return;
  }
  const { titleBn, titleEn, summaryBn, summaryEn, categoryBn, date, isUrgent } = req.body || {};
  const nextTitleBn = titleBn !== undefined ? String(titleBn).trim() : String(existing.title_bn || '');
  const nextSummaryBn = summaryBn !== undefined ? String(summaryBn).trim() : String(existing.summary_bn || '');
  if (!nextTitleBn || !nextSummaryBn) {
    res.status(400).json({ error: 'Notice title and summary cannot be empty.' });
    return;
  }
  db.prepare(`
    UPDATE notices SET
      date = COALESCE(?, date),
      category_bn = COALESCE(?, category_bn),
      title_bn = ?,
      title_en = ?,
      summary_bn = ?,
      summary_en = ?,
      is_urgent = COALESCE(?, is_urgent)
    WHERE id = ?
  `).run(
    date ? String(date).slice(0, 10) : null,
    categoryBn !== undefined ? String(categoryBn).trim() : null,
    nextTitleBn,
    titleEn !== undefined ? String(titleEn).trim() : nextTitleBn,
    nextSummaryBn,
    summaryEn !== undefined ? String(summaryEn).trim() : nextSummaryBn,
    isUrgent !== undefined ? (isUrgent ? 1 : 0) : null,
    id,
  );
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'NOTICE_UPDATED',
    targetType: 'notice',
    targetId: id,
    details: JSON.stringify({ before: existing.title_bn, after: nextTitleBn }),
  });
  res.json({ ok: true });
});

app.delete('/api/admin/cms/notices/:id', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  db.prepare('DELETE FROM notices WHERE id = ?').run(String(req.params.id));
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'NOTICE_DELETED',
    targetType: 'notice',
    targetId: String(req.params.id),
  });
  res.json({ ok: true });
});

// ---------------- USERS & RBAC APPROVALS ----------------
app.get('/api/users', requireAuth, requireRole('super_admin', 'teacher'), (req: AuthenticatedRequest, res) => {
  const rows =
    req.user!.role === 'super_admin'
      ? (db
          .prepare(
            'SELECT id, full_name, mobile, role, approval_status, profile_completed, student_id_code, primary_photo_id, created_at FROM users ORDER BY id DESC',
          )
          .all() as Record<string, unknown>[])
      : (db
          .prepare(
            "SELECT id, full_name, role, approval_status, student_id_code, created_at FROM users WHERE role = 'trainee' AND approval_status = 'approved' ORDER BY id DESC",
          )
          .all() as Record<string, unknown>[]);
  res.json({ users: rows });
});

app.post('/api/users', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const { fullName, mobile, password, role, approvalStatus } = req.body || {};
  const cleanMobile = normalizeMobile(mobile);
  if (!fullName || cleanMobile.length < 10 || !password || String(password).length < 6) {
    res.status(400).json({ error: 'Name, mobile, and password (min 6 chars) required.' });
    return;
  }
  const existing = db.prepare('SELECT id FROM users WHERE mobile = ?').get(cleanMobile);
  if (existing) {
    res.status(409).json({ error: 'Mobile number already registered.' });
    return;
  }
  const safeRole = ['teacher', 'trainee', 'guardian', 'staff'].includes(role)
    ? role
    : 'trainee';
  const idCode = `${safeRole === 'teacher' ? 'OIT-TCH' : 'OIT-STU'}-${Math.floor(26100 + Math.random() * 899)}`;
  const result = db
    .prepare(
      `INSERT INTO users (full_name, mobile, password_hash, role, approval_status, profile_completed, student_id_code)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
    )
    .run(
      String(fullName).trim(),
      cleanMobile,
      hashPassword(String(password)),
      safeRole,
      approvalStatus || 'approved',
      idCode,
    );
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'USER_CREATED_BY_ADMIN',
    targetType: 'user',
    targetId: String(result.lastInsertRowid),
    details: `${safeRole} (${idCode})`,
  });
  res.status(201).json({ ok: true, id: Number(result.lastInsertRowid), studentIdCode: idCode });
});

app.put('/api/users/:id/status', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const targetId = Number(req.params.id);
  const { approvalStatus, role } = req.body || {};
  const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(targetId) as
    | { id: number; role: string }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if ((targetId === req.user!.id || target.role === 'super_admin') && approvalStatus && approvalStatus !== 'approved') {
    res.status(400).json({ error: 'Super Admin cannot be suspended or deactivated.' });
    return;
  }
  if (approvalStatus) {
    db.prepare('UPDATE users SET approval_status = ? WHERE id = ?').run(approvalStatus, targetId);
  }
  if (role && ['teacher', 'trainee', 'guardian', 'staff'].includes(role) && target.role !== 'super_admin') {
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, targetId);
  }
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'USER_STATUS_UPDATED',
    targetType: 'user',
    targetId: String(targetId),
    details: JSON.stringify({ approvalStatus, role }),
  });
  const targetUserFull = db
    .prepare('SELECT full_name, student_id_code, role FROM users WHERE id = ?')
    .get(targetId) as { full_name: string; student_id_code: string | null; role: string } | undefined;
  if (targetUserFull && approvalStatus) {
    createSmartNotification({
      notifType: 'student_account_activity',
      category: 'student',
      priority: approvalStatus === 'suspended' || approvalStatus === 'rejected' ? 'Important' : 'Normal',
      targetRole: targetUserFull.role === 'trainee' ? 'trainee' : 'teacher',
      targetUserId: targetId,
      title: `অ্যাকাউন্ট স্ট্যাটাস আপডেট: ${approvalStatus}`,
      body: `${targetUserFull.full_name} (${targetUserFull.student_id_code || ''}) অ্যাকাউন্টের স্ট্যাটাস "${approvalStatus}" করা হয়েছে।`,
      studentUserId: targetUserFull.role === 'trainee' ? targetId : null,
      studentName: targetUserFull.full_name,
      studentIdCode: targetUserFull.student_id_code || '',
      relatedEntityType: 'user',
      relatedEntityId: String(targetId),
      actionTab: 'users',
      statusLabel: String(approvalStatus),
    });
  }
  res.json({ ok: true });
});

app.put('/api/users/:id/profile', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const targetId = Number(req.params.id);
  const target = db.prepare('SELECT id, full_name, mobile, role, approval_status FROM users WHERE id = ?').get(targetId) as
    | { id: number; full_name: string; mobile: string; role: string; approval_status: string }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (target.role === 'super_admin') {
    res.status(403).json({ error: 'Use Admin Account & Security panel to update Super Admin credentials.' });
    return;
  }
  const { fullName, mobile, role, approvalStatus, reason } = req.body || {};
  const nextName = fullName !== undefined ? String(fullName).trim() : target.full_name;
  const nextMobile = mobile !== undefined ? normalizeMobile(mobile) : target.mobile;
  if (!nextName || nextMobile.length < 10) {
    res.status(400).json({ error: 'Valid full name and mobile number are required.' });
    return;
  }
  const dup = db.prepare('SELECT id FROM users WHERE mobile = ? AND id != ?').get(nextMobile, targetId);
  if (dup) {
    res.status(409).json({ error: 'Mobile number is already in use by another account.' });
    return;
  }
  const nextRole =
    role && ['teacher', 'trainee', 'guardian', 'staff'].includes(String(role))
      ? String(role)
      : target.role;
  const nextStatus =
    approvalStatus && ['approved', 'pending', 'suspended', 'rejected'].includes(String(approvalStatus))
      ? String(approvalStatus)
      : target.approval_status;

  db.prepare(
    'UPDATE users SET full_name = ?, mobile = ?, role = ?, approval_status = ? WHERE id = ?',
  ).run(nextName, nextMobile, nextRole, nextStatus, targetId);

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'USER_PROFILE_UPDATED_BY_ADMIN',
    targetType: 'user',
    targetId: String(targetId),
    details: JSON.stringify({
      reason: String(reason || 'Admin edit'),
      before: { fullName: target.full_name, mobile: target.mobile, role: target.role, status: target.approval_status },
      after: { fullName: nextName, mobile: nextMobile, role: nextRole, status: nextStatus },
    }),
  });
  res.json({ ok: true });
});

app.delete('/api/users/:id', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const targetId = Number(req.params.id);
  const target = db.prepare('SELECT id, full_name, role, mobile FROM users WHERE id = ?').get(targetId) as
    | { id: number; full_name: string; role: string; mobile: string }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (target.role === 'super_admin' || target.id === req.user!.id) {
    res.status(403).json({ error: 'Super Admin account cannot be deleted.' });
    return;
  }
  const hasDependencies = db
    .prepare('SELECT COUNT(*) as c FROM enrollments WHERE student_user_id = ?')
    .get(targetId) as { c: number };
  if (hasDependencies.c > 0) {
    res.status(409).json({
      error: 'User has active course enrollments. Suspend the user instead of deleting.',
    });
    return;
  }
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetId);
  db.prepare('DELETE FROM password_reset_requests WHERE user_id = ?').run(targetId);
  db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'USER_DELETED_BY_ADMIN',
    targetType: 'user',
    targetId: String(targetId),
    details: target.full_name,
  });
  res.json({ ok: true });
});

// ---------------- COURSES & BATCHES CRUD ----------------
app.get('/api/courses', requireAuth, requireApproved, (_req, res) => {
  const rows = db.prepare('SELECT * FROM courses ORDER BY code ASC').all() as Record<string, unknown>[];
  res.json({ courses: rows.map(mapCourseRow) });
});

app.post('/api/courses', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const { code, titleBn, titleEn, durationBn, regularFee, offerFee, descriptionBn } = req.body || {};
  if (!code || !titleBn || !regularFee || !offerFee) {
    res.status(400).json({ error: 'Code, title, regular fee, and offer fee are required.' });
    return;
  }
  const slugBase =
    String(titleEn || code)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `course-${Date.now()}`;
  const codeExists = db.prepare('SELECT id FROM courses WHERE code = ?').get(String(code).trim());
  if (codeExists) {
    res.status(409).json({ error: `Course code "${String(code).trim()}" already exists.` });
    return;
  }
  const idExists = db.prepare('SELECT id FROM courses WHERE id = ?').get(slugBase);
  const id = idExists ? `${slugBase}-${Date.now().toString().slice(-4)}` : slugBase;
  db.prepare(`
    INSERT INTO courses (
      id, code, title_bn, title_en, category, category_label_bn, category_label_en,
      duration_bn, duration_en, regular_fee, offer_fee, schedule_summary_bn, schedule_summary_en,
      total_seats, available_seats, eligibility_bn, eligibility_en, description_bn, description_en,
      syllabus_json, outcomes_json, status
    ) VALUES (?, ?, ?, ?, 'office', 'কাস্টম কোর্স', 'Custom Program', ?, ?, ?, ?, 'সপ্তাহে ৩ দিন', '3 days/week', 20, 20, 'সকলের জন্য উন্মুক্ত', 'Open to learners', ?, ?, '[]', '[]', 'active')
  `).run(
    id,
    String(code).trim(),
    String(titleBn).trim(),
    String(titleEn || titleBn).trim(),
    String(durationBn || '২ মাস'),
    String(durationBn || '2 Months'),
    Number(regularFee),
    Number(offerFee),
    String(descriptionBn || titleBn).trim(),
    String(descriptionBn || titleBn).trim(),
  );
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'COURSE_CREATED',
    targetType: 'course',
    targetId: id,
  });
  res.status(201).json({ ok: true, id });
});

app.put('/api/courses/:id', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const {
    regularFee,
    offerFee,
    availableSeats,
    status,
    titleBn,
    titleEn,
    durationBn,
    durationEn,
    descriptionBn,
    descriptionEn,
    scheduleSummaryBn,
    scheduleSummaryEn,
    syllabusModules,
    outcomes,
  } = req.body || {};
  const existing = db.prepare('SELECT * FROM courses WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  const safeStatus =
    status === 'archived' || status === 'active' ? status : null;
  const syllabusJson = Array.isArray(syllabusModules) ? JSON.stringify(syllabusModules) : null;
  const outcomesJson = Array.isArray(outcomes) ? JSON.stringify(outcomes) : null;

  db.prepare(`
    UPDATE courses SET
      title_bn = COALESCE(?, title_bn),
      title_en = COALESCE(?, title_en),
      duration_bn = COALESCE(?, duration_bn),
      duration_en = COALESCE(?, duration_en),
      regular_fee = COALESCE(?, regular_fee),
      offer_fee = COALESCE(?, offer_fee),
      available_seats = COALESCE(?, available_seats),
      description_bn = COALESCE(?, description_bn),
      description_en = COALESCE(?, description_en),
      schedule_summary_bn = COALESCE(?, schedule_summary_bn),
      schedule_summary_en = COALESCE(?, schedule_summary_en),
      syllabus_json = COALESCE(?, syllabus_json),
      outcomes_json = COALESCE(?, outcomes_json),
      status = COALESCE(?, status)
    WHERE id = ?
  `).run(
    titleBn !== undefined ? String(titleBn).trim() : null,
    titleEn !== undefined ? String(titleEn).trim() : null,
    durationBn !== undefined ? String(durationBn).trim() : null,
    durationEn !== undefined ? String(durationEn).trim() : null,
    regularFee !== undefined ? Number(regularFee) : null,
    offerFee !== undefined ? Number(offerFee) : null,
    availableSeats !== undefined ? Number(availableSeats) : null,
    descriptionBn !== undefined ? String(descriptionBn).trim() : null,
    descriptionEn !== undefined ? String(descriptionEn).trim() : null,
    scheduleSummaryBn !== undefined ? String(scheduleSummaryBn).trim() : null,
    scheduleSummaryEn !== undefined ? String(scheduleSummaryEn).trim() : null,
    syllabusJson,
    outcomesJson,
    safeStatus,
    id,
  );
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: safeStatus === 'archived' ? 'COURSE_ARCHIVED' : 'COURSE_UPDATED',
    targetType: 'course',
    targetId: id,
    details: `Course ${String(existing.code || id)} updated (Offer ৳${offerFee ?? existing.offer_fee}, Status: ${safeStatus ?? existing.status})`,
  });
  res.json({ ok: true });
});

app.delete('/api/courses/:id', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const enrolled = db.prepare('SELECT COUNT(*) as c FROM enrollments WHERE course_id = ?').get(id) as { c: number };
  if (enrolled.c > 0) {
    res.status(409).json({
      error: 'Cannot delete a course with active student enrollments. Archive it instead.',
    });
    return;
  }
  const existing = db.prepare('SELECT id FROM courses WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  db.prepare('DELETE FROM courses WHERE id = ?').run(id);
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'COURSE_DELETED',
    targetType: 'course',
    targetId: id,
  });
  res.json({ ok: true });
});

app.get('/api/batches', requireAuth, requireRole('super_admin', 'teacher'), (_req, res) => {
  const batches = db.prepare('SELECT * FROM batches ORDER BY batch_code ASC').all();
  res.json({ batches });
});

app.post('/api/batches', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const { batchCode, courseId, instructorName, daysBn, timeSlot, room, seatsLeft } = req.body || {};
  if (!batchCode || !courseId || !timeSlot) {
    res.status(400).json({ error: 'Batch code, course, and time slot are required.' });
    return;
  }
  const cleanCode = String(batchCode).trim();
  const codeDup = db.prepare('SELECT id FROM batches WHERE batch_code = ?').get(cleanCode);
  if (codeDup) {
    res.status(409).json({ error: `Batch code "${cleanCode}" already exists.` });
    return;
  }
  const collision = db
    .prepare(
      "SELECT batch_code FROM batches WHERE room = ? AND time_slot = ? AND days_bn = ? AND status != 'cancelled'",
    )
    .get(String(room || 'Lab 01'), String(timeSlot), String(daysBn || 'শনি · সোম · বুধ')) as
    | { batch_code: string }
    | undefined;
  if (collision) {
    res.status(409).json({
      error: `Schedule collision with batch ${collision.batch_code} in ${room || 'Lab 01'}.`,
    });
    return;
  }
  const course = db
    .prepare('SELECT title_bn, title_en FROM courses WHERE id = ?')
    .get(String(courseId)) as { title_bn: string; title_en: string } | undefined;
  if (!course) {
    res.status(400).json({ error: 'Course not found.' });
    return;
  }
  const id = `b-${Date.now()}`;
  db.prepare(`
    INSERT INTO batches (id, batch_code, course_id, course_title_bn, course_title_en, instructor_name, days_bn, days_en, time_slot, room, seats_left, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'upcoming')
  `).run(
    id,
    cleanCode,
    String(courseId),
    course.title_bn,
    course.title_en,
    String(instructorName || INSTITUTION_INFO.ceoName),
    String(daysBn || 'শনি · সোম · বুধ'),
    String(daysBn || 'Sat · Mon · Wed'),
    String(timeSlot),
    String(room || 'Lab 01'),
    Number(seatsLeft ?? 15),
  );
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'BATCH_CREATED',
    targetType: 'batch',
    targetId: cleanCode,
  });
  createSmartNotification({
    notifType: 'routine_update',
    category: 'routine',
    priority: 'Normal',
    targetRole: 'admin_and_teacher',
    title: `নতুন ব্যাচ তৈরি: ${cleanCode} (${course.title_en})`,
    body: `${course.title_bn} (${cleanCode}) ব্যাচ তৈরি হয়েছে · প্রশিক্ষক: ${String(instructorName || INSTITUTION_INFO.ceoName)} · সময়: ${String(timeSlot)} (${String(room || 'Lab 01')})।`,
    courseId: String(courseId),
    batchCode: cleanCode,
    teacherName: String(instructorName || INSTITUTION_INFO.ceoName),
    relatedEntityType: 'batch',
    relatedEntityId: id,
    actionTab: 'courses',
    statusLabel: 'New Batch',
    dedupeKey: `batch_new:${cleanCode}`,
  });
  res.status(201).json({ ok: true, id });
});

app.put('/api/batches/:id', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const { status, seatsLeft, timeSlot, room, instructorName, daysBn, daysEn, batchCode } = req.body || {};
  const existing = db.prepare('SELECT * FROM batches WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Batch not found.' });
    return;
  }
  const nextCode = batchCode !== undefined ? String(batchCode).trim() : null;
  if (nextCode && nextCode !== existing.batch_code) {
    const dup = db.prepare('SELECT id FROM batches WHERE batch_code = ? AND id != ?').get(nextCode, id);
    if (dup) {
      res.status(409).json({ error: `Batch code "${nextCode}" already exists.` });
      return;
    }
  }
  db.prepare(`
    UPDATE batches SET
      batch_code = COALESCE(?, batch_code),
      status = COALESCE(?, status),
      seats_left = COALESCE(?, seats_left),
      time_slot = COALESCE(?, time_slot),
      room = COALESCE(?, room),
      instructor_name = COALESCE(?, instructor_name),
      days_bn = COALESCE(?, days_bn),
      days_en = COALESCE(?, days_en)
    WHERE id = ?
  `).run(
    nextCode,
    status ?? null,
    seatsLeft !== undefined ? Number(seatsLeft) : null,
    timeSlot !== undefined ? String(timeSlot).trim() : null,
    room !== undefined ? String(room).trim() : null,
    instructorName !== undefined ? String(instructorName).trim() : null,
    daysBn !== undefined ? String(daysBn).trim() : null,
    daysEn !== undefined ? String(daysEn).trim() : null,
    id,
  );
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'BATCH_UPDATED',
    targetType: 'batch',
    targetId: id,
    details: JSON.stringify({
      before: { status: existing.status, seatsLeft: existing.seats_left, timeSlot: existing.time_slot, room: existing.room },
      after: { status: status ?? existing.status, seatsLeft: seatsLeft ?? existing.seats_left, timeSlot: timeSlot ?? existing.time_slot, room: room ?? existing.room },
    }),
  });
  res.json({ ok: true });
});

app.delete('/api/batches/:id', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT id, batch_code FROM batches WHERE id = ?').get(id) as
    | { id: string; batch_code: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Batch not found.' });
    return;
  }
  db.prepare('DELETE FROM batches WHERE id = ?').run(id);
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'BATCH_DELETED',
    targetType: 'batch',
    targetId: existing.batch_code,
  });
  res.json({ ok: true });
});

// ---------------- AUTHENTICATED PHOTO VIEWING & ADMIN PHOTO MANAGEMENT ----------------
app.get('/api/photos/:id/image', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const photoId = Number(req.params.id);
  const kind = req.query.kind === 'original' ? 'original' : 'cropped';
  const photo = db
    .prepare('SELECT id, student_user_id, original_filename, cropped_filename, mime_type FROM student_photos WHERE id = ?')
    .get(photoId) as
    | { id: number; student_user_id: number | null; original_filename: string; cropped_filename: string; mime_type: string }
    | undefined;

  if (!photo) {
    res.status(404).json({ error: 'Photograph not found.' });
    return;
  }
  if (
    req.user!.role === 'trainee' &&
    photo.student_user_id !== req.user!.id
  ) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const filename = kind === 'original' ? photo.original_filename : photo.cropped_filename;
  const bytes = readStoredPhotoFile(filename);
  if (!bytes) {
    res.status(404).json({ error: 'Stored photograph file missing.' });
    return;
  }
  res.setHeader('Content-Type', photo.mime_type);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(bytes);
});

app.put('/api/admin/photos/:id/review', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const photoId = Number(req.params.id);
  const { status, reviewNote, publicDisplayAllowed } = req.body || {};
  const photo = db.prepare('SELECT id, admission_id, student_user_id FROM student_photos WHERE id = ?').get(photoId) as
    | { id: number; admission_id: number | null; student_user_id: number | null }
    | undefined;
  if (!photo) {
    res.status(404).json({ error: 'Photo record not found.' });
    return;
  }
  const safeStatus = ['pending_review', 'approved', 'rejected', 'correction_required'].includes(status)
    ? status
    : 'approved';
  const pubFlag = publicDisplayAllowed === false ? 0 : 1;

  db.prepare(
    `UPDATE student_photos SET status = ?, review_note = ?, public_display_allowed = ?, updated_at = datetime('now') WHERE id = ?`,
  ).run(safeStatus, String(reviewNote || ''), pubFlag, photoId);

  if (safeStatus === 'correction_required' && photo.admission_id) {
    db.prepare("UPDATE admissions SET status = 'Correction Required', review_note = ? WHERE id = ?").run(
      String(reviewNote || 'Please re-upload a clear portrait photograph.'),
      photo.admission_id,
    );
  }
  if (photo.student_user_id) {
    const stuRow = db
      .prepare('SELECT full_name, student_id_code FROM users WHERE id = ?')
      .get(photo.student_user_id) as { full_name: string; student_id_code: string | null } | undefined;
    createSmartNotification({
      notifType: 'admission_decision',
      category: 'student',
      priority: safeStatus === 'correction_required' || safeStatus === 'rejected' ? 'Important' : 'Normal',
      targetRole: 'trainee',
      targetUserId: photo.student_user_id,
      title: `ছবি যাচাই আপডেট: ${safeStatus}`,
      body: String(reviewNote || `আপনার শিক্ষার্থীর পোর্ট্রেট ছবির স্ট্যাটাস "${safeStatus}" করা হয়েছে।`),
      studentUserId: photo.student_user_id,
      studentName: stuRow?.full_name || '',
      studentIdCode: stuRow?.student_id_code || '',
      relatedEntityType: 'student_photo',
      relatedEntityId: String(photoId),
      actionTab: 'overview',
      statusLabel: safeStatus,
    });
  }

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: `PHOTO_${safeStatus.toUpperCase()}`,
    targetType: 'student_photo',
    targetId: String(photoId),
    details: String(reviewNote || ''),
  });
  res.json({ ok: true });
});

app.post('/api/admin/photos/:id/replace', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const photoId = Number(req.params.id);
  const { photoCroppedDataUrl, photoOriginalDataUrl } = req.body || {};
  const existing = db.prepare('SELECT id FROM student_photos WHERE id = ?').get(photoId);
  if (!existing) {
    res.status(404).json({ error: 'Photo record not found.' });
    return;
  }
  try {
    const saved = saveStudentPhotoPair({
      croppedDataUrl: photoCroppedDataUrl,
      originalDataUrl: photoOriginalDataUrl,
    });
    db.prepare(
      `UPDATE student_photos SET original_filename = ?, cropped_filename = ?, mime_type = ?, file_size = ?, status = 'approved', review_note = 'Replaced by Admin', updated_at = datetime('now') WHERE id = ?`,
    ).run(saved.originalFilename, saved.croppedFilename, saved.mimeType, saved.fileSize, photoId);

    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'PHOTO_REPLACED_BY_ADMIN',
      targetType: 'student_photo',
      targetId: String(photoId),
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid image replacement.' });
  }
});

app.get('/api/trainee/photo-status', requireAuth, requireRole('trainee'), (req: AuthenticatedRequest, res) => {
  const userRow = db
    .prepare('SELECT primary_photo_id FROM users WHERE id = ?')
    .get(req.user!.id) as { primary_photo_id: number | null } | undefined;

  const photo = db
    .prepare(
      `SELECT id, photo_uuid, status, review_note, updated_at
       FROM student_photos
       WHERE id = COALESCE(?, -1) OR student_user_id = ?
       ORDER BY id DESC LIMIT 1`,
    )
    .get(userRow?.primary_photo_id ?? null, req.user!.id) as
    | { id: number; photo_uuid: string; status: string; review_note: string; updated_at: string }
    | undefined;

  res.json({ photo: photo || null });
});

app.post('/api/trainee/photo-resubmit', requireAuth, requireRole('trainee'), (req: AuthenticatedRequest, res) => {
  const { photoCroppedDataUrl, photoOriginalDataUrl } = req.body || {};
  if (!photoCroppedDataUrl) {
    res.status(400).json({ error: 'Cropped student photograph is required.' });
    return;
  }

  let saved: ReturnType<typeof saveStudentPhotoPair>;
  try {
    saved = saveStudentPhotoPair({
      croppedDataUrl: photoCroppedDataUrl,
      originalDataUrl: photoOriginalDataUrl,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid student photograph file.' });
    return;
  }

  const userRow = db
    .prepare('SELECT id, full_name, mobile, primary_photo_id FROM users WHERE id = ?')
    .get(req.user!.id) as
    | { id: number; full_name: string; mobile: string; primary_photo_id: number | null }
    | undefined;

  if (!userRow) {
    res.status(404).json({ error: 'Trainee account not found.' });
    return;
  }

  const ownedPhoto = db
    .prepare(
      `SELECT id FROM student_photos
       WHERE (id = COALESCE(?, -1) AND (student_user_id = ? OR student_user_id IS NULL))
          OR student_user_id = ?
       ORDER BY id DESC LIMIT 1`,
    )
    .get(userRow.primary_photo_id ?? null, userRow.id, userRow.id) as { id: number } | undefined;

  let photoId: number;
  if (ownedPhoto) {
    photoId = ownedPhoto.id;
    db.prepare(
      `UPDATE student_photos
       SET student_user_id = ?, original_filename = ?, cropped_filename = ?, mime_type = ?, file_size = ?,
           status = 'pending_review', review_note = 'Re-uploaded by student for Admin review',
           uploaded_by = ?, updated_at = datetime('now')
       WHERE id = ?`,
    ).run(
      userRow.id,
      saved.originalFilename,
      saved.croppedFilename,
      saved.mimeType,
      saved.fileSize,
      userRow.full_name,
      photoId,
    );
  } else {
    const ins = db
      .prepare(
        `INSERT INTO student_photos (
           photo_uuid, student_user_id, original_filename, cropped_filename, mime_type, file_size,
           status, review_note, uploaded_by
         ) VALUES (?, ?, ?, ?, ?, ?, 'pending_review', 'Uploaded by student for Admin review', ?)`,
      )
      .run(
        saved.photoUuid,
        userRow.id,
        saved.originalFilename,
        saved.croppedFilename,
        saved.mimeType,
        saved.fileSize,
        userRow.full_name,
      );
    photoId = Number(ins.lastInsertRowid);
  }

  db.prepare('UPDATE users SET primary_photo_id = ? WHERE id = ?').run(photoId, userRow.id);
  db.prepare('UPDATE student_id_cards SET photo_id = ? WHERE student_user_id = ?').run(photoId, userRow.id);
  db.prepare('UPDATE admissions SET photo_id = ? WHERE phone = ?').run(photoId, userRow.mobile);

  createSmartNotification({
    notifType: 'student_account_activity',
    category: 'student',
    priority: 'Important',
    targetRole: 'super_admin',
    title: `সংশোধিত ছবি আপলোড: ${userRow.full_name}`,
    body: `${userRow.full_name} (${req.user!.studentIdCode || userRow.mobile}) নতুন পোর্ট্রেট ছবি পুনরায় আপলোড করেছেন। অনুমোদনের জন্য দেখুন।`,
    studentUserId: userRow.id,
    studentName: userRow.full_name,
    studentIdCode: req.user!.studentIdCode || '',
    relatedEntityType: 'student_photo',
    relatedEntityId: String(photoId),
    actionTab: 'admissions',
    statusLabel: 'Photo Review Pending',
  });

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'PHOTO_RESUBMITTED_BY_STUDENT',
    targetType: 'student_photo',
    targetId: String(photoId),
  });

  res.json({ ok: true, photoId, status: 'pending_review' });
});

// ---------------- ADMISSIONS REVIEW & APPROVAL PIPELINE ----------------
app.get('/api/admissions', requireAuth, requireRole('super_admin'), (_req, res) => {
  const rows = db
    .prepare(
      `SELECT a.*, sp.photo_uuid, sp.status AS photo_status, sp.review_note AS photo_review_note, sp.public_display_allowed
       FROM admissions a
       LEFT JOIN student_photos sp ON sp.id = a.photo_id
       ORDER BY a.id DESC`,
    )
    .all();
  res.json({ admissions: rows });
});

app.put('/api/admissions/:id/decision', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { status, reviewNote, initialPassword, discountAmount } = req.body || {};
  const appRow = db.prepare('SELECT * FROM admissions WHERE id = ?').get(id) as
    | {
        id: number;
        application_id: string;
        student_name: string;
        phone: string;
        course_id: string;
        course_title: string;
        preferred_batch: string;
        submitted_at: string;
        photo_id: number | null;
        status: string;
      }
    | undefined;
  if (!appRow) {
    res.status(404).json({ error: 'Admission record not found.' });
    return;
  }

  db.prepare('UPDATE admissions SET status = ?, review_note = ? WHERE id = ?').run(
    String(status),
    String(reviewNote || ''),
    id,
  );

  let generatedIdCode: string | null = null;
  let generatedCardQrToken: string | null = null;

  // When Admin approves or enrolls, automatically:
  // 1) Approve & permanently bind admission photo to student profile
  // 2) Create Trainee account & Student ID
  // 3) Create Enrollment + Fee Ledger
  // 4) Auto-generate Branded Student ID Card with unique QR Verification Token
  if (status === 'Approved' || status === 'Enrolled') {
    let trainee = db
      .prepare('SELECT id, student_id_code, primary_photo_id FROM users WHERE mobile = ?')
      .get(appRow.phone) as
      | { id: number; student_id_code: string | null; primary_photo_id: number | null }
      | undefined;
    const studentCode =
      trainee?.student_id_code || `OIT-STU-${Math.floor(26100 + Math.random() * 899)}`;
    generatedIdCode = studentCode;

    if (appRow.photo_id) {
      db.prepare(
        "UPDATE student_photos SET status = CASE WHEN status = 'pending_review' THEN 'approved' ELSE status END, updated_at = datetime('now') WHERE id = ?",
      ).run(appRow.photo_id);
    }

    if (!trainee) {
      const passToHash =
        typeof initialPassword === 'string' && initialPassword.length >= 6
          ? initialPassword
          : crypto.randomBytes(6).toString('hex');
      const userRes = db
        .prepare(
          `INSERT INTO users (full_name, mobile, password_hash, role, approval_status, profile_completed, student_id_code, primary_photo_id)
           VALUES (?, ?, ?, 'trainee', 'approved', 1, ?, ?)`,
        )
        .run(
          appRow.student_name,
          appRow.phone,
          hashPassword(passToHash),
          studentCode,
          appRow.photo_id ?? null,
        );
      trainee = {
        id: Number(userRes.lastInsertRowid),
        student_id_code: studentCode,
        primary_photo_id: appRow.photo_id ?? null,
      };
    } else {
      const boundPhotoId = trainee.primary_photo_id || appRow.photo_id || null;
      db.prepare(
        "UPDATE users SET approval_status = 'approved', primary_photo_id = COALESCE(primary_photo_id, ?) WHERE id = ?",
      ).run(boundPhotoId, trainee.id);
      trainee.primary_photo_id = boundPhotoId;
    }

    const permanentPhotoId = trainee.primary_photo_id || appRow.photo_id || null;
    if (appRow.photo_id) {
      db.prepare('UPDATE student_photos SET student_user_id = ? WHERE id = ?').run(
        trainee.id,
        appRow.photo_id,
      );
    }

    let enrollment = db
      .prepare('SELECT id, batch_code FROM enrollments WHERE student_user_id = ? AND course_id = ?')
      .get(trainee.id, appRow.course_id) as { id: number; batch_code: string } | undefined;

    if (!enrollment) {
      const course = db
        .prepare('SELECT offer_fee FROM courses WHERE id = ?')
        .get(appRow.course_id) as { offer_fee: number } | undefined;
      const totalFee = course?.offer_fee ?? 2000;
      const discount = Math.min(totalFee, Math.max(0, Number(discountAmount || 0)));
      const due = totalFee - discount;
      const rawBatchCode = appRow.preferred_batch.split(' ')[0] || '';
      const matchedBatch = (
        rawBatchCode
          ? db.prepare("SELECT batch_code FROM batches WHERE batch_code = ? AND status != 'cancelled'").get(rawBatchCode)
          : undefined
      ) as { batch_code: string } | undefined;
      const fallbackBatch = !matchedBatch
        ? (db
            .prepare("SELECT batch_code FROM batches WHERE course_id = ? AND status != 'cancelled' ORDER BY id ASC LIMIT 1")
            .get(appRow.course_id) as { batch_code: string } | undefined)
        : undefined;
      const batchCode = matchedBatch?.batch_code || fallbackBatch?.batch_code || rawBatchCode || 'BC-2605';

      const enrInsert = db.prepare(`
        INSERT INTO enrollments (student_user_id, student_id_code, student_name, course_id, course_title, batch_code, total_fee, discount_amount, paid_amount, due_amount, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'active')
      `).run(
        trainee.id,
        studentCode,
        appRow.student_name,
        appRow.course_id,
        appRow.course_title,
        batchCode,
        totalFee,
        discount,
        due,
      );
      enrollment = { id: Number(enrInsert.lastInsertRowid), batch_code: batchCode };

      // Atomic seat decrement on batch & course
      db.prepare('UPDATE batches SET seats_left = MAX(0, seats_left - 1) WHERE batch_code = ?').run(batchCode);
      db.prepare('UPDATE courses SET available_seats = MAX(0, available_seats - 1) WHERE id = ?').run(appRow.course_id);
    }

    // Auto-create Student ID Card if not already issued for this enrollment
    const existingCard = db
      .prepare('SELECT id, qr_token FROM student_id_cards WHERE enrollment_id = ?')
      .get(enrollment.id) as { id: number; qr_token: string } | undefined;

    if (!existingCard) {
      const tplRow = db
        .prepare("SELECT value_json FROM cms_settings WHERE key = 'id_card_template'")
        .get() as { value_json: string } | undefined;
      const tpl = tplRow ? JSON.parse(tplRow.value_json) : { validityMonths: 12 };
      const months = Number(tpl.validityMonths || 12);
      const today = new Date();
      const issueDate = today.toISOString().slice(0, 10);
      const validDateObj = new Date(today);
      validDateObj.setMonth(validDateObj.getMonth() + months);
      const validUntil = validDateObj.toISOString().slice(0, 10);

      generatedCardQrToken = `OIT-ID-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;

      db.prepare(`
        INSERT INTO student_id_cards (
          student_user_id, student_id_code, enrollment_id, admission_id, photo_id,
          full_name, course_id, course_title, batch_code, admission_date,
          issue_date, valid_until, qr_token, status, issued_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VALID', ?)
      `).run(
        trainee.id,
        studentCode,
        enrollment.id,
        appRow.id,
        permanentPhotoId,
        appRow.student_name,
        appRow.course_id,
        appRow.course_title,
        enrollment.batch_code,
        appRow.submitted_at || issueDate,
        issueDate,
        validUntil,
        generatedCardQrToken,
        req.user!.fullName,
      );

      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'ID_CARD_AUTO_GENERATED',
        targetType: 'student_id_card',
        targetId: studentCode,
        details: `QR Token ${generatedCardQrToken}`,
      });
    } else {
      generatedCardQrToken = existingCard.qr_token;
    }

    // Link existing Admission Rules Agreement record to the created/approved Trainee account & batch
    db.prepare(
      `UPDATE admission_agreements
       SET student_user_id = COALESCE(student_user_id, ?),
           student_id_code = CASE WHEN student_id_code = '' THEN ? ELSE student_id_code END,
           batch_code = CASE WHEN batch_code = '' OR batch_code = 'Next Available Batch' THEN ? ELSE batch_code END
       WHERE admission_id = ? OR application_id = ?`,
    ).run(trainee.id, studentCode, enrollment.batch_code, appRow.id, appRow.application_id);
  }

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: `ADMISSION_${String(status).toUpperCase()}`,
    targetType: 'admission',
    targetId: appRow.application_id,
    details: String(reviewNote || ''),
  });

  const batchCodeOnly = appRow.preferred_batch.split(' ')[0] || '';
  const notifyTeachersToo = status === 'Approved' || status === 'Enrolled';
  createSmartNotification({
    notifType: 'admission_decision',
    category: 'admission',
    priority: status === 'Rejected' || status === 'Correction Required' ? 'Important' : 'Normal',
    targetRole: notifyTeachersToo ? 'admin_and_teacher' : 'super_admin',
    title: `ভর্তি সিদ্ধান্ত (${status}): ${appRow.student_name}`,
    body: `${appRow.application_id} — ${appRow.student_name} (${appRow.course_title}) আবেদনের সিদ্ধান্ত: ${status}${generatedIdCode ? ` · আইডি: ${generatedIdCode}` : ''}${reviewNote ? ` · নোট: ${reviewNote}` : ''}`,
    courseId: appRow.course_id,
    batchCode: batchCodeOnly,
    studentName: appRow.student_name,
    studentIdCode: generatedIdCode || '',
    applicationId: appRow.application_id,
    relatedEntityType: 'admission',
    relatedEntityId: String(appRow.id),
    actionTab: 'admissions',
    statusLabel: status === 'Enrolled' ? 'Admission Completed' : String(status),
    dedupeKey: `adm_decision:${appRow.id}:${status}`,
  });

  res.json({ ok: true, studentIdCode: generatedIdCode, qrToken: generatedCardQrToken });
});

// ---------------- ADMISSION RULES, VERSION HISTORY & LEGACY AGREEMENT ROUTES ----------------
app.get('/api/portal/admission-agreement', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const activeRules = getActiveAdmissionRules();
  const myAgreements = getTraineeAgreements(
    req.user!.id,
    req.user!.studentIdCode,
    req.user!.mobile,
  );
  const enrollment = db
    .prepare('SELECT course_title, batch_code FROM enrollments WHERE student_user_id = ? ORDER BY id DESC LIMIT 1')
    .get(req.user!.id) as { course_title: string; batch_code: string } | undefined;

  res.json({
    activeRules,
    agreements: myAgreements,
    hasSignedActiveVersion: myAgreements.some((a) => a.rulesVersion === activeRules.version),
    enrollmentCourseTitle: enrollment?.course_title || '',
    enrollmentBatchCode: enrollment?.batch_code || '',
  });
});

app.post('/api/portal/admission-agreement', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const { rulesAccepted, digitalSignature } = req.body || {};
  if (rulesAccepted !== true && rulesAccepted !== 'true') {
    res.status(400).json({
      error: 'অনুগ্রহ করে সকল ভর্তি নিয়মাবলি পড়ে বাধ্যতামূলক সম্মতি বক্সে টিক দিন।',
    });
    return;
  }

  const activeRules = getActiveAdmissionRules();
  const existing = getTraineeAgreements(
    req.user!.id,
    req.user!.studentIdCode,
    req.user!.mobile,
  );
  if (existing.some((a) => a.rulesVersion === activeRules.version)) {
    res.status(409).json({
      error: `You have already accepted Admission Rules ${activeRules.version}.`,
    });
    return;
  }

  const enrollment = db
    .prepare('SELECT course_title, batch_code FROM enrollments WHERE student_user_id = ? ORDER BY id DESC LIMIT 1')
    .get(req.user!.id) as { course_title: string; batch_code: string } | undefined;

  const agreement = recordAdmissionAgreement({
    sourceType: 'existing_trainee',
    studentUserId: req.user!.id,
    studentIdCode: req.user!.studentIdCode || '',
    studentName: req.user!.fullName,
    phone: req.user!.mobile,
    courseTitle: enrollment?.course_title || 'Enrolled Trainee',
    batchCode: enrollment?.batch_code || '',
    digitalSignature: String(digitalSignature || req.user!.fullName).trim(),
    acceptedIp: req.ip || '',
    recordedBy: `Trainee (${req.user!.fullName})`,
  });

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'TRAINEE_AGREEMENT_SIGNED',
    targetType: 'admission_agreement',
    targetId: agreement.agreementCode,
    details: `Rules ${activeRules.version}`,
  });

  res.status(201).json({
    ok: true,
    agreement,
    agreements: getTraineeAgreements(
      req.user!.id,
      req.user!.studentIdCode,
      req.user!.mobile,
    ),
  });
});

app.get('/api/admin/admission-rules', requireAuth, requireRole('super_admin'), (_req, res) => {
  res.json({
    activeRules: getActiveAdmissionRules(),
    versions: listAdmissionRulesVersions(),
    agreements: listAdmissionAgreements(),
    pendingLegacyTrainees: listPendingLegacyTrainees(),
  });
});

app.put('/api/admin/admission-rules', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const { titleBn, titleEn, undertakingBn, undertakingEn, rules, changeNote } = req.body || {};
  if (!Array.isArray(rules) || rules.length !== 10) {
    res.status(400).json({ error: 'Exactly 10 admission rules must be configured.' });
    return;
  }
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i] || {};
    if (
      !String(r.titleBn || '').trim() ||
      !String(r.textBn || '').trim() ||
      !String(r.titleEn || '').trim() ||
      !String(r.textEn || '').trim()
    ) {
      res.status(400).json({
        error: `Rule #${i + 1} requires Bengali and English title and description.`,
      });
      return;
    }
  }
  if (!String(undertakingBn || '').trim() || !String(undertakingEn || '').trim()) {
    res.status(400).json({ error: 'Undertaking text (Bengali & English) is required.' });
    return;
  }

  const saved = saveNewAdmissionRulesVersion({
    titleBn: typeof titleBn === 'string' ? titleBn : undefined,
    titleEn: typeof titleEn === 'string' ? titleEn : undefined,
    undertakingBn: String(undertakingBn),
    undertakingEn: String(undertakingEn),
    rules,
    changeNote: String(changeNote || ''),
    updatedBy: req.user!.fullName,
  });

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'ADMISSION_RULES_UPDATED',
    targetType: 'admission_rules_version',
    targetId: saved.activeVersion.version,
    details: String(changeNote || 'Published updated 10 admission rules'),
  });

  res.json({
    ok: true,
    activeRules: saved.activeVersion,
    versions: saved.versions,
  });
});

app.post('/api/admin/admission-agreements/record-legacy', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const { studentUserId, digitalSignature, acceptedAt } = req.body || {};
  const uid = Number(studentUserId);
  if (!uid) {
    res.status(400).json({ error: 'Valid studentUserId is required.' });
    return;
  }

  const userRow = db
    .prepare("SELECT id, full_name, mobile, student_id_code FROM users WHERE id = ? AND role = 'trainee'")
    .get(uid) as
    | { id: number; full_name: string; mobile: string; student_id_code: string | null }
    | undefined;

  if (!userRow) {
    res.status(404).json({ error: 'Trainee account not found.' });
    return;
  }

  const activeRules = getActiveAdmissionRules();
  const existing = getTraineeAgreements(userRow.id, userRow.student_id_code, userRow.mobile);
  if (existing.some((a) => a.rulesVersion === activeRules.version)) {
    res.status(409).json({
      error: `${userRow.full_name} already has a recorded agreement for ${activeRules.version}.`,
    });
    return;
  }

  const enrollment = db
    .prepare('SELECT course_title, batch_code FROM enrollments WHERE student_user_id = ? ORDER BY id DESC LIMIT 1')
    .get(userRow.id) as { course_title: string; batch_code: string } | undefined;

  const agreement = recordAdmissionAgreement({
    sourceType: 'existing_trainee',
    studentUserId: userRow.id,
    studentIdCode: userRow.student_id_code || '',
    studentName: userRow.full_name,
    phone: userRow.mobile,
    courseTitle: enrollment?.course_title || 'Enrolled Trainee',
    batchCode: enrollment?.batch_code || '',
    digitalSignature: String(digitalSignature || userRow.full_name).trim(),
    acceptedAt: typeof acceptedAt === 'string' && acceptedAt.trim() ? acceptedAt.trim() : undefined,
    acceptedIp: req.ip || '',
    recordedBy: `Admin (${req.user!.fullName})`,
  });

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'LEGACY_AGREEMENT_RECORDED',
    targetType: 'admission_agreement',
    targetId: agreement.agreementCode,
    details: `${userRow.full_name} (${userRow.student_id_code || userRow.mobile})`,
  });

  res.status(201).json({
    ok: true,
    agreement,
    agreements: listAdmissionAgreements(),
    pendingLegacyTrainees: listPendingLegacyTrainees(),
  });
});

// ---------------- CRM LEADS ----------------
app.get('/api/crm/leads', requireAuth, requireRole('super_admin'), (_req, res) => {
  const leads = db.prepare('SELECT * FROM crm_leads ORDER BY id DESC').all();
  res.json({ leads });
});

app.post('/api/crm/leads', requireAuth, requireRole('super_admin'), (req, res) => {
  const { name, phone, source, interestCourse, followUpDate, notes } = req.body || {};
  if (!name || !phone) {
    res.status(400).json({ error: 'Lead name and phone are required.' });
    return;
  }
  const resInsert = db
    .prepare(
      `INSERT INTO crm_leads (name, phone, source, interest_course, follow_up_date, notes)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      String(name).trim(),
      normalizeMobile(phone),
      String(source || 'In-Person'),
      String(interestCourse || 'Basic Computer'),
      String(followUpDate || new Date().toISOString().slice(0, 10)),
      String(notes || ''),
    );
  res.status(201).json({ ok: true, id: Number(resInsert.lastInsertRowid) });
});

app.put('/api/crm/leads/:id', requireAuth, requireRole('super_admin'), (req, res) => {
  const { status, notes } = req.body || {};
  db.prepare('UPDATE crm_leads SET status = COALESCE(?, status), notes = COALESCE(?, notes) WHERE id = ?').run(
    status ?? null,
    notes ?? null,
    Number(req.params.id),
  );
  res.json({ ok: true });
});

app.delete('/api/crm/leads/:id', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const leadId = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM crm_leads WHERE id = ?').get(leadId);
  if (!existing) {
    res.status(404).json({ error: 'CRM lead not found.' });
    return;
  }
  db.prepare('DELETE FROM crm_leads WHERE id = ?').run(leadId);
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'CRM_LEAD_DELETED',
    targetType: 'crm_lead',
    targetId: String(leadId),
  });
  res.json({ ok: true });
});

// ---------------- ENROLLMENTS, ATTENDANCE & QR ----------------
app.get('/api/enrollments', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'super_admin' || req.user!.role === 'teacher') {
    const rows = db.prepare('SELECT * FROM enrollments ORDER BY id DESC').all();
    res.json({ enrollments: rows });
    return;
  }
  const rows = db
    .prepare('SELECT * FROM enrollments WHERE student_user_id = ? ORDER BY id DESC')
    .all(req.user!.id);
  res.json({ enrollments: rows });
});

app.post('/api/enrollments', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const { studentUserId, courseId, batchCode, discountAmount } = req.body || {};
  const numericStudentId = Number(studentUserId);
  const cleanCourseId = String(courseId || '').trim();
  const cleanBatchCode = String(batchCode || '').trim();

  if (!numericStudentId || !cleanCourseId || !cleanBatchCode) {
    res.status(400).json({ error: 'Student, course, and batch code are required.' });
    return;
  }

  const trainee = db
    .prepare(
      'SELECT id, full_name, role, approval_status, student_id_code, primary_photo_id FROM users WHERE id = ?',
    )
    .get(numericStudentId) as
    | {
        id: number;
        full_name: string;
        role: string;
        approval_status: string;
        student_id_code: string | null;
        primary_photo_id: number | null;
      }
    | undefined;

  if (!trainee || trainee.role !== 'trainee') {
    res.status(404).json({ error: 'Target trainee account not found.' });
    return;
  }
  if (trainee.approval_status !== 'approved') {
    res.status(400).json({ error: 'Trainee account must be approved before batch enrollment.' });
    return;
  }

  const course = db
    .prepare("SELECT id, title_bn, offer_fee FROM courses WHERE id = ? AND status = 'active'")
    .get(cleanCourseId) as { id: string; title_bn: string; offer_fee: number } | undefined;
  if (!course) {
    res.status(404).json({ error: 'Active course not found.' });
    return;
  }

  const batch = db
    .prepare("SELECT id, batch_code, course_id, seats_left FROM batches WHERE batch_code = ? AND status != 'cancelled'")
    .get(cleanBatchCode) as { id: string; batch_code: string; course_id: string; seats_left: number } | undefined;
  if (!batch) {
    res.status(404).json({ error: 'Active batch not found.' });
    return;
  }
  if (Number(batch.seats_left) <= 0) {
    res.status(409).json({ error: `Batch ${batch.batch_code} has no remaining seats.` });
    return;
  }

  const existingEnr = db
    .prepare("SELECT id FROM enrollments WHERE student_user_id = ? AND course_id = ? AND status != 'dropped'")
    .get(trainee.id, course.id);
  if (existingEnr) {
    res.status(409).json({ error: 'Trainee is already enrolled in this course.' });
    return;
  }

  const totalFee = Number(course.offer_fee);
  const discount = Math.min(totalFee, Math.max(0, Number(discountAmount || 0)));
  const due = totalFee - discount;
  const studentCode = trainee.student_id_code || `OIT-STU-${26100 + trainee.id}`;

  const seatDecrement = db
    .prepare('UPDATE batches SET seats_left = seats_left - 1 WHERE batch_code = ? AND seats_left > 0')
    .run(batch.batch_code);
  if (seatDecrement.changes !== 1) {
    res.status(409).json({ error: `Batch ${batch.batch_code} is full.` });
    return;
  }
  db.prepare('UPDATE courses SET available_seats = MAX(0, available_seats - 1) WHERE id = ?').run(course.id);

  const ins = db
    .prepare(
      `INSERT INTO enrollments (student_user_id, student_id_code, student_name, course_id, course_title, batch_code, total_fee, discount_amount, paid_amount, due_amount, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'active')`,
    )
    .run(
      trainee.id,
      studentCode,
      trainee.full_name,
      course.id,
      course.title_bn,
      batch.batch_code,
      totalFee,
      discount,
      due,
    );
  const enrollmentId = Number(ins.lastInsertRowid);

  // Auto-generate Student ID Card for new manual enrollment
  const today = new Date();
  const issueDate = today.toISOString().slice(0, 10);
  const validObj = new Date(today);
  validObj.setMonth(validObj.getMonth() + 12);
  const validUntil = validObj.toISOString().slice(0, 10);
  const qrToken = `OIT-ID-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;

  db.prepare(`
    INSERT INTO student_id_cards (
      student_user_id, student_id_code, enrollment_id, photo_id, full_name,
      course_id, course_title, batch_code, admission_date, issue_date, valid_until,
      qr_token, status, issued_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VALID', ?)
  `).run(
    trainee.id,
    studentCode,
    enrollmentId,
    trainee.primary_photo_id ?? null,
    trainee.full_name,
    course.id,
    course.title_bn,
    batch.batch_code,
    issueDate,
    issueDate,
    validUntil,
    qrToken,
    req.user!.fullName,
  );

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'ENROLLMENT_CREATED',
    targetType: 'enrollment',
    targetId: String(enrollmentId),
    details: `${trainee.full_name} -> ${course.id} (${batch.batch_code}), seats_left=${batch.seats_left - 1}`,
  });

  createSmartNotification({
    notifType: 'enrollment_request',
    category: 'enrollment',
    priority: 'Normal',
    targetRole: 'admin_and_teacher',
    title: `নতুন কোর্স ভর্তি সম্পন্ন: ${trainee.full_name} (${batch.batch_code})`,
    body: `${trainee.full_name} (${studentCode}) — ${course.title_bn} (${batch.batch_code}) ব্যাচে ভর্তি হয়েছেন। অবশিষ্ট সিট: ${Math.max(0, Number(batch.seats_left) - 1)}।`,
    courseId: course.id,
    batchCode: batch.batch_code,
    studentUserId: trainee.id,
    studentName: trainee.full_name,
    studentIdCode: studentCode,
    relatedEntityType: 'enrollment',
    relatedEntityId: String(enrollmentId),
    actionTab: 'courses',
    statusLabel: 'Enrolled',
    dedupeKey: `enroll:${enrollmentId}`,
  });

  res.status(201).json({
    ok: true,
    id: enrollmentId,
    batchCode: batch.batch_code,
    seatsLeft: Math.max(0, Number(batch.seats_left) - 1),
    qrToken,
  });
});

app.get('/api/attendance', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'super_admin' || req.user!.role === 'teacher') {
    const rows = db.prepare('SELECT * FROM attendance ORDER BY att_date DESC, id DESC LIMIT 100').all();
    res.json({ attendance: rows });
    return;
  }
  const rows = db
    .prepare('SELECT * FROM attendance WHERE student_user_id = ? ORDER BY att_date DESC')
    .all(req.user!.id);
  res.json({ attendance: rows });
});

app.post('/api/attendance', requireAuth, requireRole('super_admin', 'teacher'), (req: AuthenticatedRequest, res) => {
  const { batchCode, studentUserId, studentName, attDate, status, correctionNote } = req.body || {};
  if (!batchCode || !studentUserId || !status) {
    res.status(400).json({ error: 'Batch, student, and attendance status are required.' });
    return;
  }
  const dateVal = String(attDate || new Date().toISOString().slice(0, 10));
  db.prepare(`
    INSERT INTO attendance (batch_code, student_user_id, student_name, att_date, status, marked_by, correction_note)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(batch_code, student_user_id, att_date)
    DO UPDATE SET status = excluded.status, correction_note = excluded.correction_note, marked_by = excluded.marked_by
  `).run(
    String(batchCode),
    Number(studentUserId),
    String(studentName || 'Trainee'),
    dateVal,
    String(status),
    req.user!.fullName,
    String(correctionNote || ''),
  );
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'ATTENDANCE_MARKED',
    targetType: 'attendance',
    targetId: `${batchCode}:${studentUserId}:${dateVal}`,
    details: `${status} ${correctionNote || ''}`,
  });
  checkAttendanceAnomalyForStudent({
    batchCode: String(batchCode),
    studentUserId: Number(studentUserId),
    studentName: String(studentName || 'Trainee'),
    attDate: dateVal,
    status: String(status),
  });
  res.status(201).json({ ok: true });
});

app.put('/api/attendance/:id', requireAuth, requireRole('super_admin', 'teacher'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM attendance WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Attendance record not found.' });
    return;
  }
  const { status, attDate, correctionNote } = req.body || {};
  const cleanNote = String(correctionNote || '').trim();
  if (cleanNote.length < 3) {
    res.status(400).json({ error: 'Correction reason (min 3 chars) is required for audit history.' });
    return;
  }
  const allowedStatus = ['Present', 'Absent', 'Late', 'Leave'].includes(String(status))
    ? String(status)
    : String(existing.status);
  const nextDate = attDate ? String(attDate).slice(0, 10) : String(existing.att_date);
  db.prepare(
    'UPDATE attendance SET status = ?, att_date = ?, correction_note = ?, marked_by = ? WHERE id = ?',
  ).run(allowedStatus, nextDate, cleanNote, req.user!.fullName, id);

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'ATTENDANCE_CORRECTED',
    targetType: 'attendance',
    targetId: String(id),
    details: JSON.stringify({
      studentName: existing.student_name,
      batchCode: existing.batch_code,
      reason: cleanNote,
      before: { status: existing.status, attDate: existing.att_date },
      after: { status: allowedStatus, attDate: nextDate },
    }),
  });
  res.json({ ok: true });
});

app.post('/api/attendance/qr-generate', requireAuth, requireRole('super_admin', 'teacher'), (req: AuthenticatedRequest, res) => {
  const { batchCode } = req.body || {};
  if (!batchCode) {
    res.status(400).json({ error: 'Batch code is required.' });
    return;
  }
  const token = `QR-${String(batchCode)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const expiresAt = Date.now() + 15 * 60_000;
  db.prepare('INSERT INTO qr_tokens (token, batch_code, expires_at, created_by) VALUES (?, ?, ?, ?)').run(
    token,
    String(batchCode),
    expiresAt,
    req.user!.fullName,
  );
  res.status(201).json({ token, batchCode, expiresAt });
});

app.post('/api/attendance/qr-checkin', requireAuth, requireRole('trainee'), (req: AuthenticatedRequest, res) => {
  const { token } = req.body || {};
  const qr = db.prepare('SELECT * FROM qr_tokens WHERE token = ?').get(String(token || '').trim()) as
    | { token: string; batch_code: string; expires_at: number }
    | undefined;
  if (!qr || qr.expires_at < Date.now()) {
    res.status(400).json({ error: 'QR attendance code is invalid or expired.' });
    return;
  }
  const enrolled = db
    .prepare("SELECT id FROM enrollments WHERE student_user_id = ? AND batch_code = ? AND status != 'dropped'")
    .get(req.user!.id, qr.batch_code);
  if (!enrolled) {
    res.status(403).json({ error: `You are not enrolled in batch ${qr.batch_code}.` });
    return;
  }
  const dateVal = new Date().toISOString().slice(0, 10);
  const info = db.prepare(`
    INSERT INTO attendance (batch_code, student_user_id, student_name, att_date, status, marked_by, correction_note)
    VALUES (?, ?, ?, ?, 'Present', 'QR Check-in', ?)
    ON CONFLICT(batch_code, student_user_id, att_date) DO NOTHING
  `).run(qr.batch_code, req.user!.id, req.user!.fullName, dateVal, `QR ${qr.token}`);
  res.json({
    ok: true,
    batchCode: qr.batch_code,
    date: dateVal,
    alreadyCheckedIn: Number(info.changes) === 0,
  });
});

// ---------------- FINANCE: PAYMENTS, RECEIPTS & EXPENSES ----------------
app.get('/api/finance/payments', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'super_admin') {
    const payments = db.prepare('SELECT * FROM payments ORDER BY id DESC').all();
    const expenses = db.prepare('SELECT * FROM expenses ORDER BY id DESC').all();
    res.json({ payments, expenses });
    return;
  }
  if (req.user!.role === 'trainee') {
    const payments = db
      .prepare('SELECT * FROM payments WHERE student_user_id = ? ORDER BY id DESC')
      .all(req.user!.id);
    res.json({ payments, expenses: [] });
    return;
  }
  res.status(403).json({ error: 'Financial records restricted.' });
});

app.post('/api/finance/payments', requireAuth, requireRole('super_admin', 'trainee'), (req: AuthenticatedRequest, res) => {
  const { enrollmentId, amount, method, txRef, note } = req.body || {};
  const numericAmount = Number(amount);
  if (!enrollmentId || !numericAmount || numericAmount <= 0) {
    res.status(400).json({ error: 'Valid enrollment and positive amount required.' });
    return;
  }
  const enrollment = db.prepare('SELECT * FROM enrollments WHERE id = ?').get(Number(enrollmentId)) as
    | { id: number; student_user_id: number; student_name: string; paid_amount: number; total_fee: number; discount_amount: number; due_amount: number }
    | undefined;
  if (!enrollment) {
    res.status(404).json({ error: 'Enrollment not found.' });
    return;
  }
  if (req.user!.role === 'trainee' && enrollment.student_user_id !== req.user!.id) {
    res.status(403).json({ error: 'Cannot submit payment for another student.' });
    return;
  }

  const remainingDue = Math.max(0, enrollment.total_fee - enrollment.discount_amount - enrollment.paid_amount);
  if (numericAmount > remainingDue) {
    res.status(400).json({
      error: `Payment amount (BDT ${numericAmount}) exceeds remaining due balance (BDT ${remainingDue}).`,
    });
    return;
  }

  const receiptNo = `OIT-RCP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const status = req.user!.role === 'super_admin' ? 'verified' : 'pending_verification';

  db.prepare(`
    INSERT INTO payments (receipt_no, enrollment_id, student_user_id, student_name, amount, method, tx_ref, status, note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    receiptNo,
    enrollment.id,
    enrollment.student_user_id,
    enrollment.student_name,
    numericAmount,
    String(method || 'Cash'),
    String(txRef || ''),
    status,
    String(note || ''),
  );

  if (status === 'verified') {
    const nextPaid = enrollment.paid_amount + numericAmount;
    const nextDue = Math.max(0, enrollment.total_fee - enrollment.discount_amount - nextPaid);
    db.prepare('UPDATE enrollments SET paid_amount = ?, due_amount = ? WHERE id = ?').run(
      nextPaid,
      nextDue,
      enrollment.id,
    );
  }

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'PAYMENT_RECORDED',
    targetType: 'payment',
    targetId: receiptNo,
    details: `৳${numericAmount} (${status})`,
  });

  const enrFull = db
    .prepare('SELECT student_id_code, course_id, course_title, batch_code FROM enrollments WHERE id = ?')
    .get(enrollment.id) as
    | { student_id_code: string; course_id: string; course_title: string; batch_code: string }
    | undefined;

  createSmartNotification({
    notifType: 'payment_received',
    category: 'payment',
    priority: status === 'pending_verification' ? 'Important' : 'Normal',
    targetRole: 'super_admin',
    title:
      status === 'pending_verification'
        ? `পেমেন্ট যাচাই অনুরোধ: ৳${numericAmount} (${enrollment.student_name})`
        : `পেমেন্ট গৃহীত: ৳${numericAmount} (${receiptNo})`,
    body: `${enrollment.student_name} (${enrFull?.student_id_code || ''}) — ${enrFull?.course_title || ''} (${enrFull?.batch_code || ''}) বাবদ ${String(method || 'Cash')} মাধ্যমে ৳${numericAmount} জমা হয়েছে (${status})।`,
    courseId: enrFull?.course_id || '',
    batchCode: enrFull?.batch_code || '',
    studentUserId: enrollment.student_user_id,
    studentName: enrollment.student_name,
    studentIdCode: enrFull?.student_id_code || '',
    relatedEntityType: 'payment',
    relatedEntityId: receiptNo,
    actionTab: 'finance',
    statusLabel: status === 'pending_verification' ? 'Pending Verification' : 'Verified',
    dedupeKey: `pay_rec:${receiptNo}`,
  });

  res.status(201).json({ ok: true, receiptNo, status });
});

app.put('/api/finance/payments/:id', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { status } = req.body || {};
  const allowedStatuses = ['pending_verification', 'verified', 'rejected', 'refunded'];
  if (!allowedStatuses.includes(String(status))) {
    res.status(400).json({ error: 'Invalid payment status.' });
    return;
  }
  const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(id) as
    | { id: number; receipt_no: string; enrollment_id: number; student_user_id: number; student_name: string; amount: number; status: string }
    | undefined;
  if (!payment) {
    res.status(404).json({ error: 'Payment not found.' });
    return;
  }
  const enrollment = db.prepare('SELECT * FROM enrollments WHERE id = ?').get(payment.enrollment_id) as
    | { id: number; student_id_code: string; course_id: string; batch_code: string; paid_amount: number; total_fee: number; discount_amount: number }
    | undefined;

  if (payment.status !== 'verified' && status === 'verified' && enrollment) {
    const remainingDue = Math.max(0, enrollment.total_fee - enrollment.discount_amount - enrollment.paid_amount);
    if (payment.amount > remainingDue) {
      res.status(400).json({
        error: `Cannot verify payment of BDT ${payment.amount}; remaining due is BDT ${remainingDue}.`,
      });
      return;
    }
    const nextPaid = enrollment.paid_amount + payment.amount;
    const nextDue = Math.max(0, enrollment.total_fee - enrollment.discount_amount - nextPaid);
    db.prepare('UPDATE enrollments SET paid_amount = ?, due_amount = ? WHERE id = ?').run(
      nextPaid,
      nextDue,
      enrollment.id,
    );
  } else if (payment.status === 'verified' && (status === 'refunded' || status === 'rejected') && enrollment) {
    const nextPaid = Math.max(0, enrollment.paid_amount - payment.amount);
    const nextDue = Math.max(0, enrollment.total_fee - enrollment.discount_amount - nextPaid);
    db.prepare('UPDATE enrollments SET paid_amount = ?, due_amount = ? WHERE id = ?').run(
      nextPaid,
      nextDue,
      enrollment.id,
    );
  }

  db.prepare('UPDATE payments SET status = ? WHERE id = ?').run(String(status), id);
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: `PAYMENT_${String(status).toUpperCase()}`,
    targetType: 'payment',
    targetId: payment.receipt_no,
  });

  createSmartNotification({
    notifType: 'payment_received',
    category: 'payment',
    priority: status === 'rejected' || status === 'refunded' ? 'Important' : 'Normal',
    targetRole: 'trainee',
    targetUserId: payment.student_user_id,
    title: `পেমেন্ট স্ট্যাটাস আপডেট (${payment.receipt_no}): ${status}`,
    body: `${payment.student_name} — আপনার ৳${payment.amount} টাকার রসিদ (${payment.receipt_no}) স্ট্যাটাস "${status}" হিসেবে হালনাগাদ হয়েছে।`,
    courseId: enrollment?.course_id || '',
    batchCode: enrollment?.batch_code || '',
    studentUserId: payment.student_user_id,
    studentName: payment.student_name,
    studentIdCode: enrollment?.student_id_code || '',
    relatedEntityType: 'payment',
    relatedEntityId: payment.receipt_no,
    actionTab: 'finance',
    statusLabel: String(status),
  });

  res.json({ ok: true });
});

app.post('/api/finance/expenses', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const { category, title, vendor, amount, expenseDate, note } = req.body || {};
  if (!title || !amount || Number(amount) <= 0) {
    res.status(400).json({ error: 'Expense title and positive amount required.' });
    return;
  }
  db.prepare(`
    INSERT INTO expenses (category, title, vendor, amount, expense_date, approved_by, note)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    String(category || 'Operations'),
    String(title).trim(),
    String(vendor || ''),
    Number(amount),
    String(expenseDate || new Date().toISOString().slice(0, 10)),
    req.user!.fullName,
    String(note || ''),
  );
  res.status(201).json({ ok: true });
});

// ---------------- EXAMS, QUESTION BANK, TIMED ATTEMPTS, ANSWER REVIEW & MEDIA ----------------
registerExamRoutes(app);

// ---------------- STUDENT ID CARDS (AUTO-GENERATED, REISSUE, SUSPEND, REVOKE) ----------------
app.get('/api/id-cards', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const rows =
    req.user!.role === 'trainee'
      ? db
          .prepare(
            `SELECT c.*, sp.photo_uuid, sp.status AS photo_status, sp.review_note AS photo_review_note
             FROM student_id_cards c
             LEFT JOIN student_photos sp ON sp.id = c.photo_id
             WHERE c.student_user_id = ?
             ORDER BY c.id DESC`,
          )
          .all(req.user!.id)
      : db
          .prepare(
            `SELECT c.*, sp.photo_uuid, sp.status AS photo_status, sp.review_note AS photo_review_note
             FROM student_id_cards c
             LEFT JOIN student_photos sp ON sp.id = c.photo_id
             ORDER BY c.id DESC`,
          )
          .all();
  res.json({ idCards: rows });
});

app.post('/api/admin/id-cards/generate', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const { enrollmentId, isReissue } = req.body || {};
  const enr = db
    .prepare(
      `SELECT e.*, u.primary_photo_id
       FROM enrollments e
       JOIN users u ON u.id = e.student_user_id
       WHERE e.id = ?`,
    )
    .get(Number(enrollmentId)) as
    | {
        id: number;
        student_user_id: number;
        student_id_code: string;
        student_name: string;
        course_id: string;
        course_title: string;
        batch_code: string;
        enrolled_at: string;
        primary_photo_id: number | null;
      }
    | undefined;

  if (!enr) {
    res.status(404).json({ error: 'Enrollment not found.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, reissue_count FROM student_id_cards WHERE enrollment_id = ? ORDER BY id DESC LIMIT 1')
    .get(enr.id) as { id: number; reissue_count: number } | undefined;

  const newQrToken = `OIT-ID-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
  const today = new Date();
  const issueDate = today.toISOString().slice(0, 10);
  const validObj = new Date(today);
  validObj.setMonth(validObj.getMonth() + 12);
  const validUntil = validObj.toISOString().slice(0, 10);

  if (existing) {
    const nextCount = isReissue ? existing.reissue_count + 1 : existing.reissue_count;
    db.prepare(
      `UPDATE student_id_cards
       SET photo_id = COALESCE(?, photo_id), qr_token = ?, issue_date = ?, valid_until = ?,
           status = 'VALID', status_reason = '', reissue_count = ?, updated_at = datetime('now')
       WHERE id = ?`,
    ).run(enr.primary_photo_id, newQrToken, issueDate, validUntil, nextCount, existing.id);

    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: isReissue ? 'ID_CARD_REISSUED' : 'ID_CARD_REGENERATED',
      targetType: 'student_id_card',
      targetId: enr.student_id_code,
      details: `New QR Token ${newQrToken}`,
    });
    res.json({ ok: true, qrToken: newQrToken });
    return;
  }

  db.prepare(`
    INSERT INTO student_id_cards (
      student_user_id, student_id_code, enrollment_id, photo_id, full_name,
      course_id, course_title, batch_code, admission_date, issue_date, valid_until,
      qr_token, status, issued_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VALID', ?)
  `).run(
    enr.student_user_id,
    enr.student_id_code,
    enr.id,
    enr.primary_photo_id,
    enr.student_name,
    enr.course_id,
    enr.course_title,
    enr.batch_code,
    String(enr.enrolled_at || issueDate).slice(0, 10),
    issueDate,
    validUntil,
    newQrToken,
    req.user!.fullName,
  );

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'ID_CARD_GENERATED',
    targetType: 'student_id_card',
    targetId: enr.student_id_code,
    details: `QR Token ${newQrToken}`,
  });

  res.status(201).json({ ok: true, qrToken: newQrToken });
});

app.put('/api/admin/id-cards/:id/status', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const cardId = Number(req.params.id);
  const { status, reason } = req.body || {};
  const safeStatus = ['VALID', 'SUSPENDED', 'REVOKED'].includes(status) ? status : 'VALID';
  const card = db.prepare('SELECT student_id_code FROM student_id_cards WHERE id = ?').get(cardId) as
    | { student_id_code: string }
    | undefined;
  if (!card) {
    res.status(404).json({ error: 'ID Card not found.' });
    return;
  }

  db.prepare(
    "UPDATE student_id_cards SET status = ?, status_reason = ?, updated_at = datetime('now') WHERE id = ?",
  ).run(safeStatus, String(reason || ''), cardId);

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: `ID_CARD_${safeStatus}`,
    targetType: 'student_id_card',
    targetId: card.student_id_code,
    details: String(reason || ''),
  });
  res.json({ ok: true });
});

// ---------------- CERTIFICATES, ELIGIBILITY & TEMPLATES ----------------
app.get('/api/certificates', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const rows =
    req.user!.role === 'trainee'
      ? db
          .prepare(
            `SELECT c.*, sp.photo_uuid, sp.status AS photo_status
             FROM certificates c
             LEFT JOIN student_photos sp ON sp.id = c.photo_id
             WHERE c.student_user_id = ? OR c.student_id_code = ?
             ORDER BY c.id DESC`,
          )
          .all(req.user!.id, req.user!.studentIdCode || '')
      : db
          .prepare(
            `SELECT c.*, sp.photo_uuid, sp.status AS photo_status
             FROM certificates c
             LEFT JOIN student_photos sp ON sp.id = c.photo_id
             ORDER BY c.id DESC`,
          )
          .all();
  res.json({ certificates: rows });
});

app.get('/api/admin/certificates/eligibility', requireAuth, requireRole('super_admin', 'teacher'), (_req, res) => {
  const criteriaRow = db
    .prepare("SELECT value_json FROM cms_settings WHERE key = 'cert_eligibility_criteria'")
    .get() as { value_json: string } | undefined;
  const criteria = criteriaRow
    ? JSON.parse(criteriaRow.value_json)
    : { minAttendancePct: 75, requireExamPass: true, requireFullFeePaid: false };

  const enrollments = db
    .prepare(
      `SELECT e.*, u.primary_photo_id, sp.photo_uuid, sp.status AS photo_status, c.duration_en
       FROM enrollments e
       JOIN users u ON u.id = e.student_user_id
       LEFT JOIN student_photos sp ON sp.id = u.primary_photo_id
       LEFT JOIN courses c ON c.id = e.course_id
       ORDER BY e.id DESC`,
    )
    .all() as Record<string, unknown>[];

  const enriched = enrollments.map((enr) => {
    const attAll = db
      .prepare('SELECT status FROM attendance WHERE student_user_id = ? AND batch_code = ?')
      .all(Number(enr.student_user_id), String(enr.batch_code)) as { status: string }[];
    const present = attAll.filter((a) => a.status === 'Present' || a.status === 'Late').length;
    const attendancePct = attAll.length > 0 ? Math.round((present / attAll.length) * 100) : 0;

    const approvalClause = criteria.requireAdminApproval !== false ? 'AND er.approved_by_admin = 1' : '';
    const passedExam = db
      .prepare(
        `SELECT er.grade, er.marks_obtained
         FROM exam_results er
         JOIN exams ex ON ex.id = er.exam_id
         WHERE er.student_user_id = ? AND er.passed = 1 ${approvalClause}
           AND (ex.course_id = ? OR ex.batch_code = ?)
         ORDER BY er.id DESC LIMIT 1`,
      )
      .get(Number(enr.student_user_id), String(enr.course_id), String(enr.batch_code)) as
      | { grade: string; marks_obtained: number }
      | undefined;

    const hasCert = db
      .prepare("SELECT serial, status FROM certificates WHERE enrollment_id = ? AND status = 'Valid'")
      .get(Number(enr.id)) as { serial: string; status: string } | undefined;

    const feeCleared = Number(enr.due_amount || 0) <= 0;
    const photoApproved = enr.photo_status === 'approved';
    const eligible =
      attendancePct >= Number(criteria.minAttendancePct || 0) &&
      (!criteria.requireExamPass || Boolean(passedExam)) &&
      (!criteria.requireFullFeePaid || feeCleared);

    return {
      enrollmentId: enr.id,
      studentUserId: enr.student_user_id,
      studentIdCode: enr.student_id_code,
      studentName: enr.student_name,
      courseTitle: enr.course_title,
      duration: enr.duration_en || '2 Months',
      batchCode: enr.batch_code,
      attendancePct,
      attendanceClasses: attAll.length,
      passedExam: Boolean(passedExam),
      bestGrade: passedExam?.grade || 'A+',
      feeCleared,
      dueAmount: enr.due_amount,
      photoId: enr.primary_photo_id,
      photoUuid: enr.photo_uuid,
      photoApproved,
      eligible,
      issuedSerial: hasCert?.serial || null,
    };
  });

  res.json({ criteria, candidates: enriched });
});

app.post('/api/certificates', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const {
    enrollmentId,
    studentUserId,
    studentIdCode,
    studentName,
    courseTitle,
    duration,
    grade,
    completionDate,
  } = req.body || {};

  let resolvedUserId: number | null = studentUserId ? Number(studentUserId) : null;
  let resolvedPhotoId: number | null = null;
  let resolvedStudentCode = String(studentIdCode || '').trim();
  let resolvedStudentName = String(studentName || '').trim();
  let resolvedCourseTitle = String(courseTitle || '').trim();
  let resolvedDuration = String(duration || '2 Months').trim();
  let resolvedEnrollmentId: number | null = enrollmentId ? Number(enrollmentId) : null;

  if (resolvedEnrollmentId) {
    const enr = db
      .prepare(
        `SELECT e.*, u.primary_photo_id, c.duration_en
         FROM enrollments e
         JOIN users u ON u.id = e.student_user_id
         LEFT JOIN courses c ON c.id = e.course_id
         WHERE e.id = ?`,
      )
      .get(resolvedEnrollmentId) as Record<string, unknown> | undefined;
    if (!enr) {
      res.status(404).json({ error: 'Enrollment not found.' });
      return;
    }
    resolvedUserId = Number(enr.student_user_id);
    resolvedPhotoId = enr.primary_photo_id ? Number(enr.primary_photo_id) : null;
    resolvedStudentCode = String(enr.student_id_code);
    resolvedStudentName = String(enr.student_name);
    resolvedCourseTitle = String(enr.course_title);
    resolvedDuration = String(enr.duration_en || resolvedDuration);
    db.prepare("UPDATE enrollments SET status = 'completed' WHERE id = ?").run(resolvedEnrollmentId);
  } else if (resolvedUserId || resolvedStudentCode) {
    const userRow = db
      .prepare('SELECT id, primary_photo_id, student_id_code, full_name FROM users WHERE id = ? OR student_id_code = ?')
      .get(resolvedUserId || -1, resolvedStudentCode) as
      | { id: number; primary_photo_id: number | null; student_id_code: string | null; full_name: string }
      | undefined;
    if (userRow) {
      resolvedUserId = userRow.id;
      resolvedPhotoId = userRow.primary_photo_id;
      resolvedStudentCode = userRow.student_id_code || resolvedStudentCode;
      resolvedStudentName = resolvedStudentName || userRow.full_name;
    }
  }

  if (!resolvedStudentName || !resolvedCourseTitle) {
    res.status(400).json({ error: 'Student name and course title are required.' });
    return;
  }

  const serial = `OIT-CERT-2026-${Math.floor(100 + Math.random() * 899)}`;
  const qrToken = `OIT-CRT-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
  const issueDate = new Date().toISOString().slice(0, 10);
  const compDate = String(completionDate || issueDate);

  db.prepare(`
    INSERT INTO certificates (
      serial, qr_token, enrollment_id, student_user_id, photo_id,
      student_id_code, student_name, course_title, duration,
      completion_date, issue_date, grade, status, approved_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Valid', ?)
  `).run(
    serial,
    qrToken,
    resolvedEnrollmentId,
    resolvedUserId,
    resolvedPhotoId,
    resolvedStudentCode || 'OIT-STU-26001',
    resolvedStudentName,
    resolvedCourseTitle,
    resolvedDuration,
    compDate,
    issueDate,
    String(grade || 'A+'),
    INSTITUTION_INFO.ceoName,
  );

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'CERTIFICATE_ISSUED',
    targetType: 'certificate',
    targetId: serial,
    details: `QR ${qrToken} (Photo ID: ${resolvedPhotoId ?? 'none'})`,
  });
  res.status(201).json({ ok: true, serial, qrToken, photoId: resolvedPhotoId });
});

app.post('/api/admin/certificates/:serial/reissue', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const serial = String(req.params.serial);
  const cert = db.prepare('SELECT id, student_user_id, photo_id, reissue_count FROM certificates WHERE serial = ?').get(serial) as
    | { id: number; student_user_id: number | null; photo_id: number | null; reissue_count: number }
    | undefined;
  if (!cert) {
    res.status(404).json({ error: 'Certificate not found.' });
    return;
  }
  const nextQr = `OIT-CRT-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
  const today = new Date().toISOString().slice(0, 10);
  let photoId = cert.photo_id;
  if (!photoId && cert.student_user_id) {
    const u = db.prepare('SELECT primary_photo_id FROM users WHERE id = ?').get(cert.student_user_id) as
      | { primary_photo_id: number | null }
      | undefined;
    photoId = u?.primary_photo_id ?? null;
  }

  db.prepare(
    "UPDATE certificates SET qr_token = ?, photo_id = ?, issue_date = ?, status = 'Valid', revoke_reason = '', reissue_count = ? WHERE id = ?",
  ).run(nextQr, photoId, today, (cert.reissue_count || 0) + 1, cert.id);

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'CERTIFICATE_REISSUED',
    targetType: 'certificate',
    targetId: serial,
    details: `New QR ${nextQr}`,
  });
  res.json({ ok: true, qrToken: nextQr });
});

app.put('/api/certificates/:serial/status', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const serial = String(req.params.serial);
  const { status, revokeReason } = req.body || {};
  db.prepare('UPDATE certificates SET status = ?, revoke_reason = ? WHERE serial = ?').run(
    status === 'Revoked' ? 'Revoked' : 'Valid',
    String(revokeReason || ''),
    serial,
  );
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: `CERTIFICATE_${String(status).toUpperCase()}`,
    targetType: 'certificate',
    targetId: serial,
    details: String(revokeReason || ''),
  });
  res.json({ ok: true });
});

app.get('/api/admin/templates', requireAuth, requireRole('super_admin'), (_req, res) => {
  const readKey = (k: string) => {
    const row = db.prepare('SELECT value_json FROM cms_settings WHERE key = ?').get(k) as
      | { value_json: string }
      | undefined;
    return row ? JSON.parse(row.value_json) : {};
  };
  res.json({
    idCardTemplate: readKey('id_card_template'),
    certificateTemplate: readKey('certificate_template'),
    eligibilityCriteria: readKey('cert_eligibility_criteria'),
  });
});

app.put('/api/admin/templates', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const { idCardTemplate, certificateTemplate, eligibilityCriteria } = req.body || {};
  const upsert = (key: string, val: unknown) => {
    if (!val || typeof val !== 'object') return;
    db.prepare(
      `INSERT INTO cms_settings (key, value_json, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
    ).run(key, JSON.stringify(val));
  };
  upsert('id_card_template', idCardTemplate);
  upsert('certificate_template', certificateTemplate);
  upsert('cert_eligibility_criteria', eligibilityCriteria);
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'TEMPLATES_AND_CRITERIA_UPDATED',
    targetType: 'settings',
    targetId: 'id_cert_templates',
  });
  res.json({ ok: true });
});

// ---------------- LMS: MATERIALS, ASSIGNMENTS, TYPING & MOUSE PRACTICE ----------------
app.get('/api/lms/materials', requireAuth, requireApproved, (_req, res) => {
  res.json({ materials: db.prepare('SELECT * FROM materials ORDER BY id DESC').all() });
});

app.post('/api/lms/materials', requireAuth, requireRole('super_admin', 'teacher'), (req: AuthenticatedRequest, res) => {
  const { courseId, title, materialType, description, resourceLink } = req.body || {};
  if (!title || !materialType) {
    res.status(400).json({ error: 'Title and type are required.' });
    return;
  }
  db.prepare(`
    INSERT INTO materials (course_id, title, material_type, description, resource_link, uploaded_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    String(courseId || 'basic-computer'),
    String(title).trim(),
    String(materialType),
    String(description || ''),
    String(resourceLink || ''),
    req.user!.fullName,
  );
  res.status(201).json({ ok: true });
});

app.get('/api/lms/assignments', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const assignments = db.prepare('SELECT * FROM assignments ORDER BY id DESC').all();
  const submissions =
    req.user!.role === 'trainee'
      ? db.prepare('SELECT * FROM submissions WHERE student_user_id = ? ORDER BY id DESC').all(req.user!.id)
      : db.prepare('SELECT * FROM submissions ORDER BY id DESC').all();
  res.json({ assignments, submissions });
});

app.post('/api/lms/assignments', requireAuth, requireRole('super_admin', 'teacher'), (req: AuthenticatedRequest, res) => {
  const { courseId, batchCode, title, instructions, dueDate, maxMarks } = req.body || {};
  if (!title || !instructions) {
    res.status(400).json({ error: 'Assignment title and instructions required.' });
    return;
  }
  const cleanCourseId = String(courseId || 'basic-computer').trim();
  const cleanBatchCode = String(batchCode || 'BC-2605').trim();
  const cleanTitle = String(title).trim();
  const cleanDue = String(dueDate || '2026-12-20').trim();
  const info = db.prepare(`
    INSERT INTO assignments (course_id, batch_code, title, instructions, due_date, max_marks, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    cleanCourseId,
    cleanBatchCode,
    cleanTitle,
    String(instructions).trim(),
    cleanDue,
    Math.max(1, Number(maxMarks || 100)),
    req.user!.fullName,
  );
  const assignmentId = Number(info.lastInsertRowid);

  createSmartNotification({
    notifType: 'homework_created',
    category: 'homework',
    priority: 'Normal',
    targetRole: 'admin_and_teacher',
    title: `নতুন হোমওয়ার্ক নির্ধারিত: ${cleanTitle}`,
    body: `${req.user!.fullName} ${cleanBatchCode} ব্যাচের জন্য "${cleanTitle}" হোমওয়ার্ক যুক্ত করেছেন (শেষ তারিখ: ${cleanDue})।`,
    courseId: cleanCourseId,
    batchCode: cleanBatchCode,
    teacherUserId: req.user!.id,
    teacherName: req.user!.fullName,
    relatedEntityType: 'assignment',
    relatedEntityId: String(assignmentId),
    actionTab: 'lms',
    statusLabel: 'Assigned',
    dedupeKey: `hw_created_staff:${assignmentId}`,
  });

  const batchStudents = db
    .prepare("SELECT DISTINCT student_user_id, student_name, student_id_code FROM enrollments WHERE UPPER(batch_code) = UPPER(?) AND status = 'active'")
    .all(cleanBatchCode) as Array<{ student_user_id: number; student_name: string; student_id_code: string }>;
  for (const stu of batchStudents) {
    createSmartNotification({
      notifType: 'homework_created',
      category: 'homework',
      priority: 'Normal',
      targetRole: 'trainee',
      targetUserId: stu.student_user_id,
      title: `নতুন হোমওয়ার্ক: ${cleanTitle}`,
      body: `${req.user!.fullName} আপনার ব্যাচে (${cleanBatchCode}) "${cleanTitle}" অ্যাসাইনমেন্ট দিয়েছেন। জমাদানের শেষ তারিখ: ${cleanDue}।`,
      courseId: cleanCourseId,
      batchCode: cleanBatchCode,
      teacherUserId: req.user!.id,
      teacherName: req.user!.fullName,
      studentUserId: stu.student_user_id,
      studentName: stu.student_name,
      studentIdCode: stu.student_id_code || '',
      relatedEntityType: 'assignment',
      relatedEntityId: String(assignmentId),
      actionTab: 'lms',
      statusLabel: 'New Assignment',
      dedupeKey: `hw_created_stu:${assignmentId}:${stu.student_user_id}`,
    });
  }

  res.status(201).json({ ok: true, id: assignmentId });
});

app.post('/api/lms/submissions', requireAuth, requireRole('trainee'), (req: AuthenticatedRequest, res) => {
  const { assignmentId, answerText, attachmentName } = req.body || {};
  if (!assignmentId || !answerText || !String(answerText).trim()) {
    res.status(400).json({ error: 'Assignment ID and answer text are required.' });
    return;
  }
  const assignment = db
    .prepare('SELECT id, course_id, batch_code, title, due_date, created_by FROM assignments WHERE id = ?')
    .get(Number(assignmentId)) as
    | { id: number; course_id: string; batch_code: string; title: string; due_date: string; created_by: string }
    | undefined;
  if (!assignment) {
    res.status(404).json({ error: 'Assignment not found.' });
    return;
  }
  const priorSub = db
    .prepare('SELECT id, status FROM submissions WHERE assignment_id = ? AND student_user_id = ?')
    .get(Number(assignmentId), req.user!.id) as { id: number; status: string } | undefined;

  const todayIso = new Date().toISOString().slice(0, 10);
  const isLate = Boolean(assignment.due_date && /^\d{4}-\d{2}-\d{2}/.test(assignment.due_date) && todayIso > assignment.due_date.slice(0, 10));
  const isResubmit = Boolean(priorSub);
  const submitStatus = isLate ? 'Late' : 'Submitted';
  const displayStatusLabel = isResubmit
    ? isLate
      ? 'Late Resubmitted'
      : 'Resubmitted'
    : submitStatus;

  db.prepare(`
    INSERT INTO submissions (assignment_id, student_user_id, student_name, answer_text, attachment_name, status)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(assignment_id, student_user_id)
    DO UPDATE SET answer_text = excluded.answer_text, attachment_name = excluded.attachment_name, status = excluded.status, submitted_at = datetime('now')
  `).run(
    Number(assignmentId),
    req.user!.id,
    req.user!.fullName,
    String(answerText).trim(),
    String(attachmentName || ''),
    submitStatus,
  );
  const row = db
    .prepare('SELECT id FROM submissions WHERE assignment_id = ? AND student_user_id = ?')
    .get(Number(assignmentId), req.user!.id) as { id: number };

  createSmartNotification({
    notifType: isLate ? 'homework_late' : 'homework_submitted',
    category: 'homework',
    priority: isLate || priorSub?.status === 'Revision Required' ? 'Important' : 'Normal',
    targetRole: 'admin_and_teacher',
    title: isResubmit
      ? `হোমওয়ার্ক পুনঃজমা (Resubmitted): ${req.user!.fullName}`
      : isLate
        ? `দেরিতে হোমওয়ার্ক জমা (Late): ${req.user!.fullName}`
        : `নতুন হোমওয়ার্ক জমা: ${req.user!.fullName}`,
    body: `${req.user!.fullName} (${req.user!.studentIdCode || ''}) — "${assignment.title}" (${assignment.batch_code}) অ্যাসাইনমেন্ট ${isResubmit ? 'পুনরায় ' : ''}জমা দিয়েছেন${isLate ? ` (নির্ধারিত তারিখ ছিল: ${assignment.due_date})` : ''}।`,
    courseId: assignment.course_id,
    batchCode: assignment.batch_code,
    teacherName: assignment.created_by,
    studentUserId: req.user!.id,
    studentName: req.user!.fullName,
    studentIdCode: req.user!.studentIdCode || '',
    relatedEntityType: 'submission',
    relatedEntityId: String(row.id),
    actionTab: 'lms',
    statusLabel: displayStatusLabel,
    dedupeKey: `hw_sub:${assignment.id}:${req.user!.id}:${displayStatusLabel}`,
    dedupeWindowMinutes: 15,
  });

  res.status(201).json({ ok: true, id: row.id, status: submitStatus, isLate, isResubmitted: isResubmit });
});

app.put('/api/lms/submissions/:id/grade', requireAuth, requireRole('super_admin', 'teacher'), (req: AuthenticatedRequest, res) => {
  const subId = Number(req.params.id);
  const { marks, feedback, status } = req.body || {};
  const sub = db
    .prepare(
      `SELECT s.id, s.student_user_id, s.student_name, a.id AS assignment_id, a.title AS assignment_title, a.course_id, a.batch_code, a.max_marks
       FROM submissions s
       JOIN assignments a ON a.id = s.assignment_id
       WHERE s.id = ?`,
    )
    .get(subId) as
    | {
        id: number;
        student_user_id: number;
        student_name: string;
        assignment_id: number;
        assignment_title: string;
        course_id: string;
        batch_code: string;
        max_marks: number;
      }
    | undefined;
  if (!sub) {
    res.status(404).json({ error: 'Submission not found.' });
    return;
  }
  const numericMarks = Number(marks ?? 0);
  if (!Number.isFinite(numericMarks) || numericMarks < 0 || numericMarks > sub.max_marks) {
    res.status(400).json({ error: `Marks must be between 0 and ${sub.max_marks}.` });
    return;
  }
  const nextStatus = String(status || 'Graded');
  const isRevision = nextStatus.toLowerCase().includes('revision');
  db.prepare('UPDATE submissions SET marks = ?, feedback = ?, status = ? WHERE id = ?').run(
    numericMarks,
    String(feedback || ''),
    nextStatus,
    subId,
  );
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'ASSIGNMENT_SUBMISSION_GRADED',
    targetType: 'submission',
    targetId: String(subId),
    details: `${numericMarks}/${sub.max_marks} (${nextStatus})`,
  });

  createSmartNotification({
    notifType: isRevision ? 'homework_revision' : 'homework_graded',
    category: 'homework',
    priority: isRevision ? 'Important' : 'Normal',
    targetRole: 'trainee',
    targetUserId: sub.student_user_id,
    title: isRevision
      ? `হোমওয়ার্ক সংশোধন প্রয়োজন (${nextStatus}): ${sub.assignment_title}`
      : `হোমওয়ার্ক মূল্যায়ন (${nextStatus}): ${sub.assignment_title}`,
    body: `${req.user!.fullName} আপনার "${sub.assignment_title}" জমাটি মূল্যায়ন করেছেন — নম্বর: ${numericMarks}/${sub.max_marks}${feedback ? ` · মন্তব্য: ${String(feedback)}` : ''}।`,
    courseId: sub.course_id,
    batchCode: sub.batch_code,
    teacherUserId: req.user!.id,
    teacherName: req.user!.fullName,
    studentUserId: sub.student_user_id,
    studentName: sub.student_name,
    relatedEntityType: 'submission',
    relatedEntityId: String(subId),
    actionTab: 'lms',
    statusLabel: nextStatus,
    dedupeKey: `hw_grade_stu:${subId}:${numericMarks}:${nextStatus}`,
    dedupeWindowMinutes: 5,
  });
  createSmartNotification({
    notifType: isRevision ? 'homework_revision' : 'homework_graded',
    category: 'homework',
    priority: isRevision ? 'Important' : 'Normal',
    targetRole: 'super_admin',
    title: isRevision
      ? `হোমওয়ার্ক সংশোধন নির্দেশ: ${sub.student_name}`
      : `হোমওয়ার্ক নম্বর প্রদান: ${sub.student_name}`,
    body: `${req.user!.fullName} — "${sub.assignment_title}" (${sub.batch_code})-এ ${sub.student_name}-কে ${numericMarks}/${sub.max_marks} (${nextStatus}) প্রদান করেছেন।`,
    courseId: sub.course_id,
    batchCode: sub.batch_code,
    teacherUserId: req.user!.id,
    teacherName: req.user!.fullName,
    studentUserId: sub.student_user_id,
    studentName: sub.student_name,
    relatedEntityType: 'submission',
    relatedEntityId: String(subId),
    actionTab: 'lms',
    statusLabel: nextStatus,
    dedupeKey: `hw_grade_adm:${subId}:${numericMarks}:${nextStatus}`,
    dedupeWindowMinutes: 5,
  });

  res.json({ ok: true });
});

app.get('/api/lms/practice-logs', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const logs = db
    .prepare('SELECT * FROM practice_logs WHERE student_user_id = ? ORDER BY id DESC LIMIT 20')
    .all(req.user!.id);
  res.json({ logs });
});

app.post('/api/lms/practice-logs', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const { appType, lessonName, scoreValue, accuracy, mistakes } = req.body || {};
  db.prepare(`
    INSERT INTO practice_logs (student_user_id, app_type, lesson_name, score_value, accuracy, mistakes)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    req.user!.id,
    appType === 'mouse' ? 'mouse' : 'typing',
    String(lessonName || 'Lesson 1'),
    Number(scoreValue || 0),
    Number(accuracy || 100),
    Number(mistakes || 0),
  );
  res.status(201).json({ ok: true });
});

// ---------------- CHAT & NOTIFICATIONS (Privacy: phones hidden by default) ----------------
app.get('/api/chat/messages', requireAuth, requireApproved, (req, res) => {
  const channel = String(req.query.channel || 'batch');
  const messages = db
    .prepare(
      `SELECT id, channel, sender_id, sender_name, sender_role, message, is_deleted, created_at
       FROM chat_messages WHERE channel = ? ORDER BY id ASC LIMIT 100`,
    )
    .all(channel);
  res.json({ messages });
});

app.post('/api/chat/messages', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const { channel, message } = req.body || {};
  if (!message || String(message).trim().length === 0) {
    res.status(400).json({ error: 'Message cannot be empty.' });
    return;
  }
  const safeChannel = String(channel || 'batch');
  if (safeChannel === 'announcements' && req.user!.role === 'trainee') {
    res.status(403).json({ error: 'Only Admin or Teachers can post announcements.' });
    return;
  }
  const chatIns = db.prepare(`
    INSERT INTO chat_messages (channel, sender_id, sender_name, sender_role, message)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    safeChannel,
    req.user!.id,
    req.user!.fullName,
    req.user!.role,
    String(message).trim(),
  );
  let studentBatchCode = '';
  let studentCourseId = '';
  if (req.user!.role === 'trainee') {
    const enr = db
      .prepare("SELECT batch_code, course_id FROM enrollments WHERE student_user_id = ? AND status != 'dropped' ORDER BY id DESC LIMIT 1")
      .get(req.user!.id) as { batch_code: string; course_id: string } | undefined;
    studentBatchCode = enr?.batch_code || '';
    studentCourseId = enr?.course_id || '';
  }
  createSmartNotification({
    notifType: 'chat_message',
    category: 'message',
    priority: safeChannel === 'support' ? 'Important' : 'Normal',
    targetRole: 'admin_and_teacher',
    title: `নতুন চ্যাট বার্তা (#${safeChannel}): ${req.user!.fullName}`,
    body: `${req.user!.fullName} (${req.user!.role}): ${String(message).trim().slice(0, 140)}`,
    courseId: studentCourseId,
    batchCode: studentBatchCode,
    studentUserId: req.user!.role === 'trainee' ? req.user!.id : null,
    studentName: req.user!.role === 'trainee' ? req.user!.fullName : '',
    studentIdCode: req.user!.studentIdCode || '',
    teacherUserId: req.user!.role === 'teacher' ? req.user!.id : null,
    teacherName: req.user!.role === 'teacher' ? req.user!.fullName : '',
    relatedEntityType: 'chat_message',
    relatedEntityId: String(chatIns.lastInsertRowid),
    actionTab: 'chat',
    statusLabel: `#${safeChannel}`,
    dedupeKey: `chat:${req.user!.id}:${safeChannel}`,
    dedupeWindowMinutes: 2,
  });
  res.status(201).json({ ok: true });
});

app.delete('/api/chat/messages/:id', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const msg = db.prepare('SELECT sender_id FROM chat_messages WHERE id = ?').get(id) as
    | { sender_id: number }
    | undefined;
  if (!msg) {
    res.status(404).json({ error: 'Message not found.' });
    return;
  }
  if (req.user!.role !== 'super_admin' && msg.sender_id !== req.user!.id) {
    res.status(403).json({ error: 'Permission denied.' });
    return;
  }
  db.prepare("UPDATE chat_messages SET is_deleted = 1, message = '[Message removed]' WHERE id = ?").run(
    id,
  );
  res.json({ ok: true });
});

registerNotificationRoutes(app);

// ---------------- OPERATIONS: TICKETS, APPOINTMENTS, HR, INVENTORY, BACKUP, AUDIT ----------------
app.get('/api/ops/all', requireAuth, requireRole('super_admin'), (_req, res) => {
  res.json({
    tickets: db.prepare('SELECT * FROM support_tickets ORDER BY id DESC').all(),
    appointments: db.prepare('SELECT * FROM appointments ORDER BY id DESC').all(),
    hrStaff: db.prepare('SELECT * FROM hr_staff ORDER BY id ASC').all(),
    inventory: db.prepare('SELECT * FROM inventory_assets ORDER BY id ASC').all(),
    auditLogs: db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 80').all(),
  });
});

app.put('/api/ops/tickets/:id', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const { status, resolutionNote } = req.body || {};
  const ticketId = Number(req.params.id);
  const existing = db.prepare('SELECT ticket_code, name FROM support_tickets WHERE id = ?').get(ticketId) as
    | { ticket_code: string; name: string }
    | undefined;
  db.prepare('UPDATE support_tickets SET status = ?, resolution_note = ? WHERE id = ?').run(
    String(status || 'Resolved'),
    String(resolutionNote || ''),
    ticketId,
  );
  if (existing) {
    createSmartNotification({
      notifType: 'support_ticket',
      category: 'support',
      priority: 'Normal',
      targetRole: 'super_admin',
      title: `সাপোর্ট টিকেট আপডেট (${existing.ticket_code}): ${String(status || 'Resolved')}`,
      body: `${existing.name}-এর টিকেট (${existing.ticket_code}) ${req.user!.fullName} কর্তৃক "${String(status || 'Resolved')}" করা হয়েছে।`,
      relatedEntityType: 'support_ticket',
      relatedEntityId: String(ticketId),
      actionTab: 'ops_admin',
      statusLabel: String(status || 'Resolved'),
    });
  }
  res.json({ ok: true });
});

app.put('/api/ops/appointments/:id', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { status } = req.body || {};
  const allowedStatuses = ['Scheduled', 'Completed', 'Cancelled'];
  const nextStatus = status === undefined ? 'Completed' : String(status);
  if (!allowedStatuses.includes(nextStatus)) {
    res.status(400).json({ error: 'Invalid appointment status. Must be Scheduled, Completed, or Cancelled.' });
    return;
  }
  const existing = db.prepare('SELECT id, name, appt_date, time_slot FROM appointments WHERE id = ?').get(id) as
    | { id: number; name: string; appt_date: string; time_slot: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }
  db.prepare('UPDATE appointments SET status = ? WHERE id = ?').run(nextStatus, id);
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'APPOINTMENT_STATUS_UPDATED',
    targetType: 'appointment',
    targetId: String(id),
    details: nextStatus,
  });
  createSmartNotification({
    notifType: 'appointment_request',
    category: 'appointment',
    priority: 'Normal',
    targetRole: 'super_admin',
    title: `অ্যাপয়েন্টমেন্ট আপডেট (${existing.name}): ${nextStatus}`,
    body: `${existing.name} (${existing.appt_date}, ${existing.time_slot}) অ্যাপয়েন্টমেন্ট "${nextStatus}" হিসেবে আপডেট হয়েছে।`,
    relatedEntityType: 'appointment',
    relatedEntityId: String(id),
    actionTab: 'ops_admin',
    statusLabel: nextStatus,
  });
  res.json({ ok: true, status: nextStatus });
});

app.post('/api/ops/inventory', requireAuth, requireRole('super_admin'), (req, res) => {
  const { assetCode, name, category, conditionStatus, location } = req.body || {};
  if (!assetCode || !name) {
    res.status(400).json({ error: 'Asset code and name are required.' });
    return;
  }
  db.prepare(`
    INSERT INTO inventory_assets (asset_code, name, category, condition_status, location)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    String(assetCode).trim(),
    String(name).trim(),
    String(category || 'Computer'),
    String(conditionStatus || 'Good'),
    String(location || 'Lab 01'),
  );
  res.status(201).json({ ok: true });
});

app.post('/api/ops/hr', requireAuth, requireRole('super_admin'), (req, res) => {
  const { staffCode, name, roleTitle, phone, monthlySalary } = req.body || {};
  if (!staffCode || !name) {
    res.status(400).json({ error: 'Staff code and name are required.' });
    return;
  }
  db.prepare(`
    INSERT INTO hr_staff (staff_code, name, role_title, phone, monthly_salary)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    String(staffCode).trim(),
    String(name).trim(),
    String(roleTitle || 'Instructor'),
    normalizeMobile(phone),
    Number(monthlySalary || 0),
  );
  res.status(201).json({ ok: true });
});

app.get('/api/admin/backup/export', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const tables = [
    'courses',
    'batches',
    'admissions',
    'crm_leads',
    'enrollments',
    'payments',
    'expenses',
    'attendance',
    'exams',
    'question_bank',
    'exam_attempts',
    'exam_media',
    'exam_results',
    'certificates',
    'student_photos',
    'student_id_cards',
    'materials',
    'assignments',
    'submissions',
    'practice_logs',
    'chat_messages',
    'notifications',
    'notification_user_states',
    'notification_preferences',
    'appointments',
    'workshop_registrations',
    'support_tickets',
    'hr_staff',
    'inventory_assets',
    'notices',
    'workshops',
    'audit_logs',
    'dev_tracker_features',
    'dev_tracker_tests',
    'dev_tracker_history',
    'dev_tracker_audits',
    'admission_rules_versions',
    'admission_agreements',
    'class_schedules',
    'class_schedule_history',
    'class_sessions',
    'class_session_assets',
    'routine_holidays',
    'routine_change_requests',
    'external_links',
    'classroom_media',
    'custom_pages',
  ];
  const snapshot: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    institution: INSTITUTION_INFO.nameEn,
    exportedBy: req.user!.fullName,
    securityNote:
      'Password hashes, recovery code hashes, session tokens, and session signing peppers are excluded by design.',
    users: db
      .prepare(
        'SELECT id, full_name, mobile, role, approval_status, profile_completed, student_id_code, primary_photo_id, created_at FROM users ORDER BY id ASC',
      )
      .all(),
    password_reset_requests: db
      .prepare(
        'SELECT id, user_id, full_name, mobile, reason, expires_at, status, created_at FROM password_reset_requests ORDER BY id ASC',
      )
      .all(),
    cms_settings: db
      .prepare(
        "SELECT key, value_json, updated_at FROM cms_settings WHERE key NOT IN ('_server_session_pepper', '_admin_env_pw_digest') ORDER BY key ASC",
      )
      .all(),
  };
  for (const t of tables) {
    snapshot[t] = db.prepare(`SELECT * FROM ${t}`).all();
  }
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'BACKUP_EXPORTED',
    targetType: 'database',
    targetId: 'full_snapshot_42_tables',
  });
  res.json(snapshot);
});

app.post('/api/admin/backup/restore', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const snapshot = req.body;
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    res.status(400).json({ error: 'Invalid backup JSON file.' });
    return;
  }
  if (!Array.isArray(snapshot.courses) || !Array.isArray(snapshot.cms_settings)) {
    res.status(400).json({
      error: 'Backup snapshot is missing required courses or cms_settings arrays.',
    });
    return;
  }

  const restoreOrder = [
    'courses',
    'batches',
    'notices',
    'workshops',
    'admissions',
    'crm_leads',
    'enrollments',
    'payments',
    'expenses',
    'attendance',
    'exams',
    'question_bank',
    'exam_attempts',
    'exam_media',
    'exam_results',
    'certificates',
    'student_photos',
    'student_id_cards',
    'materials',
    'assignments',
    'submissions',
    'practice_logs',
    'chat_messages',
    'notifications',
    'notification_user_states',
    'notification_preferences',
    'appointments',
    'workshop_registrations',
    'support_tickets',
    'hr_staff',
    'inventory_assets',
    'admission_rules_versions',
    'admission_agreements',
    'class_schedules',
    'class_schedule_history',
    'class_sessions',
    'class_session_assets',
    'routine_holidays',
    'routine_change_requests',
    'external_links',
    'classroom_media',
    'custom_pages',
  ];

  // Preserve current super_admin credentials & password hashes so Admin cannot lock themselves out
  const existingUserHashes = new Map<number, { password_hash: string; extra_json: string }>();
  const userRows = db
    .prepare('SELECT id, password_hash, extra_json FROM users')
    .all() as { id: number; password_hash: string; extra_json?: string }[];
  for (const u of userRows) {
    existingUserHashes.set(u.id, {
      password_hash: u.password_hash || '',
      extra_json: u.extra_json || '{}',
    });
  }

  let restoredRows = 0;
  let restoredTables = 0;

  try {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN;');

    // 1. Restore cms_settings safely while preserving internal security keys
    const incomingCms = snapshot.cms_settings as Record<string, unknown>[];
    db.prepare(
      "DELETE FROM cms_settings WHERE key NOT IN ('_server_session_pepper', '_admin_env_pw_digest')",
    ).run();
    const insCms = db.prepare(
      `INSERT INTO cms_settings (key, value_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    );
    for (const row of incomingCms) {
      const k = String(row?.key || '');
      if (!k || k === '_server_session_pepper' || k === '_admin_env_pw_digest') continue;
      insCms.run(k, String(row.value_json || '{}'), String(row.updated_at || new Date().toISOString()));
      restoredRows += 1;
    }
    restoredTables += 1;

    // 2. Restore non-super-admin users if present while keeping existing password_hash
    if (Array.isArray(snapshot.users)) {
      const incomingUsers = snapshot.users as Record<string, unknown>[];
      const existingIds = new Set(incomingUsers.map((u) => Number(u.id)).filter((n) => Number.isFinite(n)));
      db.prepare('DELETE FROM users WHERE id != ? AND role != ?').run(req.user!.id, 'super_admin');
      const upsertUser = db.prepare(`
        INSERT INTO users (id, full_name, mobile, password_hash, role, approval_status, profile_completed, student_id_code, primary_photo_id, extra_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          full_name = excluded.full_name,
          mobile = excluded.mobile,
          approval_status = excluded.approval_status,
          profile_completed = excluded.profile_completed,
          student_id_code = excluded.student_id_code,
          primary_photo_id = excluded.primary_photo_id
      `);
      for (const u of incomingUsers) {
        const uid = Number(u?.id);
        if (!Number.isFinite(uid) || !u.full_name || !u.mobile) continue;
        if (uid === req.user!.id || u.role === 'super_admin') continue;
        const savedHashes = existingUserHashes.get(uid) || { password_hash: '', extra_json: '{}' };
        upsertUser.run(
          uid,
          String(u.full_name),
          String(u.mobile),
          savedHashes.password_hash,
          String(u.role || 'trainee'),
          String(u.approval_status || 'pending'),
          Number(u.profile_completed || 0),
          u.student_id_code ? String(u.student_id_code) : null,
          u.primary_photo_id !== null && u.primary_photo_id !== undefined ? Number(u.primary_photo_id) : null,
          savedHashes.extra_json,
          String(u.created_at || new Date().toISOString()),
        );
        restoredRows += 1;
      }
      if (existingIds.size > 0) restoredTables += 1;
    }

    // 3. Restore domain tables using PRAGMA table_info column whitelist
    for (const table of restoreOrder) {
      if (!Array.isArray(snapshot[table])) continue;
      const validCols = (
        db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
      ).map((c) => c.name);
      if (validCols.length === 0) continue;

      db.prepare(`DELETE FROM ${table}`).run();
      const rows = snapshot[table] as Record<string, unknown>[];
      if (rows.length > 0) {
        const colsToUse = validCols.filter((c) => Object.prototype.hasOwnProperty.call(rows[0], c));
        if (colsToUse.length > 0) {
          const colList = colsToUse.map((c) => `"${c}"`).join(', ');
          const placeholders = colsToUse.map(() => '?').join(', ');
          const stmt = db.prepare(`INSERT INTO ${table} (${colList}) VALUES (${placeholders})`);
          for (const r of rows) {
            stmt.run(...colsToUse.map((c) => (r[c] === undefined ? null : (r[c] as string | number | null))));
            restoredRows += 1;
          }
        }
      }
      restoredTables += 1;
    }

    db.exec('COMMIT;');
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback failure
    }
    res.status(400).json({
      error: err instanceof Error ? `Backup restore failed: ${err.message}` : 'Backup restore failed.',
    });
    return;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'BACKUP_RESTORED',
    targetType: 'database',
    targetId: `${restoredTables}_tables`,
    details: `Restored ${restoredRows} rows across ${restoredTables} tables.`,
  });

  res.json({ ok: true, restoredTables, restoredRows });
});

// ---------------- INTERACTIVE WEEKLY CLASS ROUTINE & SCHEDULING ----------------
registerRoutineRoutes(app);

// ---------------- EXTERNAL WEBSITE & USEFUL LINKS MANAGER ----------------
registerExternalLinksRoutes(app);

// ---------------- CLASSROOM PHOTO & VIDEO CMS ----------------
registerClassroomMediaRoutes(app);

// ---------------- STUDENT DATA CORRECTION & PHOTO REPLACEMENT ----------------
registerStudentCorrectionRoutes(app);

// ---------------- DYNAMIC CUSTOM PAGES CMS ----------------
registerCustomPagesRoutes(app);

// ---------------- ADMIN DEVELOPMENT STATUS, FEATURE TRACKER, QA & AUDIT ----------------
app.get('/api/admin/dev-tracker', requireAuth, requireRole('super_admin'), (_req, res) => {
  res.json(getDevTrackerPayload());
});

app.post('/api/admin/dev-tracker/features', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const {
    featureKey,
    categoryKey,
    categoryBn,
    categoryEn,
    titleBn,
    titleEn,
    description,
    expectedFunctionality,
    status,
    dependencies,
    requiredConfiguration,
    nextSteps,
    devNotes,
    knownBugs,
    resolutionNotes,
    assignedTo,
    isCritical,
  } = req.body || {};

  const safeKey = String(featureKey || titleEn || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_|_$/g, '');

  if (!safeKey || !titleEn || !description) {
    res.status(400).json({ error: 'Feature key/title and description are required.' });
    return;
  }

  const exists = db
    .prepare('SELECT feature_key FROM dev_tracker_features WHERE feature_key = ?')
    .get(safeKey);
  if (exists) {
    res.status(409).json({ error: `Feature key "${safeKey}" already exists.` });
    return;
  }

  if (status === 'COMPLETED AND TESTED') {
    res.status(400).json({
      error:
        'Honesty Rule: Newly created features cannot start as COMPLETED AND TESTED. Verify functionality and QA tests first.',
    });
    return;
  }

  const safeStatus = ALL_DEV_STATUSES.includes(status) && status !== 'COMPLETED AND TESTED'
    ? status
    : 'NOT STARTED';
  const responsible = String(assignedTo || req.user!.fullName || 'MUHAMMAD HIRA').trim();

  db.prepare(`
    INSERT INTO dev_tracker_features (
      feature_key, category_key, category_bn, category_en, title_bn, title_en,
      description, expected_functionality, status, testing_status,
      known_bugs, resolution_notes, dependencies, required_configuration, next_steps,
      dev_notes, assigned_to, updated_by, is_critical, last_updated
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'NOT TESTED', ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(
    safeKey,
    String(categoryKey || 'custom_feature'),
    String(categoryBn || categoryEn || 'কাস্টম ফিচার'),
    String(categoryEn || 'Custom feature'),
    String(titleBn || titleEn).trim(),
    String(titleEn).trim(),
    String(description).trim(),
    String(expectedFunctionality || description).trim(),
    safeStatus,
    String(knownBugs || 'None.').trim(),
    String(resolutionNotes || '').trim(),
    String(dependencies || 'None'),
    String(requiredConfiguration || 'None'),
    String(nextSteps || 'Build & verify via QA test before marking COMPLETED AND TESTED.'),
    String(devNotes || '').trim(),
    responsible,
    req.user!.fullName,
    isCritical ? 1 : 0,
  );

  recordTrackerHistory({
    featureKey: safeKey,
    featureTitle: String(titleEn).trim(),
    oldStatus: 'NEW',
    newStatus: safeStatus,
    changeSummary: `New feature "${String(titleEn).trim()}" added to Master Tracker (auto-synced percentages & audit snapshot).`,
    commentNote: String(devNotes || '').trim(),
    issueNote: String(knownBugs || '').trim(),
    resolutionNote: String(resolutionNotes || '').trim(),
    responsiblePerson: responsible,
    changedBy: req.user!.fullName,
  });

  buildAndSaveProjectAuditReport(req.user!.fullName);

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'DEV_FEATURE_CREATED',
    targetType: 'dev_tracker_feature',
    targetId: safeKey,
  });

  res.status(201).json({ ok: true, featureKey: safeKey, ...getDevTrackerPayload() });
});

app.put('/api/admin/dev-tracker/features/:key', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const key = String(req.params.key || '').trim();
  const existing = db
    .prepare('SELECT * FROM dev_tracker_features WHERE feature_key = ?')
    .get(key) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Tracked feature not found.' });
    return;
  }

  const body = req.body || {};
  const prevStatus = String(existing.status);
  const nextStatus = body.status ?? prevStatus;
  const nextTestingStatus = body.testingStatus ?? existing.testing_status;
  const nextTestResults =
    body.testResults !== undefined ? String(body.testResults) : String(existing.test_results || '');

  if (!ALL_DEV_STATUSES.includes(nextStatus)) {
    res.status(400).json({ error: 'Invalid feature status value.' });
    return;
  }
  if (!['PASS', 'FAIL', 'NOT TESTED', 'BLOCKED'].includes(nextTestingStatus)) {
    res.status(400).json({ error: 'Invalid testingStatus value.' });
    return;
  }

  // Strict Honesty Enforcement: Cannot claim COMPLETED AND TESTED without real PASS evidence + passing linked QA tests
  if (nextStatus === 'COMPLETED AND TESTED') {
    if (nextTestingStatus !== 'PASS' || nextTestResults.trim().length < 8) {
      res.status(400).json({
        error:
          'Honesty Rule: A feature cannot be marked COMPLETED AND TESTED unless Testing Status is PASS and Test Results contain real verification evidence (min 8 chars).',
      });
      return;
    }
    const allTests = db
      .prepare('SELECT test_key, status, linked_feature_keys_json FROM dev_tracker_tests')
      .all() as { test_key: string; status: string; linked_feature_keys_json: string }[];
    const blockingTests = allTests.filter((t) => {
      try {
        const linked = JSON.parse(t.linked_feature_keys_json || '[]') as string[];
        return Array.isArray(linked) && linked.includes(key) && t.status !== 'PASS';
      } catch {
        return false;
      }
    });
    if (blockingTests.length > 0) {
      res.status(400).json({
        error: `Honesty Rule: Linked QA test(s) ${blockingTests.map((t) => `${t.test_key} [${t.status}]`).join(', ')} must PASS before marking "${key}" COMPLETED AND TESTED.`,
      });
      return;
    }
  }

  const nextKnownBugs = body.knownBugs !== undefined ? String(body.knownBugs) : String(existing.known_bugs || '');
  const nextResolution = body.resolutionNotes !== undefined ? String(body.resolutionNotes) : String(existing.resolution_notes || '');
  const nextDevNotes = body.devNotes !== undefined ? String(body.devNotes) : String(existing.dev_notes || '');
  const nextAssigned = body.assignedTo !== undefined && String(body.assignedTo).trim()
    ? String(body.assignedTo).trim()
    : String(existing.assigned_to || req.user!.fullName || 'MUHAMMAD HIRA');

  db.prepare(`
    UPDATE dev_tracker_features SET
      description = COALESCE(?, description),
      expected_functionality = COALESCE(?, expected_functionality),
      status = ?,
      frontend_status = COALESCE(?, frontend_status),
      backend_status = COALESCE(?, backend_status),
      database_status = COALESCE(?, database_status),
      api_integration_status = COALESCE(?, api_integration_status),
      permissions_status = COALESCE(?, permissions_status),
      testing_status = ?,
      test_results = ?,
      known_bugs = ?,
      resolution_notes = ?,
      missing_functionality = COALESCE(?, missing_functionality),
      dependencies = COALESCE(?, dependencies),
      required_configuration = COALESCE(?, required_configuration),
      next_steps = COALESCE(?, next_steps),
      dev_notes = ?,
      assigned_to = ?,
      updated_by = ?,
      is_critical = COALESCE(?, is_critical),
      last_updated = datetime('now')
    WHERE feature_key = ?
  `).run(
    body.description ?? null,
    body.expectedFunctionality ?? null,
    nextStatus,
    body.frontendStatus ?? null,
    body.backendStatus ?? null,
    body.databaseStatus ?? null,
    body.apiIntegrationStatus ?? null,
    body.permissionsStatus ?? null,
    nextTestingStatus,
    nextTestResults,
    nextKnownBugs,
    nextResolution,
    body.missingFunctionality ?? null,
    body.dependencies ?? null,
    body.requiredConfiguration ?? null,
    body.nextSteps ?? null,
    nextDevNotes,
    nextAssigned,
    req.user!.fullName,
    body.isCritical !== undefined ? (body.isCritical ? 1 : 0) : null,
    key,
  );

  const defaultSummary =
    prevStatus !== nextStatus
      ? `Status changed from ${prevStatus} to ${nextStatus} (QA: ${nextTestingStatus}).`
      : `Feature details, notes, issues, or resolution updated (Status: ${nextStatus}, QA: ${nextTestingStatus}).`;

  recordTrackerHistory({
    featureKey: key,
    featureTitle: String(existing.title_en || key),
    oldStatus: prevStatus,
    newStatus: String(nextStatus),
    changeSummary: String(body.changeSummary || '').trim() || defaultSummary,
    commentNote: nextDevNotes,
    issueNote: nextKnownBugs,
    resolutionNote: nextResolution,
    responsiblePerson: nextAssigned,
    changedBy: req.user!.fullName,
  });

  buildAndSaveProjectAuditReport(req.user!.fullName);

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'DEV_FEATURE_UPDATED',
    targetType: 'dev_tracker_feature',
    targetId: key,
    details: `${prevStatus} -> ${nextStatus} (Test: ${nextTestingStatus}) by ${req.user!.fullName}`,
  });

  res.json({ ok: true, ...getDevTrackerPayload() });
});

app.put('/api/admin/dev-tracker/tests/:key', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const key = String(req.params.key || '').trim();
  const existing = db
    .prepare('SELECT * FROM dev_tracker_tests WHERE test_key = ?')
    .get(key) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ error: 'QA test record not found.' });
    return;
  }

  const prevStatus = String(existing.status || 'NOT TESTED');
  const { status, evidence } = req.body || {};
  if (!['PASS', 'FAIL', 'NOT TESTED', 'BLOCKED'].includes(status)) {
    res.status(400).json({ error: 'Test status must be PASS, FAIL, NOT TESTED, or BLOCKED.' });
    return;
  }
  const cleanEvidence = String(evidence ?? existing.evidence ?? '').trim();
  if ((status === 'PASS' || status === 'FAIL') && cleanEvidence.length < 5) {
    res.status(400).json({
      error: 'Please enter real test evidence/notes (min 5 chars) when marking PASS or FAIL.',
    });
    return;
  }

  const testedAt = status === 'NOT TESTED' ? '' : new Date().toISOString().slice(0, 10);
  const testedBy = status === 'NOT TESTED' ? '' : req.user!.fullName;

  db.prepare(`
    UPDATE dev_tracker_tests SET
      status = ?,
      evidence = ?,
      tested_by = ?,
      tested_at = ?
    WHERE test_key = ?
  `).run(status, cleanEvidence, testedBy, testedAt, key);

  recordTrackerHistory({
    featureKey: key,
    featureTitle: String(existing.title_en || key),
    oldStatus: prevStatus,
    newStatus: String(status),
    changeSummary: `QA Test ${key} updated from ${prevStatus} to ${status}.`,
    commentNote: cleanEvidence,
    issueNote: status === 'FAIL' || status === 'BLOCKED' ? cleanEvidence : '',
    resolutionNote: status === 'PASS' ? cleanEvidence : '',
    responsiblePerson: req.user!.fullName,
    changedBy: req.user!.fullName,
  });

  buildAndSaveProjectAuditReport(req.user!.fullName);

  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: `QA_TEST_${status}`,
    targetType: 'dev_tracker_test',
    targetId: key,
    details: cleanEvidence.slice(0, 140),
  });

  res.json({ ok: true, ...getDevTrackerPayload() });
});

app.post('/api/admin/dev-tracker/audit', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const report = runLiveFeatureAudit({
    id: req.user!.id,
    fullName: req.user!.fullName,
    role: req.user!.role,
  });
  res.json({ ok: true, audit: report, ...getDevTrackerPayload() });
});

app.post('/api/admin/dev-tracker/live-probe', requireAuth, requireRole('super_admin'), (_req, res) => {
  res.json({ ok: true, probe: runLiveVerificationProbe() });
});

app.post('/api/admin/dev-tracker/continue-prompt', requireAuth, requireRole('super_admin'), async (req: AuthenticatedRequest, res) => {
  const focusKey = typeof req.body?.focusKey === 'string' ? req.body.focusKey.trim() : undefined;
  const plan = await generateContinueDevelopmentPlan(focusKey);
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'DEV_CONTINUE_PROMPT_GENERATED',
    targetType: 'dev_tracker',
    targetId: plan.recommendedFeature?.featureKey || 'complete',
  });
  res.json({ ok: true, plan });
});

app.get('/api/admin/dev-tracker/saved-report', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const report = getSavedProjectAuditReport(req.user!.fullName);
  res.json({ ok: true, savedAuditReport: report });
});

app.post('/api/admin/dev-tracker/saved-report', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const audit = runLiveFeatureAudit({
    id: req.user!.id,
    fullName: req.user!.fullName,
    role: req.user!.role,
  });
  const savedAuditReport = buildAndSaveProjectAuditReport(req.user!.fullName);
  writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'PROJECT_AUDIT_REPORT_SAVED',
    targetType: 'dev_tracker',
    targetId: 'saved_project_audit_report',
    details: `${savedAuditReport.completedAndTestedCount}/${savedAuditReport.totalMasterFeatures} strictly tested (${savedAuditReport.overallActualCompletionPct}%)`,
  });
  res.json({ ok: true, audit, ...getDevTrackerPayload() });
});

// ---------------- AI ASSISTANT (Server-Side @google/genai grounded on ONNOROKOM IT DB) ----------------
app.post('/api/ai/assist', requireAuth, requireApproved, rateLimit(15, 60_000), async (req, res) => {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    res.status(503).json({
      error:
        'AI Assistant is pending GEMINI_API_KEY configuration in Settings > Secrets. All official course & admission data remains available directly on the site.',
    });
    return;
  }

  const { prompt, mode } = req.body || {};
  if (typeof prompt !== 'string' || prompt.trim().length < 2) {
    res.status(400).json({ error: 'Please enter a valid question or prompt.' });
    return;
  }

  const courses = db
    .prepare("SELECT title_bn, title_en, duration_bn, regular_fee, offer_fee, description_bn FROM courses WHERE status = 'active'")
    .all() as Record<string, unknown>[];
  const batches = db
    .prepare("SELECT batch_code, course_title_en, days_en, time_slot, seats_left FROM batches WHERE status != 'cancelled'")
    .all() as Record<string, unknown>[];

  const groundedContext = `
You are the official AI Assistant for ${INSTITUTION_INFO.nameBn} (${INSTITUTION_INFO.nameEn}).
CEO & Super Admin: ${INSTITUTION_INFO.ceoName}.
Address: ${INSTITUTION_INFO.addressBn} / ${INSTITUTION_INFO.addressEn}.
Public Phone / WhatsApp: ${INSTITUTION_INFO.publicPhone} | Email: ${INSTITUTION_INFO.email}.
Active Courses & Fees: ${JSON.stringify(courses)}.
Active Batches: ${JSON.stringify(batches)}.
Mode: ${String(mode || 'advisor')}.
Rules:
1. Answer strictly based on the verified institution facts above and standard computer/IT educational guidance.
2. Never invent prices, phone numbers, batches, or promises not listed above.
3. If a question requires personal account lookup or fee adjustment, advise contacting ${INSTITUTION_INFO.publicPhone} or visiting the campus.
4. Reply cleanly in the user's language (Bengali or English).
`;

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt.trim(),
      config: { systemInstruction: groundedContext },
    });
    res.json({ reply: response.text || 'No response generated.' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AI service error';
    res.status(502).json({ error: msg });
  }
});

// API 404 & JSON Error Handlers (prevent API calls falling through to Vite 403/SPA HTML)
app.use('/api', (_req, res) => {
  res.status(404).json({ code: 'NOT_FOUND', error: 'API endpoint not found.' });
});

app.use(
  '/api',
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error('ONNOROKOM IT API Error:', err);
    res.status(500).json({
      code: 'INTERNAL_ERROR',
      error: 'Server encountered an unexpected error. Please try again.',
    });
  },
);

// ---------------- SEO: ROBOTS.TXT & DYNAMIC SITEMAP.XML ----------------
app.get('/robots.txt', (req, res) => {
  const baseUrl =
    (process.env.APP_URL || '').trim().replace(/\/$/, '') ||
    `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
  res.type('text/plain').send(
    `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${baseUrl}/sitemap.xml\n`,
  );
});

app.get('/sitemap.xml', (req, res) => {
  const baseUrl =
    (process.env.APP_URL || '').trim().replace(/\/$/, '') ||
    `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
  const routes = [
    '',
    '/#courses',
    '/#batches',
    '/#admission',
    '/#verify',
    '/#gallery',
    '/#career',
    '/#about',
    '/#support',
    '/#social-links',
  ];
  const pages = db
    .prepare('SELECT slug FROM custom_pages WHERE is_published = 1 AND is_archived = 0')
    .all() as { slug: string }[];
  for (const p of pages) {
    routes.push(`/#page/${p.slug}`);
  }
  const xmlItems = routes
    .map((r) => `  <url><loc>${baseUrl}${r}</loc><changefreq>weekly</changefreq></url>`)
    .join('\n');
  res
    .type('application/xml')
    .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xmlItems}\n</urlset>\n`);
});

// ---------------- VITE DEV / STATIC PROD ----------------
async function startServer() {
  const port = Number(process.env.PORT || 3000);
  const distDir = path.resolve(process.cwd(), 'dist');

  if (process.env.NODE_ENV === 'production' && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`ONNOROKOM IT Server listening on http://0.0.0.0:${port}`);
    // Run safe non-duplicating overdue fee alert check on startup
    try {
      evaluateOverduePaymentAlerts(true);
    } catch {
      // Ignore startup background scan error
    }
  });
}

startServer();
