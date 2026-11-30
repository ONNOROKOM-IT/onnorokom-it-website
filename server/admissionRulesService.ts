import type {
  AdmissionAgreementRecord,
  AdmissionRuleItem,
  AdmissionRulesVersion,
} from '../src/types/onnorokom.ts';
import { db } from './db.ts';

export const DEFAULT_ADMISSION_TITLE_BN =
  'অন্যরকম আইটি কম্পিউটার ট্রেনিং সেন্টার — ভর্তি নিয়মাবলি ও অঙ্গীকারনামা';
export const DEFAULT_ADMISSION_TITLE_EN =
  'ONNOROKOM IT Computer Training Center — Admission Rules & Undertaking Agreement';

export const DEFAULT_UNDERTAKING_BN =
  'আমি সজ্ঞানে উপরোক্ত ১০টি ভর্তি নিয়মাবলি ও শৃঙ্খলা বিধি সম্পূর্ণভাবে পড়েছি এবং বুঝেছি। অন্যরকম আইটি কম্পিউটার ট্রেনিং সেন্টারের সকল নিয়ম, ক্লাস উপস্থিতি, ফি পরিশোধ ও ল্যাব বিধি মেনে চলতে আমি বাধ্য থাকব এবং কোনো নিয়ম ভঙ্গ করলে কর্তৃপক্ষের সিদ্ধান্ত মেনে নেব।';
export const DEFAULT_UNDERTAKING_EN =
  'I have carefully read and understood all 10 admission rules and disciplinary regulations stated above. I agree to abide by all attendance, fee, lab care, and conduct policies of ONNOROKOM IT Computer Training Center, and accept management decisions in case of any violation.';

