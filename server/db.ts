import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_CMS_CONFIG,
  DEFAULT_OFFICIAL_BRANDING,
  INITIAL_BATCHES,
  INITIAL_COURSES,
  INITIAL_FAQS,
  INITIAL_NOTICES,
  INITIAL_REVIEWS,
  INITIAL_TEACHERS,
  INITIAL_WORKSHOPS,
  INSTITUTION_INFO,
  SAMPLE_CERTIFICATES,
} from '../src/data/onnorokomData.ts';
import { MASTER_FEATURES_SEED, QA_TESTS_SEED } from './devTrackerData.ts';

const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export const DATA_DIR = dataDir;
const dbPath = path.join(dataDir, 'onnorokom.db');
export const db = new DatabaseSync(dbPath);

export const ADMIN_ACCOUNT_DEFAULTS = {
  fullName: 'ONNOROKOM-IT',
  mobile: '01861298104',
  legacyMobile: '01784630181',
  studentIdCode: 'OIT-CEO-001',
} as const;

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuffer = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuffer.length) return false;
  return crypto.timingSafeEqual(derived, storedBuffer);
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      mobile TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL CHECK(role IN ('super_admin', 'teacher', 'trainee', 'guardian', 'staff')),
      approval_status TEXT NOT NULL DEFAULT 'pending' CHECK(approval_status IN ('pending', 'approved', 'suspended', 'rejected')),
      profile_completed INTEGER NOT NULL DEFAULT 0,
      student_id_code TEXT,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER,
      extra_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cms_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS courses (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      title_bn TEXT NOT NULL,
      title_en TEXT NOT NULL,
      category TEXT NOT NULL,
      category_label_bn TEXT NOT NULL,
      category_label_en TEXT NOT NULL,
      duration_bn TEXT NOT NULL,
      duration_en TEXT NOT NULL,
      regular_fee INTEGER NOT NULL,
      offer_fee INTEGER NOT NULL,
      schedule_summary_bn TEXT NOT NULL,
      schedule_summary_en TEXT NOT NULL,
      total_seats INTEGER NOT NULL DEFAULT 20,
      available_seats INTEGER NOT NULL DEFAULT 10,
      eligibility_bn TEXT NOT NULL,
      eligibility_en TEXT NOT NULL,
      description_bn TEXT NOT NULL,
      description_en TEXT NOT NULL,
      syllabus_json TEXT NOT NULL DEFAULT '[]',
      outcomes_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'archived'))
    );

    CREATE TABLE IF NOT EXISTS batches (
      id TEXT PRIMARY KEY,
      batch_code TEXT NOT NULL UNIQUE,
      course_id TEXT NOT NULL,
      course_title_bn TEXT NOT NULL,
      course_title_en TEXT NOT NULL,
      instructor_name TEXT NOT NULL,
      days_bn TEXT NOT NULL,
      days_en TEXT NOT NULL,
      time_slot TEXT NOT NULL,
      room TEXT NOT NULL,
      seats_left INTEGER NOT NULL DEFAULT 10,
      status TEXT NOT NULL DEFAULT 'upcoming' CHECK(status IN ('upcoming', 'running', 'completed', 'cancelled'))
    );

    CREATE TABLE IF NOT EXISTS notices (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      category_bn TEXT NOT NULL,
      category_en TEXT NOT NULL,
      title_bn TEXT NOT NULL,
      title_en TEXT NOT NULL,
      summary_bn TEXT NOT NULL,
      summary_en TEXT NOT NULL,
      is_urgent INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS workshops (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      title_bn TEXT NOT NULL,
      title_en TEXT NOT NULL,
      mode_bn TEXT NOT NULL,
      mode_en TEXT NOT NULL,
      seats INTEGER NOT NULL DEFAULT 20,
      fee_label_bn TEXT NOT NULL,
      fee_label_en TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workshop_registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workshop_id TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      ticket_code TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id TEXT NOT NULL UNIQUE,
      student_name TEXT NOT NULL,
      guardian_name TEXT NOT NULL,
      dob TEXT NOT NULL,
      phone TEXT NOT NULL,
      whatsapp TEXT NOT NULL,
      address TEXT NOT NULL,
      education TEXT NOT NULL,
      emergency_contact TEXT NOT NULL,
      course_id TEXT NOT NULL,
      course_title TEXT NOT NULL,
      preferred_batch TEXT NOT NULL,
      preferred_start_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Under Review', 'Approved', 'Rejected', 'Correction Required', 'Enrolled')),
      review_note TEXT NOT NULL DEFAULT '',
      submitted_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS crm_leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      source TEXT NOT NULL,
      interest_course TEXT NOT NULL,
      follow_up_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      assigned_to TEXT NOT NULL DEFAULT 'MUHAMMAD HIRA',
      status TEXT NOT NULL DEFAULT 'New' CHECK(status IN ('New', 'Contacted', 'Interested', 'Converted', 'Closed')),
      score INTEGER NOT NULL DEFAULT 50,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS enrollments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_user_id INTEGER NOT NULL,
      student_id_code TEXT NOT NULL,
      student_name TEXT NOT NULL,
      course_id TEXT NOT NULL,
      course_title TEXT NOT NULL,
      batch_code TEXT NOT NULL,
      total_fee INTEGER NOT NULL,
      discount_amount INTEGER NOT NULL DEFAULT 0,
      paid_amount INTEGER NOT NULL DEFAULT 0,
      due_amount INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'completed', 'dropped')),
      enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (student_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_no TEXT NOT NULL UNIQUE,
      enrollment_id INTEGER NOT NULL,
      student_user_id INTEGER NOT NULL,
      student_name TEXT NOT NULL,
      amount INTEGER NOT NULL,
      method TEXT NOT NULL CHECK(method IN ('Cash', 'bKash', 'Nagad', 'Rocket')),
      tx_ref TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'verified' CHECK(status IN ('pending_verification', 'verified', 'refunded')),
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (enrollment_id) REFERENCES enrollments(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      vendor TEXT NOT NULL DEFAULT '',
      amount INTEGER NOT NULL,
      expense_date TEXT NOT NULL,
      approved_by TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_code TEXT NOT NULL,
      student_user_id INTEGER NOT NULL,
      student_name TEXT NOT NULL,
      att_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Present', 'Absent', 'Late', 'Leave')),
      marked_by TEXT NOT NULL,
      correction_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(batch_code, student_user_id, att_date)
    );

    CREATE TABLE IF NOT EXISTS qr_tokens (
      token TEXT PRIMARY KEY,
      batch_code TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_by TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      course_id TEXT NOT NULL,
      batch_code TEXT NOT NULL,
      exam_type TEXT NOT NULL CHECK(exam_type IN ('Written', 'Practical', 'Viva', 'Online MCQ')),
      total_marks INTEGER NOT NULL,
      pass_marks INTEGER NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 30,
      exam_date TEXT NOT NULL,
      questions_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('draft', 'published'))
    );

    CREATE TABLE IF NOT EXISTS question_bank (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id TEXT NOT NULL,
      question TEXT NOT NULL,
      options_json TEXT NOT NULL,
      correct_index INTEGER NOT NULL,
      explanation TEXT NOT NULL DEFAULT '',
      difficulty TEXT NOT NULL DEFAULT 'Medium' CHECK(difficulty IN ('Easy', 'Medium', 'Hard')),
      created_by TEXT NOT NULL DEFAULT 'MUHAMMAD HIRA',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS exam_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exam_id INTEGER NOT NULL,
      student_user_id INTEGER NOT NULL,
      student_name TEXT NOT NULL,
      marks_obtained REAL NOT NULL,
      grade TEXT NOT NULL,
      passed INTEGER NOT NULL,
      approved_by_admin INTEGER NOT NULL DEFAULT 0,
      submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(exam_id, student_user_id)
    );

    CREATE TABLE IF NOT EXISTS certificates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      serial TEXT NOT NULL UNIQUE,
      student_user_id INTEGER,
      student_id_code TEXT NOT NULL,
      student_name TEXT NOT NULL,
      course_title TEXT NOT NULL,
      duration TEXT NOT NULL,
      issue_date TEXT NOT NULL,
      grade TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Valid' CHECK(status IN ('Valid', 'Revoked')),
      revoke_reason TEXT NOT NULL DEFAULT '',
      approved_by TEXT NOT NULL DEFAULT 'MUHAMMAD HIRA'
    );

    CREATE TABLE IF NOT EXISTS materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id TEXT NOT NULL,
      title TEXT NOT NULL,
      material_type TEXT NOT NULL CHECK(material_type IN ('PDF', 'Word', 'Excel', 'PPT', 'Video')),
      description TEXT NOT NULL,
      resource_link TEXT NOT NULL DEFAULT '',
      uploaded_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id TEXT NOT NULL,
      batch_code TEXT NOT NULL,
      title TEXT NOT NULL,
      instructions TEXT NOT NULL,
      due_date TEXT NOT NULL,
      max_marks INTEGER NOT NULL DEFAULT 100,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      assignment_id INTEGER NOT NULL,
      student_user_id INTEGER NOT NULL,
      student_name TEXT NOT NULL,
      answer_text TEXT NOT NULL,
      attachment_name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Submitted' CHECK(status IN ('Submitted', 'Late', 'Revision Required', 'Graded')),
      marks INTEGER,
      feedback TEXT NOT NULL DEFAULT '',
      submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(assignment_id, student_user_id)
    );

    CREATE TABLE IF NOT EXISTS practice_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_user_id INTEGER NOT NULL,
      app_type TEXT NOT NULL CHECK(app_type IN ('typing', 'mouse')),
      lesson_name TEXT NOT NULL,
      score_value INTEGER NOT NULL,
      accuracy INTEGER NOT NULL,
      mistakes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel TEXT NOT NULL,
      sender_id INTEGER NOT NULL,
      sender_name TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      message TEXT NOT NULL,
      is_deleted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      target_user_id INTEGER,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      topic TEXT NOT NULL,
      appt_date TEXT NOT NULL,
      time_slot TEXT NOT NULL DEFAULT '11:00 AM',
      status TEXT NOT NULL DEFAULT 'Scheduled' CHECK(status IN ('Scheduled', 'Completed', 'Cancelled')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_code TEXT NOT NULL UNIQUE,
      user_id INTEGER,
      name TEXT NOT NULL DEFAULT 'Guest',
      phone TEXT NOT NULL,
      category TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Normal',
      subject TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open' CHECK(status IN ('Open', 'In Progress', 'Resolved')),
      resolution_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hr_staff (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      role_title TEXT NOT NULL,
      phone TEXT NOT NULL,
      monthly_salary INTEGER NOT NULL,
      attendance_days INTEGER NOT NULL DEFAULT 22,
      leave_days INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Active'
    );

    CREATE TABLE IF NOT EXISTS inventory_assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      condition_status TEXT NOT NULL DEFAULT 'Good',
      location TEXT NOT NULL DEFAULT 'Lab 01',
      assigned_to TEXT NOT NULL DEFAULT 'Shared Lab',
      warranty_until TEXT NOT NULL DEFAULT '2027-12-31'
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_reset_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      full_name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      recovery_code_hash TEXT NOT NULL DEFAULT '',
      expires_at INTEGER,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'code_issued', 'completed', 'rejected')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS student_photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      photo_uuid TEXT NOT NULL UNIQUE,
      student_user_id INTEGER,
      admission_id INTEGER,
      original_filename TEXT NOT NULL,
      cropped_filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending_review' CHECK(status IN ('pending_review', 'approved', 'rejected', 'correction_required')),
      review_note TEXT NOT NULL DEFAULT '',
      public_display_allowed INTEGER NOT NULL DEFAULT 1,
      uploaded_by TEXT NOT NULL DEFAULT 'Applicant',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS student_id_cards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_user_id INTEGER NOT NULL,
      student_id_code TEXT NOT NULL,
      enrollment_id INTEGER NOT NULL,
      admission_id INTEGER,
      photo_id INTEGER,
      full_name TEXT NOT NULL,
      course_id TEXT NOT NULL,
      course_title TEXT NOT NULL,
      batch_code TEXT NOT NULL,
      admission_date TEXT NOT NULL,
      issue_date TEXT NOT NULL,
      valid_until TEXT NOT NULL,
      qr_token TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'VALID' CHECK(status IN ('VALID', 'SUSPENDED', 'REVOKED')),
      status_reason TEXT NOT NULL DEFAULT '',
      reissue_count INTEGER NOT NULL DEFAULT 0,
      issued_by TEXT NOT NULL DEFAULT 'MUHAMMAD HIRA',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (student_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS dev_tracker_features (
      feature_key TEXT PRIMARY KEY,
      category_key TEXT NOT NULL,
      category_bn TEXT NOT NULL,
      category_en TEXT NOT NULL,
      title_bn TEXT NOT NULL,
      title_en TEXT NOT NULL,
      description TEXT NOT NULL,
      expected_functionality TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN (
        'NOT STARTED',
        'IN PROGRESS',
        'UI COMPLETED',
        'BACKEND COMPLETED',
        'DATABASE CONNECTED',
        'PENDING INTEGRATION',
        'COMPLETED BUT NOT TESTED',
        'COMPLETED AND TESTED',
        'FAILED / BUG',
        'BLOCKED / CONFIGURATION REQUIRED'
      )),
      frontend_status TEXT NOT NULL DEFAULT '',
      backend_status TEXT NOT NULL DEFAULT '',
      database_status TEXT NOT NULL DEFAULT '',
      api_integration_status TEXT NOT NULL DEFAULT '',
      permissions_status TEXT NOT NULL DEFAULT '',
      testing_status TEXT NOT NULL DEFAULT 'NOT TESTED' CHECK(testing_status IN ('PASS', 'FAIL', 'NOT TESTED', 'BLOCKED')),
      test_results TEXT NOT NULL DEFAULT '',
      known_bugs TEXT NOT NULL DEFAULT '',
      missing_functionality TEXT NOT NULL DEFAULT '',
      dependencies TEXT NOT NULL DEFAULT '',
      required_configuration TEXT NOT NULL DEFAULT '',
      next_steps TEXT NOT NULL DEFAULT '',
      dev_notes TEXT NOT NULL DEFAULT '',
      is_critical INTEGER NOT NULL DEFAULT 0,
      last_updated TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS dev_tracker_tests (
      test_key TEXT PRIMARY KEY,
      title_bn TEXT NOT NULL,
      title_en TEXT NOT NULL,
      category TEXT NOT NULL,
      expected_result TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'NOT TESTED' CHECK(status IN ('PASS', 'FAIL', 'NOT TESTED', 'BLOCKED')),
      evidence TEXT NOT NULL DEFAULT '',
      tested_by TEXT NOT NULL DEFAULT '',
      tested_at TEXT NOT NULL DEFAULT '',
      linked_feature_keys_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS dev_tracker_audits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      audited_by TEXT NOT NULL,
      summary_json TEXT NOT NULL,
      findings_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS dev_tracker_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      feature_key TEXT NOT NULL,
      feature_title TEXT NOT NULL DEFAULT '',
      old_status TEXT NOT NULL DEFAULT '',
      new_status TEXT NOT NULL DEFAULT '',
      change_summary TEXT NOT NULL DEFAULT '',
      comment_note TEXT NOT NULL DEFAULT '',
      issue_note TEXT NOT NULL DEFAULT '',
      resolution_note TEXT NOT NULL DEFAULT '',
      responsible_person TEXT NOT NULL DEFAULT 'MUHAMMAD HIRA',
      changed_by TEXT NOT NULL DEFAULT 'MUHAMMAD HIRA',
      changed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );


    CREATE TABLE IF NOT EXISTS class_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id TEXT NOT NULL,
      course_title_bn TEXT NOT NULL,
      course_title_en TEXT NOT NULL,
      batch_code TEXT NOT NULL,
      batch_name TEXT NOT NULL DEFAULT '',
      teacher_user_id INTEGER,
      teacher_name TEXT NOT NULL,
      classroom TEXT NOT NULL DEFAULT 'Lab 01',
      day_of_week TEXT NOT NULL CHECK(day_of_week IN ('Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday')),
      schedule_date TEXT NOT NULL DEFAULT '',
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL,
      class_type TEXT NOT NULL DEFAULT 'Practical' CHECK(class_type IN ('Theory', 'Practical', 'Exam', 'Workshop')),
      schedule_kind TEXT NOT NULL DEFAULT 'recurring' CHECK(schedule_kind IN ('recurring', 'special')),
      is_recurring INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'Scheduled' CHECK(status IN ('Scheduled', 'Completed', 'Cancelled', 'Rescheduled')),
      cancel_reason TEXT NOT NULL DEFAULT '',
      reschedule_note TEXT NOT NULL DEFAULT '',
      color_key TEXT NOT NULL DEFAULT 'sky',
      instructions TEXT NOT NULL DEFAULT '',
      is_archived INTEGER NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL DEFAULT 'MUHAMMAD HIRA',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS class_schedule_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_id INTEGER NOT NULL,
      action_type TEXT NOT NULL CHECK(action_type IN ('created', 'edited', 'rescheduled', 'cancelled', 'completed', 'archived', 'restored')),
      reason TEXT NOT NULL DEFAULT '',
      old_snapshot_json TEXT NOT NULL DEFAULT '{}',
      new_snapshot_json TEXT NOT NULL DEFAULT '{}',
      changed_by TEXT NOT NULL,
      changed_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (schedule_id) REFERENCES class_schedules(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS class_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_id INTEGER,
      batch_code TEXT NOT NULL,
      course_id TEXT NOT NULL,
      class_number INTEGER NOT NULL,
      session_date TEXT NOT NULL,
      teacher_name TEXT NOT NULL,
      topics_covered TEXT NOT NULL,
      lesson_summary TEXT NOT NULL DEFAULT '',
      homework TEXT NOT NULL DEFAULT '',
      next_class_topic TEXT NOT NULL DEFAULT '',
      attendance_summary TEXT NOT NULL DEFAULT '',
      created_by_user_id INTEGER,
      created_by_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS class_session_assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_id INTEGER,
      session_id INTEGER,
      batch_code TEXT NOT NULL,
      asset_kind TEXT NOT NULL CHECK(asset_kind IN ('photo', 'document', 'video')),
      title TEXT NOT NULL,
      stored_filename TEXT NOT NULL DEFAULT '',
      mime_type TEXT NOT NULL DEFAULT '',
      external_url TEXT NOT NULL DEFAULT '',
      uploaded_by_user_id INTEGER,
      uploaded_by_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS routine_holidays (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      holiday_date TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'Holiday' CHECK(kind IN ('Holiday', 'Special Schedule', 'Exam Day')),
      note TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT 'MUHAMMAD HIRA',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS routine_change_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_id INTEGER NOT NULL,
      teacher_user_id INTEGER NOT NULL,
      teacher_name TEXT NOT NULL,
      requested_day TEXT NOT NULL DEFAULT '',
      requested_date TEXT NOT NULL DEFAULT '',
      requested_start_time TEXT NOT NULL DEFAULT '',
      requested_end_time TEXT NOT NULL DEFAULT '',
      requested_classroom TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Approved', 'Rejected')),
      admin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (schedule_id) REFERENCES class_schedules(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS admission_rules_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      version TEXT NOT NULL UNIQUE,
      title_bn TEXT NOT NULL,
      title_en TEXT NOT NULL,
      undertaking_bn TEXT NOT NULL,
      undertaking_en TEXT NOT NULL,
      rules_json TEXT NOT NULL,
      change_note TEXT NOT NULL DEFAULT '',
      updated_by TEXT NOT NULL DEFAULT 'MUHAMMAD HIRA',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admission_agreements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agreement_code TEXT NOT NULL UNIQUE,
      source_type TEXT NOT NULL DEFAULT 'admission' CHECK(source_type IN ('admission', 'existing_trainee')),
      admission_id INTEGER,
      application_id TEXT NOT NULL DEFAULT '',
      student_user_id INTEGER,
      student_id_code TEXT NOT NULL DEFAULT '',
      student_name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      course_title TEXT NOT NULL DEFAULT '',
      batch_code TEXT NOT NULL DEFAULT '',
      rules_version_id INTEGER NOT NULL,
      rules_version TEXT NOT NULL,
      rules_snapshot_json TEXT NOT NULL,
      undertaking_text TEXT NOT NULL,
      agreed INTEGER NOT NULL DEFAULT 1,
      digital_signature TEXT NOT NULL DEFAULT '',
      accepted_at TEXT NOT NULL,
      accepted_ip TEXT NOT NULL DEFAULT '',
      recorded_by TEXT NOT NULL DEFAULT 'Applicant'
    );

    CREATE TABLE IF NOT EXISTS exam_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exam_id INTEGER NOT NULL,
      student_user_id INTEGER NOT NULL,
      student_name TEXT NOT NULL,
      started_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      submitted_at TEXT NOT NULL DEFAULT '',
      last_saved_at TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'in_progress' CHECK(status IN ('in_progress', 'submitted', 'auto_submitted')),
      draft_answers_json TEXT NOT NULL DEFAULT '{}',
      marked_review_json TEXT NOT NULL DEFAULT '[]',
      current_question_index INTEGER NOT NULL DEFAULT 0,
      UNIQUE(exam_id, student_user_id)
    );

    CREATE TABLE IF NOT EXISTS exam_media (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      media_uuid TEXT NOT NULL UNIQUE,
      file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      uploaded_by INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notification_user_states (
      notification_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      read_at TEXT NOT NULL DEFAULT '',
      is_archived INTEGER NOT NULL DEFAULT 0,
      archived_at TEXT NOT NULL DEFAULT '',
      is_deleted INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (notification_id, user_id),
      FOREIGN KEY (notification_id) REFERENCES notifications(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notification_preferences (
      user_id INTEGER PRIMARY KEY,
      desktop_sound INTEGER NOT NULL DEFAULT 0,
      mute_low_priority INTEGER NOT NULL DEFAULT 0,
      disabled_types_json TEXT NOT NULL DEFAULT '[]',
      email_digest INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS account_verification_challenges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      purpose TEXT NOT NULL,
      target_mobile TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      attempt_count INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 5,
      expires_at INTEGER NOT NULL,
      verified_at TEXT NOT NULL DEFAULT '',
      used_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS external_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      icon_type TEXT NOT NULL DEFAULT 'lucide' CHECK(icon_type IN ('lucide', 'image')),
      icon_value TEXT NOT NULL DEFAULT 'globe',
      category TEXT NOT NULL DEFAULT 'Computer Practice / Learning Tools',
      locations_json TEXT NOT NULL DEFAULT '["homepage","useful_links"]',
      display_order INTEGER NOT NULL DEFAULT 10,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      is_pinned INTEGER NOT NULL DEFAULT 0,
      open_in_new_tab INTEGER NOT NULL DEFAULT 1,
      is_archived INTEGER NOT NULL DEFAULT 0,
      archived_at TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT 'ONNOROKOM-IT',
      updated_by TEXT NOT NULL DEFAULT 'ONNOROKOM-IT',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS classroom_media (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      media_type TEXT NOT NULL CHECK(media_type IN ('image', 'video')),
      title_bn TEXT NOT NULL DEFAULT '',
      title_en TEXT NOT NULL,
      caption_bn TEXT NOT NULL DEFAULT '',
      caption_en TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Classroom Practice',
      source_kind TEXT NOT NULL DEFAULT 'upload' CHECK(source_kind IN ('upload', 'asset')),
      stored_filename TEXT NOT NULL DEFAULT '',
      stored_thumb_filename TEXT NOT NULL DEFAULT '',
      file_url TEXT NOT NULL,
      thumbnail_url TEXT NOT NULL DEFAULT '',
      mime_type TEXT NOT NULL DEFAULT '',
      display_order INTEGER NOT NULL DEFAULT 10,
      is_featured_home INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      is_archived INTEGER NOT NULL DEFAULT 0,
      uploaded_by TEXT NOT NULL DEFAULT 'ONNOROKOM-IT',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS custom_pages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title_bn TEXT NOT NULL,
      title_en TEXT NOT NULL,
      summary_bn TEXT NOT NULL DEFAULT '',
      summary_en TEXT NOT NULL DEFAULT '',
      content_bn TEXT NOT NULL,
      content_en TEXT NOT NULL,
      cta_label TEXT NOT NULL DEFAULT '',
      cta_url TEXT NOT NULL DEFAULT '',
      show_in_nav INTEGER NOT NULL DEFAULT 0,
      show_in_footer INTEGER NOT NULL DEFAULT 1,
      display_order INTEGER NOT NULL DEFAULT 10,
      is_published INTEGER NOT NULL DEFAULT 1,
      is_archived INTEGER NOT NULL DEFAULT 0,
      archived_at TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT 'ONNOROKOM-IT',
      updated_by TEXT NOT NULL DEFAULT 'ONNOROKOM-IT',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const ensureColumn = (table: string, col: string, definition: string) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
    if (!cols.some((c) => c.name === col)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${definition}`);
    }
  };

  ensureColumn('users', 'primary_photo_id', 'INTEGER');
  ensureColumn('admissions', 'photo_id', 'INTEGER');
  ensureColumn('admissions', 'rules_accepted', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('admissions', 'rules_accepted_at', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('admissions', 'rules_version', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('admissions', 'agreement_code', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('admissions', 'digital_signature', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('certificates', 'photo_id', 'INTEGER');
  ensureColumn('certificates', 'qr_token', 'TEXT');
  ensureColumn('certificates', 'enrollment_id', 'INTEGER');
  ensureColumn('certificates', 'completion_date', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('certificates', 'reissue_count', 'INTEGER NOT NULL DEFAULT 0');

  // Exam timer, question images, option images, written/practical support & answer review migrations
  ensureColumn('exams', 'start_at', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('exams', 'end_at', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('exams', 'target_trainee_ids_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('exams', 'is_enabled', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('exams', 'allow_answer_review', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('exams', 'show_correct_answers', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('exams', 'auto_publish_mcq', 'INTEGER NOT NULL DEFAULT 0');

  ensureColumn('question_bank', 'question_type', "TEXT NOT NULL DEFAULT 'mcq'");
  ensureColumn('question_bank', 'marks', 'REAL NOT NULL DEFAULT 1');
  ensureColumn('question_bank', 'image_url', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('question_bank', 'option_images_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('question_bank', 'is_archived', 'INTEGER NOT NULL DEFAULT 0');

  ensureColumn('exam_results', 'answers_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('exam_results', 'attempt_id', 'INTEGER');
  ensureColumn('exam_results', 'started_at', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('exam_results', 'ended_at', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('exam_results', 'teacher_feedback', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('exam_results', 'submission_mode', "TEXT NOT NULL DEFAULT 'manual'");
  ensureColumn('exam_results', 'grading_status', "TEXT NOT NULL DEFAULT 'graded'");
  ensureColumn('exam_results', 'review_released', 'INTEGER NOT NULL DEFAULT 1');

  ensureColumn('classroom_media', 'media_date', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(
    'classroom_media',
    'target_sections_json',
    `TEXT NOT NULL DEFAULT '["homepage","gallery"]'`,
  );
  ensureColumn('classroom_media', 'is_enabled', 'INTEGER NOT NULL DEFAULT 1');

  // Smart Notification Center column extensions on existing notifications table
  ensureColumn('notifications', 'notif_type', "TEXT NOT NULL DEFAULT 'general'");
  ensureColumn('notifications', 'priority', "TEXT NOT NULL DEFAULT 'Normal'");
  ensureColumn('notifications', 'target_role', "TEXT NOT NULL DEFAULT 'all'");
  ensureColumn('notifications', 'course_id', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('notifications', 'batch_code', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('notifications', 'teacher_user_id', 'INTEGER');
  ensureColumn('notifications', 'teacher_name', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('notifications', 'student_user_id', 'INTEGER');
  ensureColumn('notifications', 'student_name', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('notifications', 'student_id_code', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('notifications', 'application_id', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('notifications', 'related_entity_type', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('notifications', 'related_entity_id', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('notifications', 'action_tab', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('notifications', 'action_url', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('notifications', 'status_label', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('notifications', 'assigned_to_user_id', 'INTEGER');
  ensureColumn('notifications', 'assigned_to_name', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('notifications', 'dedupe_key', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('notifications', 'metadata_json', "TEXT NOT NULL DEFAULT '{}'");
  ensureColumn('notifications', 'is_global_archived', 'INTEGER NOT NULL DEFAULT 0');

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_notifications_dedupe ON notifications(dedupe_key);
    CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(id DESC);
    CREATE INDEX IF NOT EXISTS idx_notif_states_user ON notification_user_states(user_id, is_deleted, is_archived, is_read);
  `);

  seedInitialData();
}

function seedInitialData(): void {
  // 1. Seed or migrate primary Super Admin account (ONNOROKOM-IT / 01861298104)
  //    CEO official branding & signature ("MUHAMMAD HIRA / CEO – ONNOROKOM IT") remain strictly preserved.
  const existingAdmin = (
    db
      .prepare(
        "SELECT id, full_name, mobile, password_hash, role, approval_status FROM users WHERE role = 'super_admin' ORDER BY id ASC LIMIT 1",
      )
      .get() ||
    db
      .prepare('SELECT id, full_name, mobile, password_hash, role, approval_status FROM users WHERE mobile IN (?, ?) ORDER BY id ASC LIMIT 1')
      .get(ADMIN_ACCOUNT_DEFAULTS.mobile, ADMIN_ACCOUNT_DEFAULTS.legacyMobile)
  ) as
    | {
        id: number;
        full_name: string;
        mobile: string;
        password_hash: string;
        role: string;
        approval_status: string;
      }
    | undefined;

  const envAdminPass = (process.env.ADMIN_INITIAL_PASSWORD || '').trim();
  const envDigest = envAdminPass
    ? crypto.createHash('sha256').update(envAdminPass).digest('hex')
    : '';

  if (!existingAdmin) {
    const initialHash = envAdminPass ? hashPassword(envAdminPass) : '';
    db.prepare(
      `INSERT INTO users (full_name, mobile, password_hash, role, approval_status, profile_completed, student_id_code)
       VALUES (?, ?, ?, 'super_admin', 'approved', 1, ?)`,
    ).run(
      ADMIN_ACCOUNT_DEFAULTS.fullName,
      ADMIN_ACCOUNT_DEFAULTS.mobile,
      initialHash,
      ADMIN_ACCOUNT_DEFAULTS.studentIdCode,
    );

    if (envDigest) {
      db.prepare(
        `INSERT INTO cms_settings (key, value_json, updated_at)
         VALUES ('_admin_env_pw_digest', ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
      ).run(JSON.stringify({ digest: envDigest }));
    }
  } else {
    // One-time safe migration from legacy Super Admin identity (MUHAMMAD HIRA / 01784630181) to ONNOROKOM-IT / 01861298104
    const migrationDone = db
      .prepare("SELECT key FROM cms_settings WHERE key = '_admin_identity_migrated_v1'")
      .get();
    if (!migrationDone && existingAdmin.mobile === ADMIN_ACCOUNT_DEFAULTS.legacyMobile) {
      const mobileTaken = db
        .prepare('SELECT id FROM users WHERE mobile = ? AND id != ?')
        .get(ADMIN_ACCOUNT_DEFAULTS.mobile, existingAdmin.id);
      if (!mobileTaken) {
        db.prepare(
          "UPDATE users SET full_name = ?, mobile = ?, role = 'super_admin', approval_status = 'approved', profile_completed = 1 WHERE id = ?",
        ).run(ADMIN_ACCOUNT_DEFAULTS.fullName, ADMIN_ACCOUNT_DEFAULTS.mobile, existingAdmin.id);
        db.prepare(
          `INSERT INTO cms_settings (key, value_json, updated_at)
           VALUES ('_admin_identity_migrated_v1', ?, datetime('now'))
           ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
        ).run(JSON.stringify({ migratedAt: new Date().toISOString(), fromMobile: ADMIN_ACCOUNT_DEFAULTS.legacyMobile, toMobile: ADMIN_ACCOUNT_DEFAULTS.mobile }));
        db.prepare(
          `INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, target_type, target_id, details)
           VALUES (?, ?, 'super_admin', 'ADMIN_ACCOUNT_IDENTITY_MIGRATED', 'user', ?, ?)`,
        ).run(
          existingAdmin.id,
          ADMIN_ACCOUNT_DEFAULTS.fullName,
          String(existingAdmin.id),
          `Super Admin account identity migrated to ${ADMIN_ACCOUNT_DEFAULTS.fullName} (${ADMIN_ACCOUNT_DEFAULTS.mobile}); password hash preserved and CEO document signature unchanged.`,
        );
        existingAdmin.full_name = ADMIN_ACCOUNT_DEFAULTS.fullName;
        existingAdmin.mobile = ADMIN_ACCOUNT_DEFAULTS.mobile;
      }
    }

    // Ensure single canonical Super Admin privileges without resetting future profile customizations
    if (existingAdmin.role !== 'super_admin' || existingAdmin.approval_status !== 'approved') {
      db.prepare(
        "UPDATE users SET role = 'super_admin', approval_status = 'approved', profile_completed = 1 WHERE id = ?",
      ).run(existingAdmin.id);
    }

    if (envAdminPass) {
      const digestRow = db
        .prepare("SELECT value_json FROM cms_settings WHERE key = '_admin_env_pw_digest'")
        .get() as { value_json: string } | undefined;
      let lastDigest = '';
      if (digestRow) {
        try {
          lastDigest = String(JSON.parse(digestRow.value_json)?.digest || '');
        } catch {
          lastDigest = '';
        }
      }

      if (!existingAdmin.password_hash || lastDigest !== envDigest) {
        db.prepare(
          'UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = NULL WHERE id = ?',
        ).run(hashPassword(envAdminPass), existingAdmin.id);
        db.prepare(
          `INSERT INTO cms_settings (key, value_json, updated_at)
           VALUES ('_admin_env_pw_digest', ?, datetime('now'))
           ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
        ).run(JSON.stringify({ digest: envDigest }));
        db.prepare(
          `INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, target_type, target_id, details)
           VALUES (?, ?, 'super_admin', 'ADMIN_ENV_INITIALIZED', 'user', ?, ?)`,
        ).run(
          existingAdmin.id,
          existingAdmin.full_name,
          String(existingAdmin.id),
          'Super Admin password initialized/synced securely from ADMIN_INITIAL_PASSWORD environment secret.',
        );
      }
    }
  }

  // 2. CMS settings
  const cmsExists = db.prepare("SELECT key FROM cms_settings WHERE key = 'cms_config'").get();
  if (!cmsExists) {
    db.prepare('INSERT INTO cms_settings (key, value_json) VALUES (?, ?)').run(
      'cms_config',
      JSON.stringify(DEFAULT_CMS_CONFIG),
    );
    db.prepare('INSERT INTO cms_settings (key, value_json) VALUES (?, ?)').run(
      'system_settings',
      JSON.stringify({
        maintenanceMode: false,
        bkashNumber: '01861-298104 (Personal/Send Money)',
        nagadNumber: '01861-298104',
        rocketNumber: 'Configure in Admin Settings',
        enableGamification: true,
        enableAiAssistant: true,
        enableChat: true,
        enableFutureUpgrades: true,
      }),
    );
    db.prepare('INSERT INTO cms_settings (key, value_json) VALUES (?, ?)').run(
      'faqs',
      JSON.stringify(INITIAL_FAQS),
    );
    db.prepare('INSERT INTO cms_settings (key, value_json) VALUES (?, ?)').run(
      'reviews',
      JSON.stringify(INITIAL_REVIEWS),
    );
    db.prepare('INSERT INTO cms_settings (key, value_json) VALUES (?, ?)').run(
      'teachers',
      JSON.stringify(INITIAL_TEACHERS),
    );
  }

  const ensureSetting = (key: string, value: unknown) => {
    const row = db.prepare('SELECT key FROM cms_settings WHERE key = ?').get(key);
    if (!row) {
      db.prepare('INSERT INTO cms_settings (key, value_json) VALUES (?, ?)').run(
        key,
        JSON.stringify(value),
      );
    }
  };

  ensureSetting('id_card_template', {
    headerBg: '#0B2447',
    accentColor: '#0284C7',
    showPhotoPublicly: true,
    validityMonths: 12,
    footerNote:
      'This official ID card is property of ONNOROKOM IT. Verify validity anytime via QR code.',
  });

  ensureSetting('certificate_template', {
    titleEn: 'CERTIFICATE OF COMPLETION',
    titleBn: 'কোর্স সমাপ্তি সনদপত্র',
    subtitle:
      'has successfully completed all prescribed practical lab sessions and final evaluations for the program',
    sealText: 'OFFICIAL SEAL · ONNOROKOM IT · BISHWANATH, SYLHET',
    ceoSignatureLine: INSTITUTION_INFO.ceoSignatureLine,
    showPhotoOnCert: true,
  });

  ensureSetting('cert_eligibility_criteria', {
    minAttendancePct: 75,
    requireExamPass: true,
    requireAdminApproval: true,
    requireFullFeePaid: false,
  });

  ensureSetting('official_branding', DEFAULT_OFFICIAL_BRANDING);

  ensureSetting('contact_info', {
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

  // One-time upgrade of legacy default CEO signature string if untouched
  const existingCertTpl = db
    .prepare("SELECT value_json FROM cms_settings WHERE key = 'certificate_template'")
    .get() as { value_json: string } | undefined;
  if (existingCertTpl) {
    try {
      const parsed = JSON.parse(existingCertTpl.value_json);
      if (parsed && parsed.ceoSignatureLine === 'MUHAMMAD HIRA (CEO ONNOROKOM IT)') {
        parsed.ceoSignatureLine = INSTITUTION_INFO.ceoSignatureLine;
        db.prepare("UPDATE cms_settings SET value_json = ?, updated_at = datetime('now') WHERE key = 'certificate_template'").run(
          JSON.stringify(parsed),
        );
      }
    } catch {
      // ignore malformed JSON
    }
  }

  ensureSetting('routine_operating_hours', {
    openTime: '08:00',
    closeTime: '21:30',
    operatingDays: ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'],
  });

  ensureSetting('notification_settings', {
    enabledTypes: {
      admission_new: true,
      admission_pending_review: true,
      admission_decision: true,
      homework_submitted: true,
      homework_late: true,
      homework_graded: true,
      exam_started: true,
      exam_submitted: true,
      exam_results_published: true,
      payment_received: true,
      payment_overdue: true,
      student_account_activity: true,
      attendance_alert: true,
      chat_message: true,
      support_ticket: true,
      appointment_request: true,
      enrollment_request: true,
      system_security: true,
      routine_update: true,
    },
    teacherCanViewPayments: false,
    teacherCanViewSystemSecurity: false,
    retentionDays: 90,
    overdueFeeDays: 14,
    consecutiveAbsenceThreshold: 2,
    lowAttendancePctThreshold: 75,
  });

  // 3. Courses (5 initial official courses)
  const courseCount = (db.prepare('SELECT COUNT(*) as c FROM courses').get() as { c: number }).c;
  if (courseCount === 0) {
    const insertCourse = db.prepare(`
      INSERT INTO courses (
        id, code, title_bn, title_en, category, category_label_bn, category_label_en,
        duration_bn, duration_en, regular_fee, offer_fee, schedule_summary_bn, schedule_summary_en,
        total_seats, available_seats, eligibility_bn, eligibility_en, description_bn, description_en,
        syllabus_json, outcomes_json, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
    `);

    for (const c of INITIAL_COURSES) {
      insertCourse.run(
        c.id,
        c.code,
        c.title.bn,
        c.title.en,
        c.category,
        c.categoryLabel.bn,
        c.categoryLabel.en,
        c.duration.bn,
        c.duration.en,
        c.regularFee,
        c.offerFee,
        c.scheduleSummary.bn,
        c.scheduleSummary.en,
        c.totalSeats,
        c.availableSeats,
        c.eligibility.bn,
        c.eligibility.en,
        c.description.bn,
        c.description.en,
        JSON.stringify(c.syllabusModules),
        JSON.stringify(c.outcomes),
      );
    }
  }

  // 4. Batches
  const batchCount = (db.prepare('SELECT COUNT(*) as c FROM batches').get() as { c: number }).c;
  if (batchCount === 0) {
    const insertBatch = db.prepare(`
      INSERT INTO batches (id, batch_code, course_id, course_title_bn, course_title_en, instructor_name, days_bn, days_en, time_slot, room, seats_left, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const b of INITIAL_BATCHES) {
      insertBatch.run(
        b.id,
        b.batchCode,
        b.courseId,
        b.courseTitle.bn,
        b.courseTitle.en,
        b.instructor,
        b.days.bn,
        b.days.en,
        b.timeSlot,
        b.room,
        b.seatsLeft,
        b.status,
      );
    }
  }

  // 4b. Seed Initial Weekly Class Routine derived from initial batches (idempotent)
  const routineCount = (db.prepare('SELECT COUNT(*) as c FROM class_schedules').get() as { c: number }).c;
  if (routineCount === 0) {
    const insertSchedule = db.prepare(`
      INSERT INTO class_schedules (
        course_id, course_title_bn, course_title_en, batch_code, batch_name,
        teacher_user_id, teacher_name, classroom, day_of_week, schedule_date,
        start_time, end_time, duration_minutes, class_type, schedule_kind,
        is_recurring, status, color_key, instructions, created_by
      ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, '', ?, ?, 90, ?, 'recurring', 1, 'Scheduled', ?, ?, 'MUHAMMAD HIRA')
    `);
    const insertHist = db.prepare(`
      INSERT INTO class_schedule_history (schedule_id, action_type, reason, old_snapshot_json, new_snapshot_json, changed_by)
      VALUES (?, 'created', 'Initial batch timetable seed', '{}', ?, 'MUHAMMAD HIRA')
    `);

    const seedRows: Array<{
      courseId: string;
      bn: string;
      en: string;
      batchCode: string;
      batchName: string;
      teacher: string;
      room: string;
      days: string[];
      start: string;
      end: string;
      classType: 'Theory' | 'Practical' | 'Exam' | 'Workshop';
      color: string;
      instructions: string;
    }> = [
      {
        courseId: 'basic-computer',
        bn: 'বেসিক কম্পিউটার ও অফিস ম্যানেজমেন্ট',
        en: 'Basic Computer & Office Management',
        batchCode: 'BC-2605',
        batchName: 'Batch BC-2605 (Afternoon)',
        teacher: 'MUHAMMAD HIRA',
        room: 'Lab 01',
        days: ['Saturday', 'Monday', 'Wednesday'],
        start: '15:00',
        end: '16:30',
        classType: 'Practical',
        color: 'sky',
        instructions: 'প্রতিদিন টাইপিং ও এমএস অফিস প্র্যাকটিক্যাল অনুশীলন বাধ্যতামূলক।',
      },
      {
        courseId: 'excel-master-class',
        bn: 'এক্সেল মাস্টার ক্লাস',
        en: 'Excel Master Class',
        batchCode: 'EX-2605',
        batchName: 'Batch EX-2605 (Evening)',
        teacher: 'আশরাফুল ইসলাম',
        room: 'Lab 01',
        days: ['Sunday', 'Tuesday', 'Thursday'],
        start: '17:00',
        end: '18:30',
        classType: 'Practical',
        color: 'emerald',
        instructions: 'ফর্মুলা, পিভট টেবিল ও ড্যাশবোর্ড ল্যাব ওয়ার্কবুক সাথে রাখুন।',
      },
      {
        courseId: 'video-editing',
        bn: 'প্রফেশনাল ভিডিও এডিটিং',
        en: 'Professional Video Editing',
        batchCode: 'VE-2605',
        batchName: 'Batch VE-2605 (Morning)',
        teacher: 'তানভীর আহমেদ',
        room: 'Lab 02',
        days: ['Saturday', 'Monday', 'Wednesday'],
        start: '10:30',
        end: '12:00',
        classType: 'Practical',
        color: 'violet',
        instructions: 'র ফুটেজ ও প্রজেক্ট ফাইল পেনড্রাইভে নিয়ে আসুন।',
      },
      {
        courseId: 'digital-marketing',
        bn: 'ডিজিটাল মার্কেটিং ও ফ্রিল্যান্সিং',
        en: 'Digital Marketing & Freelancing',
        batchCode: 'DM-2605',
        batchName: 'Batch DM-2605 (Night)',
        teacher: 'আশরাফুল ইসলাম',
        room: 'Lab 02',
        days: ['Sunday', 'Tuesday', 'Thursday'],
        start: '19:00',
        end: '20:30',
        classType: 'Theory',
        color: 'amber',
        instructions: 'ক্যাম্পেইন অডিট ও মার্কেটপ্লেস প্রোফাইল প্রস্তুতি।',
      },
      {
        courseId: 'ai-advance',
        bn: 'এআই অ্যাডভান্স ও স্মার্ট প্রোডাক্টিভিটি',
        en: 'AI Advance & Smart Productivity',
        batchCode: 'AI-2605',
        batchName: 'Batch AI-2605 (Evening)',
        teacher: 'MUHAMMAD HIRA',
        room: 'Lab 01',
        days: ['Saturday', 'Monday', 'Wednesday'],
        start: '19:00',
        end: '20:30',
        classType: 'Workshop',
        color: 'indigo',
        instructions: 'প্রম্পট ইঞ্জিনিয়ারিং এবং এআই অটোমেশন হ্যান্ডস-অন ল্যাব।',
      },
    ];

    for (const row of seedRows) {
      for (const day of row.days) {
        const res = insertSchedule.run(
          row.courseId,
          row.bn,
          row.en,
          row.batchCode,
          row.batchName,
          row.teacher,
          row.room,
          day,
          row.start,
          row.end,
          row.classType,
          row.color,
          row.instructions,
        );
        insertHist.run(
          res.lastInsertRowid,
          JSON.stringify({ day, start: row.start, end: row.end, room: row.room, batchCode: row.batchCode }),
        );
      }
    }
  }

  // 5. Notices
  const noticeCount = (db.prepare('SELECT COUNT(*) as c FROM notices').get() as { c: number }).c;
  if (noticeCount === 0) {
    const insertNotice = db.prepare(`
      INSERT INTO notices (id, date, category_bn, category_en, title_bn, title_en, summary_bn, summary_en, is_urgent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const n of INITIAL_NOTICES) {
      insertNotice.run(
        n.id,
        n.date,
        n.category.bn,
        n.category.en,
        n.title.bn,
        n.title.en,
        n.summary.bn,
        n.summary.en,
        n.isUrgent ? 1 : 0,
      );
    }
  }

  // 6. Workshops
  const wsCount = (db.prepare('SELECT COUNT(*) as c FROM workshops').get() as { c: number }).c;
  if (wsCount === 0) {
    const insertWs = db.prepare(`
      INSERT INTO workshops (id, date, time, title_bn, title_en, mode_bn, mode_en, seats, fee_label_bn, fee_label_en)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const w of INITIAL_WORKSHOPS) {
      insertWs.run(
        w.id,
        w.date,
        w.time,
        w.title.bn,
        w.title.en,
        w.mode.bn,
        w.mode.en,
        w.seats,
        w.feeLabel.bn,
        w.feeLabel.en,
      );
    }
  }

  // 7. Sample Certificates
  const certCount = (db.prepare('SELECT COUNT(*) as c FROM certificates').get() as { c: number }).c;
  if (certCount === 0) {
    const insertCert = db.prepare(`
      INSERT INTO certificates (serial, student_id_code, student_name, course_title, duration, issue_date, grade, status, revoke_reason, approved_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const cert of SAMPLE_CERTIFICATES) {
      insertCert.run(
        cert.serial,
        cert.studentId,
        cert.studentName,
        cert.courseTitle,
        cert.duration,
        cert.issueDate,
        cert.grade,
        cert.status,
        cert.revokeReason || '',
        INSTITUTION_INFO.ceoName,
      );
    }
  }

  // Ensure all certificates have a unique qr_token
  const certsMissingToken = db
    .prepare("SELECT id, serial FROM certificates WHERE qr_token IS NULL OR qr_token = ''")
    .all() as { id: number; serial: string }[];
  for (const c of certsMissingToken) {
    const qrTok = `OIT-CRT-${crypto.createHash('sha256').update(c.serial + crypto.randomBytes(8).toString('hex')).digest('hex').slice(0, 16).toUpperCase()}`;
    db.prepare('UPDATE certificates SET qr_token = ?, completion_date = COALESCE(NULLIF(completion_date, \'\'), issue_date) WHERE id = ?').run(
      qrTok,
      c.id,
    );
  }

  // 8. Sample LMS Materials & Online MCQ Exam
  const matCount = (db.prepare('SELECT COUNT(*) as c FROM materials').get() as { c: number }).c;
  if (matCount === 0) {
    db.prepare(`
      INSERT INTO materials (course_id, title, material_type, description, resource_link, uploaded_by)
      VALUES
        ('basic-computer', 'MS Word & Bengali Typing Shortcut Sheet', 'PDF', 'অফিসিয়াল ডকুমেন্ট ফরম্যাটিং এবং অভ্র/বিজয় শর্টকাট গাইড।', '', 'MUHAMMAD HIRA'),
        ('excel-master-class', 'Excel VLOOKUP, XLOOKUP & Pivot Practice Workbook', 'Excel', 'বিক্রয় ও ইনভেন্টরি হিসাব অনুশীলনের প্র্যাকটিস ফাইল।', '', 'আশরাফুল ইসলাম'),
        ('ai-advance', 'Bengali & English Office Prompt Guidebook', 'PDF', 'দৈনন্দিন কাজে চ্যাটজিপিটি ও জেমিনি ব্যবহারের প্রম্পট তালিকা।', '', 'MUHAMMAD HIRA')
    `).run();
  }

  const examCount = (db.prepare('SELECT COUNT(*) as c FROM exams').get() as { c: number }).c;
  if (examCount === 0) {
    const sampleQuestions = [
      {
        id: 'q1',
        question: 'মাইক্রোসফট এক্সেলে যেকোনো ফর্মুলা শুরু করার আগে কোন চিহ্ন ব্যবহার করা হয়?',
        options: ['=', '#', '@', '$'],
        correctIndex: 0,
        explanation: 'এক্সেলের প্রতিটি ফর্মুলা সমান (=) চিহ্ন দিয়ে শুরু করতে হয়।',
      },
      {
        id: 'q2',
        question: 'কিবোর্ডে ডকুমেন্ট সেভ (Save) করার শর্টকাট কী কোনটি?',
        options: ['Ctrl + P', 'Ctrl + S', 'Ctrl + Z', 'Ctrl + A'],
        correctIndex: 1,
        explanation: 'Ctrl + S চাপলে ডকুমেন্ট সংরক্ষণ হয়।',
      },
      {
        id: 'q3',
        question: 'অন্যরকম আইটি কম্পিউটার ট্রেনিং সেন্টারের অবস্থান কোথায়?',
        options: ['বিশ্বনাথ, সিলেট', 'মৌলভীবাজার', 'হবিগঞ্জ', 'সুনামগঞ্জ'],
        correctIndex: 0,
        explanation: 'বিশ্বনাথ নিউ মার্কেট, প্রবাসী চত্বরের সামনে, বিশ্বনাথ, সিলেট।',
      },
    ];
    db.prepare(`
      INSERT INTO exams (title, course_id, batch_code, exam_type, total_marks, pass_marks, duration_minutes, exam_date, questions_json, status)
      VALUES (?, ?, ?, 'Online MCQ', 30, 18, 10, '2026-12-15', ?, 'published')
    `).run(
      'Basic Computer & Office Fundamentals Quiz',
      'basic-computer',
      'BC-2605',
      JSON.stringify(sampleQuestions),
    );
  }

  const qbankCount = (db.prepare('SELECT COUNT(*) as c FROM question_bank').get() as { c: number }).c;
  if (qbankCount === 0) {
    const insertQb = db.prepare(`
      INSERT INTO question_bank (course_id, question, options_json, correct_index, explanation, difficulty, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const initialQb: [string, string, string[], number, string, string, string][] = [
      [
        'basic-computer',
        'MS Word-এ সম্পূর্ণ ডকুমেন্ট সিলেক্ট (Select All) করার কিবোর্ড শর্টকাট কোনটি?',
        ['Ctrl + A', 'Ctrl + C', 'Ctrl + X', 'Ctrl + Z'],
        0,
        'Ctrl + A চাপলে পুরো ডকুমেন্টের টেক্সট ও অবজেক্ট একসাথে সিলেক্ট হয়।',
        'Easy',
        'MUHAMMAD HIRA',
      ],
      [
        'basic-computer',
        'Windows কম্পিউটারে কোনো ফাইল স্থায়ীভাবে (Recycle Bin ছাড়া) মুছে ফেলতে কোন শর্টকাট ব্যবহৃত হয়?',
        ['Delete', 'Shift + Delete', 'Ctrl + D', 'Alt + F4'],
        1,
        'Shift + Delete ব্যবহার করলে ফাইল Recycle Bin-এ না গিয়ে সরাসরি মুছে যায়।',
        'Medium',
        'MUHAMMAD HIRA',
      ],
      [
        'excel-master-class',
        'Excel-এ কলাম বা রো এর সংখ্যা যোগ করার স্ট্যান্ডার্ড ফাংশন কোনটি?',
        ['=ADD()', '=TOTAL()', '=SUM()', '=COUNT()'],
        2,
        '=SUM(range) দিয়ে নির্দিষ্ট সেলের সংখ্যাগুলো দ্রুত যোগ করা হয়।',
        'Easy',
        'আশরাফুল ইসলাম',
      ],
      [
        'excel-master-class',
        'বড় ডেটা টেবিল থেকে নির্দিষ্ট আইডি অনুযায়ী মান খুঁজে বের করতে Excel-এ কোন ফাংশন ব্যবহৃত হয়?',
        ['=PROPER()', '=VLOOKUP()', '=LEN()', '=TRIM()'],
        1,
        'VLOOKUP বা XLOOKUP বড় টেবিল থেকে দ্রুত তথ্য লুকআপ করতে ব্যবহৃত হয়।',
        'Medium',
        'আশরাফুল ইসলাম',
      ],
      [
        'ai-advance',
        'কার্যকর AI Prompt লেখার সময় নিচের কোনটি সবচেয়ে গুরুত্বপূর্ণ?',
        ['অস্পষ্ট এক শব্দ লেখা', 'প্রেক্ষাপট, ভূমিকা ও কাঙ্ক্ষিত আউটপুট ফরম্যাট স্পষ্ট করা', 'শুধু ইমোজি ব্যবহার করা', 'সব লেখা বড় হাতের অক্ষরে দেওয়া'],
        1,
        'প্রেক্ষাপট, ভূমিকা ও ফরম্যাট স্পষ্ট করলে AI থেকে নির্ভুল ও পেশাদার উত্তর পাওয়া যায়।',
        'Medium',
        'MUHAMMAD HIRA',
      ],
      [
        'video-editing',
        'ভিডিও এডিটিং টাইমলাইনে অপ্রয়োজনীয় অংশ কেটে আলাদা করার টুল কোনটি?',
        ['Razor / Cut Tool', 'Zoom Tool', 'Eye Dropper', 'Blur Brush'],
        0,
        'Razor বা Blade/Cut টুল দিয়ে ভিডিও ও অডিও ক্লিপ নির্দিষ্ট ফ্রেমে কাট করা হয়।',
        'Easy',
        'তানভীর আহমেদ',
      ],
    ];
    for (const q of initialQb) {
      insertQb.run(q[0], q[1], JSON.stringify(q[2]), q[3], q[4], q[5], q[6]);
    }
  }

  // 9. Sample HR Staff & Inventory Assets
  const staffCount = (db.prepare('SELECT COUNT(*) as c FROM hr_staff').get() as { c: number }).c;
  if (staffCount === 0) {
    db.prepare(`
      INSERT INTO hr_staff (staff_code, name, role_title, phone, monthly_salary, attendance_days, leave_days, status)
      VALUES
        ('STF-001', 'MUHAMMAD HIRA', 'CEO & Lead Instructor', '01784630181', 0, 26, 0, 'Active'),
        ('STF-002', 'আশরাফুল ইসলাম', 'Senior Instructor (Office & Excel)', '01700000002', 18000, 24, 1, 'Active'),
        ('STF-003', 'তানভীর আহমেদ', 'Instructor (Video Editing)', '01700000003', 16000, 23, 2, 'Active')
    `).run();
  }

  const assetCount = (db.prepare('SELECT COUNT(*) as c FROM inventory_assets').get() as { c: number }).c;
  if (assetCount === 0) {
    db.prepare(`
      INSERT INTO inventory_assets (asset_code, name, category, condition_status, location, assigned_to, warranty_until)
      VALUES
        ('PC-LAB-01', 'Desktop Workstation 01 (Core i5 + 22" Monitor)', 'Computer', 'Good', 'Lab 01', 'Trainee Station 1', '2027-06-30'),
        ('PC-LAB-02', 'Desktop Workstation 02 (Core i5 + 22" Monitor)', 'Computer', 'Good', 'Lab 01', 'Trainee Station 2', '2027-06-30'),
        ('PRJ-01', 'Epson Ceiling Classroom Projector', 'Projector', 'Good', 'Lab 01', 'Main Classroom', '2027-03-15'),
        ('UPS-01', 'Lab Central Online UPS 3KVA', 'UPS', 'Good', 'Lab 01', 'Server & Lab Rack', '2026-12-31')
    `).run();
  }

  // Ensure new tracker audit columns exist on pre-existing SQLite databases
  const trackerCols = (
    db.prepare('PRAGMA table_info(dev_tracker_features)').all() as { name: string }[]
  ).map((c) => c.name);
  if (!trackerCols.includes('resolution_notes')) {
    db.exec("ALTER TABLE dev_tracker_features ADD COLUMN resolution_notes TEXT NOT NULL DEFAULT ''");
  }
  if (!trackerCols.includes('assigned_to')) {
    db.exec("ALTER TABLE dev_tracker_features ADD COLUMN assigned_to TEXT NOT NULL DEFAULT 'MUHAMMAD HIRA'");
  }
  if (!trackerCols.includes('updated_by')) {
    db.exec("ALTER TABLE dev_tracker_features ADD COLUMN updated_by TEXT NOT NULL DEFAULT 'MUHAMMAD HIRA'");
  }

  // 10. Seed Master Feature Checklist & QA Testing Checklist (idempotent INSERT OR IGNORE — auto-adds new features)
  const insertFeature = db.prepare(`
    INSERT OR IGNORE INTO dev_tracker_features (
      feature_key, category_key, category_bn, category_en, title_bn, title_en,
      description, expected_functionality, status, frontend_status, backend_status,
      database_status, api_integration_status, permissions_status, testing_status,
      test_results, known_bugs, resolution_notes, missing_functionality, dependencies,
      required_configuration, next_steps, dev_notes, assigned_to, updated_by, is_critical, last_updated
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `);

  for (const f of MASTER_FEATURES_SEED) {
    insertFeature.run(
      f.featureKey,
      f.categoryKey,
      f.categoryBn,
      f.categoryEn,
      f.titleBn,
      f.titleEn,
      f.description,
      f.expectedFunctionality,
      f.status,
      f.frontendStatus,
      f.backendStatus,
      f.databaseStatus,
      f.apiIntegrationStatus,
      f.permissionsStatus,
      f.testingStatus,
      f.testResults,
      f.knownBugs,
      f.resolutionNotes || '',
      f.missingFunctionality,
      f.dependencies,
      f.requiredConfiguration,
      f.nextSteps,
      f.devNotes,
      f.assignedTo || 'MUHAMMAD HIRA',
      'System Audit',
      f.isCritical ? 1 : 0,
    );
  }

  const insertTest = db.prepare(`
    INSERT OR IGNORE INTO dev_tracker_tests (
      test_key, title_bn, title_en, category, expected_result, status,
      evidence, tested_by, tested_at, linked_feature_keys_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const t of QA_TESTS_SEED) {
    insertTest.run(
      t.testKey,
      t.titleBn,
      t.titleEn,
      t.category,
      t.expectedResult,
      t.status,
      t.evidence,
      t.testedBy,
      t.testedAt,
      JSON.stringify(t.linkedFeatureKeys),
    );
  }

  // Idempotent audit metadata sync so existing SQLite DBs reflect 2026-11-26 Full Website Audit findings
  const auditVerRow = db
    .prepare("SELECT value_json FROM cms_settings WHERE key = '_tracker_audit_version'")
    .get() as { value_json: string } | undefined;
  const currentAuditVersion = 'v4_full_audit_2026_11_26';
  if (!auditVerRow || auditVerRow.value_json !== JSON.stringify(currentAuditVersion)) {
    const syncAuditFields = db.prepare(`
      UPDATE dev_tracker_features
      SET known_bugs = ?,
          missing_functionality = ?,
          frontend_status = ?,
          backend_status = ?,
          database_status = ?,
          next_steps = ?,
          dev_notes = ?,
          testing_status = CASE
            WHEN ? IN ('attendance_qr', 'fees_payments_receipts', 'exams_quizzes_qbank') THEN ?
            ELSE testing_status
          END,
          status = CASE
            WHEN ? IN ('attendance_qr', 'fees_payments_receipts', 'exams_quizzes_qbank', 'ceo_signature_seal', 'social_links_qr_codes') THEN ?
            WHEN status NOT IN ('COMPLETED AND TESTED') AND ? IN ('IN PROGRESS', 'UI COMPLETED', 'BACKEND COMPLETED') THEN ?
            ELSE status
          END,
          test_results = CASE
            WHEN ? IN ('attendance_qr', 'fees_payments_receipts', 'ceo_signature_seal', 'social_links_qr_codes', 'student_photo_upload', 'exams_quizzes_qbank') THEN ?
            ELSE test_results
          END,
          updated_by = 'Full Website Audit (2026-11-26)',
          last_updated = datetime('now')
      WHERE feature_key = ?
    `);
    for (const f of MASTER_FEATURES_SEED) {
      syncAuditFields.run(
        f.knownBugs,
        f.missingFunctionality,
        f.frontendStatus,
        f.backendStatus,
        f.databaseStatus,
        f.nextSteps,
        f.devNotes,
        f.featureKey,
        f.testingStatus,
        f.featureKey,
        f.status,
        f.status,
        f.status,
        f.featureKey,
        f.testResults,
        f.featureKey,
      );
    }

    db.prepare(`
      INSERT INTO dev_tracker_history (
        feature_key, feature_title, old_status, new_status, change_summary,
        comment_note, issue_note, resolution_note, responsible_person, changed_by, changed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(
      'full_website_audit',
      'ONNOROKOM IT Full Website Feature Audit (2026-11-26)',
      'v3_audit',
      'v4_full_audit_2026_11_26',
      'সম্পূর্ণ ওয়েবসাইট, ৪২-টেবিল SQLite DB, API, RBAC, পরীক্ষা সিস্টেম, পিডিএফ, QR ও CMS যাচাই করে পূর্ণাঙ্গ অডিট রিপোর্ট ও ৫টি নতুন গ্রানুলার ফিচার ট্র্যাকারে সংরক্ষণ করা হয়েছে।',
      'আসল কোড ও ডাটাবেস অনুযায়ী আনটেস্টেড ফিচার (Attendance TEST-16, Fees TEST-13..15) কঠোরভাবে COMPLETED BUT NOT TESTED-এ সমন্বয় করা হয়েছে।',
      'PortalDashboard 3 raw photo <img> tags, Exam timer/image/answer review gaps, CEO signature format, ID Card social QRs, Admission rules agreement, Payment gateway keys pending.',
      'সকল গ্যাপ ট্র্যাকারে Priority 1–5 অনুসারে তালিকাভুক্ত করা হয়েছে; ওয়েবসাইট UNPUBLISHED রয়েছে।',
      'MUHAMMAD HIRA',
      'MUHAMMAD HIRA (System Audit)',
    );

    db.prepare(
      `INSERT INTO cms_settings (key, value_json, updated_at)
       VALUES ('_tracker_audit_version', ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
    ).run(JSON.stringify(currentAuditVersion));
  }

  // 11. External Website & Practice Tools Links Seed (idempotent)
  const extLinksCount = (db.prepare('SELECT COUNT(*) as c FROM external_links').get() as { c: number }).c;
  if (extLinksCount === 0) {
    db.prepare(`
      INSERT INTO external_links (
        title, url, description, icon_type, icon_value, category, locations_json,
        display_order, is_enabled, is_pinned, open_in_new_tab, is_archived,
        created_by, updated_by
      ) VALUES (?, ?, ?, 'lucide', 'mouse_keyboard', ?, ?, 1, 1, 1, 1, 0, ?, ?)
    `).run(
      'ONNOROKOM IT Mouse & Keyboard Practice',
      'https://onnorokomit.netlify.app/',
      'A dedicated interactive practice website designed to help our trainees overcome mouse-hand and keyboard typing difficulties through practical exercises.',
      'Computer Practice / Learning Tools',
      JSON.stringify([
        'homepage',
        'student_dashboard',
        'learning_resources',
        'practice_tools',
        'footer',
        'useful_links',
      ]),
      ADMIN_ACCOUNT_DEFAULTS.fullName,
      ADMIN_ACCOUNT_DEFAULTS.fullName,
    );
  }

  // 12. Classroom Photo & Video CMS Authentic Media Seed (idempotent)
  const mediaCount = (db.prepare('SELECT COUNT(*) as c FROM classroom_media').get() as { c: number }).c;
  if (mediaCount === 0) {
    const insertMedia = db.prepare(`
      INSERT INTO classroom_media (
        media_type, title_bn, title_en, caption_bn, caption_en, description,
        category, source_kind, stored_filename, file_url, mime_type,
        display_order, is_featured_home, is_published, is_archived, uploaded_by
      ) VALUES ('image', ?, ?, ?, ?, ?, ?, 'asset', '', ?, 'image/png', ?, 1, 1, 0, ?)
    `);
    insertMedia.run(
      'অন্যরকম আইটি প্র্যাকটিক্যাল কম্পিউটার ল্যাব',
      'ONNOROKOM IT Practical Computer Lab',
      'বিশ্বনাথ ক্যাম্পাসের প্র্যাকটিক্যাল কম্পিউটার ল্যাব — প্রতিটি শিক্ষার্থীর জন্য পৃথক ডেস্কটপ কম্পিউটার।',
      'Practical Computer Lab at Bishwanath Campus — individual workstations for every student.',
      'Authentic hands-on training session in our Bishwanath computer lab.',
      'Classroom Practice',
      '/assets/aistudio/dbba0fe8-6d48-413e-a8ee-46e98d41e1bb_7c931d48.png',
      1,
      ADMIN_ACCOUNT_DEFAULTS.fullName,
    );
    insertMedia.run(
      'অফিসিয়াল ব্র্যান্ড লোগো — অন্যরকম আইটি',
      'Official Institution Emblem — ONNOROKOM IT',
      'অফিসিয়াল লোগো ও ব্র্যান্ড পরিচয় · বিশ্বনাথ, সিলেট।',
      'Official Emblem & Brand Identity · Bishwanath, Sylhet.',
      'Official authentic logo of ONNOROKOM IT Computer Training Center.',
      'Promotional',
      '/assets/aistudio/logo.png_9f035d7f.jpeg',
      2,
      ADMIN_ACCOUNT_DEFAULTS.fullName,
    );
  }
  db.exec(`
    UPDATE classroom_media
    SET media_date = CASE WHEN media_date = '' THEN substr(created_at, 1, 10) ELSE media_date END
    WHERE media_date = '';
    UPDATE classroom_media
    SET target_sections_json = '["homepage","gallery","about","facilities"]'
    WHERE source_kind = 'asset' AND target_sections_json = '["homepage","gallery"]';
  `);
}

export function writeAuditLog(params: {
  actorId?: number | null;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: string;
}): void {
  db.prepare(`
    INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, target_type, target_id, details)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.actorId ?? null,
    params.actorName,
    params.actorRole,
    params.action,
    params.targetType,
    params.targetId,
    params.details || '',
  );
}

export function getOrCreateSessionPepper(): string {
  const envSecret = (process.env.SESSION_SECRET || '').trim();
  if (envSecret) return envSecret;

  const row = db
    .prepare("SELECT value_json FROM cms_settings WHERE key = '_server_session_pepper'")
    .get() as { value_json: string } | undefined;
  if (row) {
    try {
      const parsed = JSON.parse(row.value_json);
      if (typeof parsed?.pepper === 'string' && parsed.pepper.length >= 32) {
        return parsed.pepper;
      }
    } catch {
      // Regenerate below if corrupted
    }
  }
  const generated = crypto.randomBytes(32).toString('hex');
  db.prepare(
    `INSERT INTO cms_settings (key, value_json, updated_at)
     VALUES ('_server_session_pepper', ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
  ).run(JSON.stringify({ pepper: generated }));
  return generated;
}
