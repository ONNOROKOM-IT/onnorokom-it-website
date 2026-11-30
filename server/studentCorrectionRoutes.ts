import { Express, Response } from 'express';
import { db, writeAuditLog } from './db.ts';
import { createSmartNotification } from './notificationService.ts';
import { saveStudentPhotoPair } from './photoStorage.ts';
import {
  AuthenticatedRequest,
  requireAuth,
  requireRole,
} from './security.ts';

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

function safeParseJson(raw: unknown): Record<string, unknown> {
  if (typeof raw !== 'string' || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function findLinkedAdmission(userId: number, mobile: string): Record<string, unknown> | undefined {
  const viaCard = db
    .prepare(
      `SELECT a.*
       FROM student_id_cards c
       JOIN admissions a ON a.id = c.admission_id
       WHERE c.student_user_id = ?
       ORDER BY c.id DESC LIMIT 1`,
    )
    .get(userId) as Record<string, unknown> | undefined;
  if (viaCard) return viaCard;

  if (mobile) {
    return db
      .prepare('SELECT * FROM admissions WHERE phone = ? ORDER BY id DESC LIMIT 1')
      .get(mobile) as Record<string, unknown> | undefined;
  }
  return undefined;
}

export function registerStudentCorrectionRoutes(app: Express): void {
  // Super Admin only: load full editable profile + history
  app.get(
    '/api/admin/students/:userId/profile-full',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const userId = Number(req.params.userId);
      const userRow = db
        .prepare(
          `SELECT id, full_name, mobile, role, approval_status, profile_completed,
                  student_id_code, primary_photo_id, extra_json, created_at
           FROM users WHERE id = ?`,
        )
        .get(userId) as Record<string, unknown> | undefined;

      if (!userRow) {
        res.status(404).json({ error: 'Student user account not found.' });
        return;
      }

      const extra = safeParseJson(userRow.extra_json);
      const admission = findLinkedAdmission(userId, String(userRow.mobile || ''));
      const enrollments = db
        .prepare('SELECT * FROM enrollments WHERE student_user_id = ? ORDER BY id DESC')
        .all(userId) as Record<string, unknown>[];
      const idCards = db
        .prepare(
          `SELECT c.*, sp.photo_uuid, sp.status AS photo_status
           FROM student_id_cards c
           LEFT JOIN student_photos sp ON sp.id = c.photo_id
           WHERE c.student_user_id = ?
           ORDER BY c.id DESC`,
        )
        .all(userId) as Record<string, unknown>[];
      const certificates = db
        .prepare(
          'SELECT id, serial, student_name, course_title, duration, issue_date, grade, status, photo_id FROM certificates WHERE student_user_id = ? OR student_id_code = ? ORDER BY id DESC',
        )
        .all(userId, String(userRow.student_id_code || '')) as Record<string, unknown>[];

      const primaryEnr = enrollments[0];
      const primaryPhoto = userRow.primary_photo_id
        ? (db
            .prepare('SELECT id, photo_uuid, status, uploaded_by, created_at FROM student_photos WHERE id = ?')
            .get(Number(userRow.primary_photo_id)) as Record<string, unknown> | undefined)
        : undefined;

      const auditHistory = db
        .prepare(
          `SELECT id, actor_name, actor_role, action, target_type, target_id, details, created_at
           FROM audit_logs
           WHERE target_type IN ('student_record', 'student_photo') AND target_id = ?
           ORDER BY id DESC LIMIT 40`,
        )
        .all(String(userId)) as Record<string, unknown>[];

      res.json({
        profile: {
          userId: Number(userRow.id),
          studentIdCode: String(userRow.student_id_code || ''),
          role: String(userRow.role),
          approvalStatus: String(userRow.approval_status),
          fullName: String(userRow.full_name || ''),
          fatherName: String(extra.fatherName || ''),
          motherName: String(extra.motherName || ''),
          guardianName: String(extra.guardianName || admission?.guardian_name || ''),
          mobile: String(userRow.mobile || ''),
          whatsapp: String(extra.whatsapp || admission?.whatsapp || ''),
          address: String(extra.address || admission?.address || ''),
          dob: String(extra.dob || admission?.dob || ''),
          education: String(extra.education || admission?.education || ''),
          emergencyContact: String(extra.emergencyContact || admission?.emergency_contact || ''),
          nidOrBirthReg: String(extra.nidOrBirthReg || ''),
          notes: String(extra.notes || ''),
          enrollmentId: primaryEnr ? Number(primaryEnr.id) : null,
          courseId: String(primaryEnr?.course_id || admission?.course_id || ''),
          courseTitle: String(primaryEnr?.course_title || admission?.course_title || ''),
          batchCode: String(primaryEnr?.batch_code || admission?.preferred_batch || ''),
          admissionDate: String(
            idCards[0]?.admission_date ||
              (primaryEnr?.enrolled_at ? String(primaryEnr.enrolled_at).slice(0, 10) : '') ||
              admission?.preferred_start_date ||
              '',
          ),
          primaryPhotoId: userRow.primary_photo_id ? Number(userRow.primary_photo_id) : null,
          primaryPhotoStatus: primaryPhoto ? String(primaryPhoto.status) : null,
          admissionApplicationId: admission ? String(admission.application_id) : null,
        },
        enrollments,
        idCards,
        certificates,
        auditHistory,
      });
    },
  );

  // Super Admin only: correct student record + sync portal & active ID cards + write diff audit log
  app.put(
    '/api/admin/students/:userId/correct',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const userId = Number(req.params.userId);
      const body = req.body || {};
      const reason = String(body.reason || '').trim();
      if (reason.length < 5) {
        res.status(400).json({ error: 'Mandatory audit reason is required (minimum 5 characters).' });
        return;
      }

      const userRow = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(userId) as Record<string, unknown> | undefined;
      if (!userRow) {
        res.status(404).json({ error: 'Student account not found.' });
        return;
      }
      if (userRow.role === 'super_admin') {
        res.status(403).json({ error: 'Use Admin Account Security panel to modify Super Admin account.' });
        return;
      }

      const nextName =
        body.fullName !== undefined ? String(body.fullName).trim() : String(userRow.full_name || '');
      if (nextName.length < 2) {
        res.status(400).json({ error: 'Student full name is required.' });
        return;
      }

      const oldMobile = String(userRow.mobile || '');
      const nextMobile =
        body.mobile !== undefined ? normalizeMobile(String(body.mobile)) : oldMobile;
      if (!/^01[3-9]\d{8}$/.test(nextMobile)) {
        res.status(400).json({ error: 'Enter a valid 11-digit Bangladeshi mobile number (01XXXXXXXXX).' });
        return;
      }
      const duplicateMobile = db
        .prepare('SELECT id FROM users WHERE mobile = ? AND id != ?')
        .get(nextMobile, userId);
      if (duplicateMobile) {
        res.status(409).json({ error: 'Another user account already uses this mobile number.' });
        return;
      }

      const oldExtra = safeParseJson(userRow.extra_json);
      const linkedAdm = findLinkedAdmission(userId, oldMobile);
      const primaryEnr = db
        .prepare('SELECT * FROM enrollments WHERE student_user_id = ? ORDER BY id DESC LIMIT 1')
        .get(userId) as Record<string, unknown> | undefined;

      const targetEnrollmentId =
        body.enrollmentId && Number.isFinite(Number(body.enrollmentId))
          ? Number(body.enrollmentId)
          : primaryEnr
            ? Number(primaryEnr.id)
            : null;

      let nextCourseId =
        body.courseId !== undefined
          ? String(body.courseId).trim()
          : String(primaryEnr?.course_id || linkedAdm?.course_id || '');
      let nextCourseTitle =
        body.courseTitle !== undefined
          ? String(body.courseTitle).trim()
          : String(primaryEnr?.course_title || linkedAdm?.course_title || '');

      if (nextCourseId) {
        const courseRow = db
          .prepare('SELECT id, title_en, title_bn FROM courses WHERE id = ?')
          .get(nextCourseId) as { id: string; title_en: string; title_bn: string } | undefined;
        if (courseRow && (body.courseId !== undefined || !nextCourseTitle)) {
          nextCourseTitle = `${courseRow.title_bn} (${courseRow.title_en})`;
        }
      }

      const nextBatchCode =
        body.batchCode !== undefined
          ? String(body.batchCode).trim()
          : String(primaryEnr?.batch_code || linkedAdm?.preferred_batch || '');
      const nextAdmissionDate =
        body.admissionDate !== undefined
          ? String(body.admissionDate).trim()
          : String(
              (primaryEnr?.enrolled_at ? String(primaryEnr.enrolled_at).slice(0, 10) : '') ||
                linkedAdm?.preferred_start_date ||
                '',
            );

      const beforeFields: Record<string, string> = {
        fullName: String(userRow.full_name || ''),
        mobile: oldMobile,
        fatherName: String(oldExtra.fatherName || ''),
        motherName: String(oldExtra.motherName || ''),
        guardianName: String(oldExtra.guardianName || linkedAdm?.guardian_name || ''),
        whatsapp: String(oldExtra.whatsapp || linkedAdm?.whatsapp || ''),
        address: String(oldExtra.address || linkedAdm?.address || ''),
        dob: String(oldExtra.dob || linkedAdm?.dob || ''),
        education: String(oldExtra.education || linkedAdm?.education || ''),
        emergencyContact: String(oldExtra.emergencyContact || linkedAdm?.emergency_contact || ''),
        nidOrBirthReg: String(oldExtra.nidOrBirthReg || ''),
        notes: String(oldExtra.notes || ''),
        courseId: String(primaryEnr?.course_id || linkedAdm?.course_id || ''),
        courseTitle: String(primaryEnr?.course_title || linkedAdm?.course_title || ''),
        batchCode: String(primaryEnr?.batch_code || linkedAdm?.preferred_batch || ''),
        admissionDate: String(
          (primaryEnr?.enrolled_at ? String(primaryEnr.enrolled_at).slice(0, 10) : '') ||
            linkedAdm?.preferred_start_date ||
            '',
        ),
      };

      const afterFields: Record<string, string> = {
        fullName: nextName,
        mobile: nextMobile,
        fatherName:
          body.fatherName !== undefined ? String(body.fatherName).trim() : beforeFields.fatherName,
        motherName:
          body.motherName !== undefined ? String(body.motherName).trim() : beforeFields.motherName,
        guardianName:
          body.guardianName !== undefined
            ? String(body.guardianName).trim()
            : beforeFields.guardianName,
        whatsapp:
          body.whatsapp !== undefined ? String(body.whatsapp).trim() : beforeFields.whatsapp,
        address: body.address !== undefined ? String(body.address).trim() : beforeFields.address,
        dob: body.dob !== undefined ? String(body.dob).trim() : beforeFields.dob,
        education:
          body.education !== undefined ? String(body.education).trim() : beforeFields.education,
        emergencyContact:
          body.emergencyContact !== undefined
            ? String(body.emergencyContact).trim()
            : beforeFields.emergencyContact,
        nidOrBirthReg:
          body.nidOrBirthReg !== undefined
            ? String(body.nidOrBirthReg).trim()
            : beforeFields.nidOrBirthReg,
        notes: body.notes !== undefined ? String(body.notes).trim() : beforeFields.notes,
        courseId: nextCourseId,
        courseTitle: nextCourseTitle,
        batchCode: nextBatchCode,
        admissionDate: nextAdmissionDate,
      };

      const diff: Record<string, { before: string; after: string }> = {};
      for (const k of Object.keys(afterFields)) {
        if (beforeFields[k] !== afterFields[k]) {
          diff[k] = { before: beforeFields[k], after: afterFields[k] };
        }
      }

      if (Object.keys(diff).length === 0) {
        res.status(400).json({ error: 'No changes detected in student profile fields.' });
        return;
      }

      const nextExtra = {
        ...oldExtra,
        fatherName: afterFields.fatherName,
        motherName: afterFields.motherName,
        guardianName: afterFields.guardianName,
        whatsapp: afterFields.whatsapp,
        address: afterFields.address,
        dob: afterFields.dob,
        education: afterFields.education,
        emergencyContact: afterFields.emergencyContact,
        nidOrBirthReg: afterFields.nidOrBirthReg,
        notes: afterFields.notes,
        lastCorrectedAt: new Date().toISOString(),
        lastCorrectedBy: req.user!.fullName,
      };

      db.exec('BEGIN');
      try {
        // 1. Update users table
        db.prepare(
          'UPDATE users SET full_name = ?, mobile = ?, extra_json = ? WHERE id = ?',
        ).run(nextName, nextMobile, JSON.stringify(nextExtra), userId);

        // 2. Sync student name across all enrollments; sync course/batch/date on target enrollment
        db.prepare('UPDATE enrollments SET student_name = ? WHERE student_user_id = ?').run(
          nextName,
          userId,
        );
        if (targetEnrollmentId) {
          db.prepare(
            `UPDATE enrollments
             SET course_id = COALESCE(NULLIF(?, ''), course_id),
                 course_title = COALESCE(NULLIF(?, ''), course_title),
                 batch_code = COALESCE(NULLIF(?, ''), batch_code),
                 enrolled_at = COALESCE(NULLIF(?, ''), enrolled_at)
             WHERE id = ? AND student_user_id = ?`,
          ).run(
            afterFields.courseId,
            afterFields.courseTitle,
            afterFields.batchCode,
            afterFields.admissionDate,
            targetEnrollmentId,
            userId,
          );
        }

        // 3. Sync active (VALID) Student ID cards; historical REVOKED cards remain untouched
        db.prepare(
          `UPDATE student_id_cards
           SET full_name = ?,
               course_id = COALESCE(NULLIF(?, ''), course_id),
               course_title = COALESCE(NULLIF(?, ''), course_title),
               batch_code = COALESCE(NULLIF(?, ''), batch_code),
               admission_date = COALESCE(NULLIF(?, ''), admission_date),
               updated_at = datetime('now')
           WHERE student_user_id = ? AND status = 'VALID'`,
        ).run(
          nextName,
          afterFields.courseId,
          afterFields.courseTitle,
          afterFields.batchCode,
          afterFields.admissionDate,
          userId,
        );

        // 4. Sync latest linked admission record if present
        if (linkedAdm) {
          db.prepare(
            `UPDATE admissions
             SET student_name = ?,
                 guardian_name = COALESCE(NULLIF(?, ''), guardian_name),
                 dob = COALESCE(NULLIF(?, ''), dob),
                 phone = ?,
                 whatsapp = COALESCE(NULLIF(?, ''), whatsapp),
                 address = COALESCE(NULLIF(?, ''), address),
                 education = COALESCE(NULLIF(?, ''), education),
                 emergency_contact = COALESCE(NULLIF(?, ''), emergency_contact),
                 course_id = COALESCE(NULLIF(?, ''), course_id),
                 course_title = COALESCE(NULLIF(?, ''), course_title),
                 preferred_batch = COALESCE(NULLIF(?, ''), preferred_batch),
                 preferred_start_date = COALESCE(NULLIF(?, ''), preferred_start_date)
             WHERE id = ?`,
          ).run(
            nextName,
            afterFields.guardianName || afterFields.fatherName,
            afterFields.dob,
            nextMobile,
            afterFields.whatsapp,
            afterFields.address,
            afterFields.education,
            afterFields.emergencyContact,
            afterFields.courseId,
            afterFields.courseTitle,
            afterFields.batchCode,
            afterFields.admissionDate,
            Number(linkedAdm.id),
          );
        }

        // Note: Existing issued rows in `certificates` intentionally keep their original issued snapshot.
        // Future certificates generated via POST /api/certificates read from `enrollments` & `users`
        // so they automatically use the corrected student details.

        writeAuditLog({
          actorId: req.user!.id,
          actorName: req.user!.fullName,
          actorRole: req.user!.role,
          action: 'STUDENT_DATA_CORRECTED',
          targetType: 'student_record',
          targetId: String(userId),
          details: JSON.stringify({
            reason,
            studentIdCode: userRow.student_id_code || '',
            changedFields: diff,
          }),
        });

        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      createSmartNotification({
        notifType: 'student_account_activity',
        category: 'student',
        priority: 'Normal',
        targetRole: 'trainee',
        targetUserId: userId,
        title: 'শিক্ষার্থীর তথ্য হালনাগাদ করা হয়েছে',
        body: `অ্যাডমিন আপনার প্রোফাইল তথ্য সংশোধন করেছেন (${Object.keys(diff).join(', ')})। কারণ: ${reason}`,
        studentUserId: userId,
        studentName: nextName,
        studentIdCode: String(userRow.student_id_code || ''),
        relatedEntityType: 'student_record',
        relatedEntityId: String(userId),
        actionTab: 'overview',
        statusLabel: 'Updated',
      });

      res.json({
        ok: true,
        changedFields: diff,
        studentIdCode: String(userRow.student_id_code || ''),
      });
    },
  );

  // Super Admin only: replace or assign student portrait photograph (even when no prior photo exists)
  app.post(
    '/api/admin/students/:userId/replace-photo',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const userId = Number(req.params.userId);
      const { photoCroppedDataUrl, photoOriginalDataUrl, reason } = req.body || {};
      const cleanReason = String(reason || 'Official portrait photograph updated by Super Admin').trim();

      const userRow = db
        .prepare('SELECT id, full_name, mobile, role, student_id_code, primary_photo_id FROM users WHERE id = ?')
        .get(userId) as
        | {
            id: number;
            full_name: string;
            mobile: string;
            role: string;
            student_id_code: string | null;
            primary_photo_id: number | null;
          }
        | undefined;

      if (!userRow) {
        res.status(404).json({ error: 'Student account not found.' });
        return;
      }

      let stored: ReturnType<typeof saveStudentPhotoPair>;
      try {
        stored = saveStudentPhotoPair({
          croppedDataUrl: photoCroppedDataUrl,
          originalDataUrl: photoOriginalDataUrl || photoCroppedDataUrl,
        });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid photograph.' });
        return;
      }

      const linkedAdm = findLinkedAdmission(userId, userRow.mobile);
      const oldPhotoId = userRow.primary_photo_id;

      let newPhotoId = 0;
      db.exec('BEGIN');
      try {
        const photoIns = db
          .prepare(
            `INSERT INTO student_photos (
               photo_uuid, student_user_id, admission_id, original_filename, cropped_filename,
               mime_type, file_size, status, review_note, public_display_allowed, uploaded_by,
               created_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, 'approved', ?, 1, ?, datetime('now'), datetime('now'))`,
          )
          .run(
            stored.photoUuid,
            userId,
            linkedAdm ? Number(linkedAdm.id) : null,
            stored.originalFilename,
            stored.croppedFilename,
            stored.mimeType,
            stored.fileSize,
            cleanReason,
            req.user!.fullName,
          );
        newPhotoId = Number(photoIns.lastInsertRowid);

        // Update user primary photo
        db.prepare('UPDATE users SET primary_photo_id = ? WHERE id = ?').run(newPhotoId, userId);

        // Update linked admission photo if exists
        if (linkedAdm) {
          db.prepare('UPDATE admissions SET photo_id = ? WHERE id = ?').run(
            newPhotoId,
            Number(linkedAdm.id),
          );
        }

        // Sync active VALID ID cards automatically
        db.prepare(
          `UPDATE student_id_cards
           SET photo_id = ?, updated_at = datetime('now')
           WHERE student_user_id = ? AND status = 'VALID'`,
        ).run(newPhotoId, userId);

        // Existing issued certificates retain their historical photo_id; new certificates use users.primary_photo_id.

        writeAuditLog({
          actorId: req.user!.id,
          actorName: req.user!.fullName,
          actorRole: req.user!.role,
          action: 'STUDENT_PHOTO_REPLACED',
          targetType: 'student_photo',
          targetId: String(userId),
          details: JSON.stringify({
            reason: cleanReason,
            oldPhotoId: oldPhotoId || null,
            newPhotoId,
            photoUuid: stored.photoUuid,
          }),
        });

        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      createSmartNotification({
        notifType: 'student_account_activity',
        category: 'student',
        priority: 'Normal',
        targetRole: 'trainee',
        targetUserId: userId,
        title: 'শিক্ষার্থীর ছবি হালনাগাদ হয়েছে',
        body: `অ্যাডমিন আপনার প্রোফাইল ও আইডি কার্ডের ছবি আপডেট করেছেন। (${cleanReason})`,
        studentUserId: userId,
        studentName: userRow.full_name,
        studentIdCode: userRow.student_id_code || '',
        relatedEntityType: 'student_photo',
        relatedEntityId: String(newPhotoId),
        actionTab: 'overview',
        statusLabel: 'Approved',
      });

      res.json({
        ok: true,
        newPhotoId,
        oldPhotoId: oldPhotoId || null,
        photoUrl: `/api/photos/${newPhotoId}/image`,
      });
    },
  );
}