export const DEFAULT_ADMISSION_RULES: AdmissionRuleItem[] = [
  {
    ruleNo: 1,
    titleBn: 'সঠিক তথ্য ও পোর্ট্রেট ছবি প্রদান',
    titleEn: 'Accurate Information & Portrait Photo',
    textBn:
      'ভর্তি ফরমে প্রদত্ত শিক্ষার্থীর নাম, অভিভাবকের নাম, মোবাইল নম্বর, জন্ম তারিখ ও শিক্ষাগত তথ্য সম্পূর্ণ নির্ভুল হতে হবে এবং স্পষ্ট পোর্ট্রেট ছবি সংযুক্ত করা বাধ্যতামূলক।',
    textEn:
      'All personal, guardian, contact, and academic details submitted in the admission form must be accurate, accompanied by a clear portrait photograph.',
  },
  {
    ruleNo: 2,
    titleBn: 'কোর্স ফি ও কিস্তি পরিশোধ বিধি',
    titleEn: 'Course Fee & Installment Policy',
    textBn:
      'ভর্তির সময় নির্ধারিত কোর্স ফি অথবা প্রথম কিস্তি পরিশোধ করতে হবে এবং বকেয়া ফি নির্ধারিত তারিখের মধ্যে পরিশোধ করা বাধ্যতামূলক। ভর্তি নিশ্চিত হওয়ার পর কোর্স ফি অফেরতযোগ্য।',
    textEn:
      'Prescribed course fees or the initial installment must be paid upon enrollment, and remaining dues settled on schedule. Fees are non-refundable once admitted.',
  },
  {
    ruleNo: 3,
    titleBn: 'নিয়মিত উপস্থিতি ও সময়ানুবর্তিতা',
    titleEn: 'Attendance & Punctuality',
    textBn:
      'প্রত্যেক প্রশিক্ষণার্থীকে নির্ধারিত সময়ে ক্লাসে উপস্থিত থাকতে হবে এবং সনদপত্র প্রাপ্তির জন্য ন্যূনতম ৭৫% ক্লাস উপস্থিতি নিশ্চিত করতে হবে।',
    textEn:
      'Trainees must arrive on time for scheduled classes and maintain at least 75% attendance to remain eligible for final assessment and certification.',
  },
  {
    ruleNo: 4,
    titleBn: 'কম্পিউটার ল্যাব ও সরঞ্জামের যত্ন',
    titleEn: 'Care of Computer Lab & Equipment',
    textBn:
      'ল্যাবের কম্পিউটার, মনিটর, প্রজেক্টর ও আসবাবপত্র সযত্নে ব্যবহার করতে হবে। অবহেলা বা ইচ্ছাকৃতভাবে কোনো যন্ত্রাংশের ক্ষতি করলে ক্ষতিপূরণ প্রদান করতে হবে।',
    textEn:
      'Lab computers, peripherals, projectors, and furniture must be handled carefully. Any damage caused by negligence or misuse must be compensated.',
  },
  {
    ruleNo: 5,
    titleBn: 'ক্যাম্পাস শৃঙ্খলা ও ভদ্র আচরণ',
    titleEn: 'Campus Discipline & Respectful Conduct',
    textBn:
      'ক্লাসরুম ও ক্যাম্পাসে শৃঙ্খলা, শালীনতা এবং প্রশিক্ষক ও সহপাঠীদের প্রতি সম্মানজনক আচরণ বজায় রাখা বাধ্যতামূলক। অসদাচরণ কঠোরভাবে নিষিদ্ধ।',
    textEn:
      'Trainees must maintain decorum, discipline, and respectful behavior toward instructors, staff, and fellow learners throughout campus premises.',
  },
  {
    ruleNo: 6,
    titleBn: 'শিক্ষা উপকরণ ও সফটওয়্যার বিধি',
    titleEn: 'Course Materials & Software Policy',
    textBn:
      'প্রতিষ্ঠান কর্তৃক প্রদত্ত লেকচার শিট, প্রজেক্ট ফাইল ও ডিজিটাল নোট কেবল ব্যক্তিগত শিক্ষার কাজে ব্যবহারযোগ্য; কর্তৃপক্ষের অনুমতি ছাড়া বাণিজ্যিক প্রচার বা বিতরণ নিষিদ্ধ।',
    textEn:
      'Lecture sheets, project files, and digital resources are strictly for personal learning; unauthorized redistribution or tampering with lab software is prohibited.',
  },
  {
    ruleNo: 7,
    titleBn: 'প্র্যাকটিক্যাল অনুশীলন ও হোমওয়ার্ক',
    titleEn: 'Practical Lab Work & Homework',
    textBn:
      'প্রতিটি ক্লাসের প্র্যাকটিক্যাল অনুশীলন, হোমওয়ার্ক ও নির্ধারিত অ্যাসাইনমেন্ট সময়মতো সম্পন্ন করে প্রশিক্ষকের নিকট জমা দিতে হবে।',
    textEn:
      'Students must regularly complete assigned lab exercises, practical tasks, and homework and submit them on time for evaluation.',
  },
  {
    ruleNo: 8,
    titleBn: 'পরীক্ষা ও সনদপত্রের শর্তাবলি',
    titleEn: 'Examinations & Certificate Eligibility',
    textBn:
      'কোর্স সমাপনীর লিখিত, অনলাইন MCQ ও প্র্যাকটিক্যাল মূল্যায়ন পরীক্ষায় উত্তীর্ণ হওয়া এবং বকেয়া শূন্য থাকা সাপেক্ষে যাচাইযোগ্য QR-যুক্ত সনদপত্র প্রদান করা হবে।',
    textEn:
      'Verifiable QR certificates are issued only after passing written/MCQ and practical assessments, meeting attendance criteria, and clearing all fee dues.',
  },
  {
    ruleNo: 9,
    titleBn: 'ব্যাচ সময়সূচি ও প্রশাসনিক সিদ্ধান্ত',
    titleEn: 'Schedule & Management Authority',
    textBn:
      'ব্যাচের সময়সূচি, ক্লাস রুটিন, বিশেষ ক্লাস, আসন বিন্যাস বা সরকারি/প্রাতিষ্ঠানিক ছুটি সংক্রান্ত কর্তৃপক্ষের সিদ্ধান্ত চূড়ান্ত বলে গণ্য হবে।',
    textEn:
      'Administrative decisions regarding class schedules, batch adjustments, room allocation, holidays, and special sessions shall be treated as final.',
  },
  {
    ruleNo: 10,
    titleBn: 'ভুয়া তথ্য বা নিয়ম ভঙ্গের ব্যবস্থা',
    titleEn: 'Violation & Cancellation Clause',
    textBn:
      'ভর্তির সময় ভুয়া তথ্য প্রদান, টানা অনুপস্থিতি অথবা প্রতিষ্ঠানের নিয়ম শৃঙ্খলা ভঙ্গ করলে কর্তৃপক্ষ কারণ দর্শানো বা ভর্তি সাময়িক/স্থায়ীভাবে বাতিল করার অধিকার সংরক্ষণ করে।',
    textEn:
      'Submission of false information, prolonged unexcused absence, or serious misconduct empowers management to suspend or cancel admission.',
  },
];

function parseRulesJson(raw: unknown): AdmissionRuleItem[] {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((item, idx) => ({
        ruleNo: Number(item.ruleNo || idx + 1),
        titleBn: String(item.titleBn || `নিয়ম ${idx + 1}`),
        titleEn: String(item.titleEn || `Rule ${idx + 1}`),
        textBn: String(item.textBn || ''),
        textEn: String(item.textEn || ''),
      }));
    }
  } catch {
    // fallback to defaults
  }
  return DEFAULT_ADMISSION_RULES;
}

function mapVersionRow(row: Record<string, unknown>): AdmissionRulesVersion {
  return {
    id: Number(row.id),
    version: String(row.version),
    titleBn: String(row.title_bn),
    titleEn: String(row.title_en),
    undertakingBn: String(row.undertaking_bn),
    undertakingEn: String(row.undertaking_en),
    rules: parseRulesJson(row.rules_json),
    changeNote: String(row.change_note || ''),
    updatedBy: String(row.updated_by || 'MUHAMMAD HIRA'),
    isActive: Boolean(row.is_active),
    createdAt: String(row.created_at || ''),
  };
}

function mapAgreementRow(row: Record<string, unknown>): AdmissionAgreementRecord {
  return {
    id: Number(row.id),
    agreementCode: String(row.agreement_code),
    sourceType:
      String(row.source_type) === 'existing_trainee' ? 'existing_trainee' : 'admission',
    admissionId: row.admission_id ? Number(row.admission_id) : null,
    applicationId: String(row.application_id || ''),
    studentUserId: row.student_user_id ? Number(row.student_user_id) : null,
    studentIdCode: String(row.student_id_code || ''),
    studentName: String(row.student_name),
    phone: String(row.phone || ''),
    courseTitle: String(row.course_title || ''),
    batchCode: String(row.batch_code || ''),
    rulesVersionId: Number(row.rules_version_id),
    rulesVersion: String(row.rules_version),
    rulesSnapshot: parseRulesJson(row.rules_snapshot_json),
    undertakingText: String(row.undertaking_text || DEFAULT_UNDERTAKING_BN),
    agreed: Boolean(row.agreed),
    digitalSignature: String(row.digital_signature || ''),
    acceptedAt: String(row.accepted_at),
    recordedBy: String(row.recorded_by || 'Applicant'),
  };
}

export function ensureDefaultAdmissionRulesSeeded(): void {
  const countRow = db
    .prepare('SELECT COUNT(*) as c FROM admission_rules_versions')
    .get() as { c: number };
  if (countRow.c === 0) {
    db.prepare(
      `INSERT INTO admission_rules_versions (
         version, title_bn, title_en, undertaking_bn, undertaking_en,
         rules_json, change_note, updated_by, is_active, created_at
       ) VALUES ('v1.0', ?, ?, ?, ?, ?, ?, 'MUHAMMAD HIRA', 1, datetime('now'))`,
    ).run(
      DEFAULT_ADMISSION_TITLE_BN,
      DEFAULT_ADMISSION_TITLE_EN,
      DEFAULT_UNDERTAKING_BN,
      DEFAULT_UNDERTAKING_EN,
      JSON.stringify(DEFAULT_ADMISSION_RULES),
      'Initial 10 official admission rules & undertaking agreement published.',
    );
  }
}

export function getActiveAdmissionRules(): AdmissionRulesVersion {
  ensureDefaultAdmissionRulesSeeded();
  const active = db
    .prepare(
      'SELECT * FROM admission_rules_versions WHERE is_active = 1 ORDER BY id DESC LIMIT 1',
    )
    .get() as Record<string, unknown> | undefined;
  if (active) return mapVersionRow(active);

  const latest = db
    .prepare('SELECT * FROM admission_rules_versions ORDER BY id DESC LIMIT 1')
    .get() as Record<string, unknown>;
  return mapVersionRow(latest);
}

export function listAdmissionRulesVersions(): AdmissionRulesVersion[] {
  ensureDefaultAdmissionRulesSeeded();
  const rows = db
    .prepare('SELECT * FROM admission_rules_versions ORDER BY id DESC')
    .all() as Record<string, unknown>[];
  return rows.map(mapVersionRow);
}

function computeNextVersionLabel(prevVersion: string): string {
  const match = /^v(\d+)\.(\d+)$/i.exec(prevVersion.trim());
  if (!match) return 'v1.1';
  const major = Number(match[1]);
  const minor = Number(match[2]) + 1;
  return `v${major}.${minor}`;
}

export function saveNewAdmissionRulesVersion(params: {
  titleBn?: string;
  titleEn?: string;
  undertakingBn: string;
  undertakingEn: string;
  rules: AdmissionRuleItem[];
  changeNote: string;
  updatedBy: string;
}): { activeVersion: AdmissionRulesVersion; versions: AdmissionRulesVersion[] } {
  const current = getActiveAdmissionRules();
  const nextVer = computeNextVersionLabel(current.version);

  const normalizedRules = params.rules.map((r, idx) => ({
    ruleNo: idx + 1,
    titleBn: String(r.titleBn || `নিয়ম ${idx + 1}`).trim(),
    titleEn: String(r.titleEn || `Rule ${idx + 1}`).trim(),
    textBn: String(r.textBn || '').trim(),
    textEn: String(r.textEn || '').trim(),
  }));

  db.prepare('UPDATE admission_rules_versions SET is_active = 0 WHERE is_active = 1').run();
  db.prepare(
    `INSERT INTO admission_rules_versions (
       version, title_bn, title_en, undertaking_bn, undertaking_en,
       rules_json, change_note, updated_by, is_active, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now'))`,
  ).run(
    nextVer,
    (params.titleBn || current.titleBn).trim(),
    (params.titleEn || current.titleEn).trim(),
    params.undertakingBn.trim(),
    params.undertakingEn.trim(),
    JSON.stringify(normalizedRules),
    params.changeNote.trim() || `Updated admission rules to ${nextVer}`,
    params.updatedBy,
  );

  return {
    activeVersion: getActiveAdmissionRules(),
    versions: listAdmissionRulesVersions(),
  };
}

export function generateAgreementCode(): string {
  const yr = new Date().getFullYear();
  const rand = Math.floor(1000 + Math.random() * 8999);
  return `OIT-AGR-${yr}-${rand}`;
}

export function recordAdmissionAgreement(params: {
  sourceType: 'admission' | 'existing_trainee';
  admissionId?: number | null;
  applicationId?: string;
  studentUserId?: number | null;
  studentIdCode?: string;
  studentName: string;
  phone?: string;
  courseTitle?: string;
  batchCode?: string;
  digitalSignature: string;
  acceptedAt?: string;
  acceptedIp?: string;
  recordedBy: string;
}): AdmissionAgreementRecord {
  const activeRules = getActiveAdmissionRules();
  const agreementCode = generateAgreementCode();
  const acceptedAt =
    params.acceptedAt && params.acceptedAt.trim()
      ? params.acceptedAt.trim()
      : new Date().toISOString().slice(0, 19).replace('T', ' ');
  const undertakingCombined = `${activeRules.undertakingBn}\n\n${activeRules.undertakingEn}`;

  const info = db
    .prepare(
      `INSERT INTO admission_agreements (
         agreement_code, source_type, admission_id, application_id,
         student_user_id, student_id_code, student_name, phone,
         course_title, batch_code, rules_version_id, rules_version,
         rules_snapshot_json, undertaking_text, agreed, digital_signature,
         accepted_at, accepted_ip, recorded_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
    )
    .run(
      agreementCode,
      params.sourceType,
      params.admissionId ?? null,
      params.applicationId || '',
      params.studentUserId ?? null,
      params.studentIdCode || '',
      params.studentName.trim(),
      params.phone || '',
      params.courseTitle || '',
      params.batchCode || '',
      activeRules.id,
      activeRules.version,
      JSON.stringify(activeRules.rules),
      undertakingCombined,
      params.digitalSignature.trim() || params.studentName.trim(),
      acceptedAt,
      params.acceptedIp || '',
      params.recordedBy,
    );

  const inserted = db
    .prepare('SELECT * FROM admission_agreements WHERE id = ?')
    .get(Number(info.lastInsertRowid)) as Record<string, unknown>;
  return mapAgreementRow(inserted);
}

export function listAdmissionAgreements(): AdmissionAgreementRecord[] {
  const rows = db
    .prepare('SELECT * FROM admission_agreements ORDER BY id DESC')
    .all() as Record<string, unknown>[];
  return rows.map(mapAgreementRow);
}

export function getAgreementByApplicationOrCode(
  applicationId?: string,
  agreementCode?: string,
): AdmissionAgreementRecord | null {
  if (agreementCode) {
    const byCode = db
      .prepare('SELECT * FROM admission_agreements WHERE agreement_code = ? LIMIT 1')
      .get(agreementCode) as Record<string, unknown> | undefined;
    if (byCode) return mapAgreementRow(byCode);
  }
  if (applicationId) {
    const byApp = db
      .prepare('SELECT * FROM admission_agreements WHERE application_id = ? ORDER BY id DESC LIMIT 1')
      .get(applicationId) as Record<string, unknown> | undefined;
    if (byApp) return mapAgreementRow(byApp);
  }
  return null;
}

export function getTraineeAgreements(
  userId: number,
  studentIdCode?: string | null,
  mobile?: string,
): AdmissionAgreementRecord[] {
  const rows = db
    .prepare(
      `SELECT * FROM admission_agreements
       WHERE student_user_id = ?
          OR (? != '' AND student_id_code = ?)
          OR (? != '' AND phone = ?)
       ORDER BY id DESC`,
    )
    .all(
      userId,
      studentIdCode || '',
      studentIdCode || '',
      mobile || '',
      mobile || '',
    ) as Record<string, unknown>[];
  return rows.map(mapAgreementRow);
}

export function listPendingLegacyTrainees(): {
  userId: number;
  fullName: string;
  mobile: string;
  studentIdCode: string;
  courseTitle: string;
  batchCode: string;
}[] {
  const trainees = db
    .prepare(
      `SELECT u.id, u.full_name, u.mobile, u.student_id_code,
              COALESCE(e.course_title, '') AS course_title,
              COALESCE(e.batch_code, '') AS batch_code
       FROM users u
       LEFT JOIN enrollments e ON e.student_user_id = u.id
       WHERE u.role = 'trainee' AND u.approval_status = 'approved'
       GROUP BY u.id
       ORDER BY u.id DESC`,
    )
    .all() as {
    id: number;
    full_name: string;
    mobile: string;
    student_id_code: string | null;
    course_title: string;
    batch_code: string;
  }[];

  const agreements = listAdmissionAgreements();
  return trainees
    .filter(
      (t) =>
        !agreements.some(
          (a) =>
            a.studentUserId === t.id ||
            (t.student_id_code && a.studentIdCode === t.student_id_code) ||
            (t.mobile && a.phone === t.mobile),
        ),
    )
    .map((t) => ({
      userId: t.id,
      fullName: t.full_name,
      mobile: t.mobile,
      studentIdCode: t.student_id_code || '',
      courseTitle: t.course_title,
      batchCode: t.batch_code,
    }));
}
