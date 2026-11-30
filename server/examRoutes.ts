import type { Express } from 'express';
import { db, writeAuditLog } from './db.ts';
import { readExamMediaFile, sanitizeExamImageUrl, saveExamMediaImage } from './examMediaStorage.ts';
import { createSmartNotification } from './notificationService.ts';
import { AuthenticatedRequest, rateLimit, requireApproved, requireAuth, requireRole } from './security.ts';

type ExamQuestionType = 'mcq' | 'image_mcq' | 'written' | 'practical';

interface NormalizedExamQuestion {
  id: string;
  questionType: ExamQuestionType;
  question: string;
  imageUrl: string;
  options: string[];
  optionImages: string[];
  correctIndex: number;
  marks: number;
  explanation: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
}

interface RawExamRow {
  id: number;
  title: string;
  course_id: string;
  batch_code: string;
  exam_type: string;
  total_marks: number;
  pass_marks: number;
  duration_minutes: number;
  exam_date: string;
  questions_json: string;
  status: string;
  start_at?: string;
  end_at?: string;
  target_trainee_ids_json?: string;
  is_enabled?: number;
  allow_answer_review?: number;
  show_correct_answers?: number;
  auto_publish_mcq?: number;
}

function parseBoundaryMs(raw: string | undefined, isEnd: boolean): number | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const ms = Date.parse(`${s}T${isEnd ? '23:59:59.999' : '00:00:00.000'}`);
    return Number.isFinite(ms) ? ms : null;
  }
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? ms : null;
}

function parseJsonArray<T>(raw: unknown, fallback: T[] = []): T[] {
  try {
    const parsed = JSON.parse(String(raw || '[]'));
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function parseJsonRecord(raw: unknown): Record<string, { selectedIndex?: number; writtenAnswer?: string }> {
  try {
    const parsed = JSON.parse(String(raw || '{}'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function computeScheduleState(exam: RawExamRow, nowMs = Date.now()): 'upcoming' | 'open' | 'closed' {
  const startMs = parseBoundaryMs(exam.start_at, false);
  const endMs = parseBoundaryMs(exam.end_at, true);
  if (startMs !== null && nowMs < startMs) return 'upcoming';
  if (endMs !== null && nowMs > endMs) return 'closed';
  return 'open';
}

function normalizeExamQuestions(rawQuestions: unknown): NormalizedExamQuestion[] {
  if (!Array.isArray(rawQuestions)) return [];
  const allowedTypes = new Set<ExamQuestionType>(['mcq', 'image_mcq', 'written', 'practical']);
  const out: NormalizedExamQuestion[] = [];

  for (let i = 0; i < rawQuestions.length; i += 1) {
    const q = (rawQuestions[i] || {}) as Record<string, unknown>;
    const qText = String(q.question || '').trim();
    const rawType = String(q.questionType || 'mcq').trim() as ExamQuestionType;
    const qType: ExamQuestionType = allowedTypes.has(rawType) ? rawType : 'mcq';
    const imageUrl = sanitizeExamImageUrl(q.imageUrl);
    const marksRaw = Number(q.marks);
    const marks = Number.isFinite(marksRaw) && marksRaw > 0 ? Math.round(marksRaw * 100) / 100 : 1;
    const explanation = String(q.explanation || '').trim();
    const difficulty = ['Easy', 'Medium', 'Hard'].includes(String(q.difficulty))
      ? (String(q.difficulty) as 'Easy' | 'Medium' | 'Hard')
      : 'Medium';

    if (qText.length < 3) {
      throw new Error(`Question ${i + 1} must contain at least 3 characters.`);
    }

    if (qType === 'written' || qType === 'practical') {
      out.push({
        id: String(q.id || `q-${Date.now()}-${i + 1}`),
        questionType: qType,
        question: qText,
        imageUrl,
        options: [],
        optionImages: [],
        correctIndex: -1,
        marks,
        explanation,
        difficulty,
      });
      continue;
    }

    const rawOpts = Array.isArray(q.options) ? q.options : [];
    const rawOptImages = Array.isArray(q.optionImages) ? q.optionImages : [];
    const cleanOpts: string[] = [];
    const cleanOptImages: string[] = [];

    for (let j = 0; j < rawOpts.length; j += 1) {
      const text = String(rawOpts[j] || '').trim();
      const optImg = sanitizeExamImageUrl(rawOptImages[j]);
      if (text || optImg) {
        cleanOpts.push(text || `Option ${j + 1}`);
        cleanOptImages.push(optImg);
      }
    }

    const corrIdx = Number(q.correctIndex);
    if (cleanOpts.length < 2 || !Number.isInteger(corrIdx) || corrIdx < 0 || corrIdx >= cleanOpts.length) {
      throw new Error(
        `Question ${i + 1} (${qType}) must have at least 2 options and a valid correctIndex.`,
      );
    }

    out.push({
      id: String(q.id || `q-${Date.now()}-${i + 1}`),
      questionType: qType,
      question: qText,
      imageUrl,
      options: cleanOpts,
      optionImages: cleanOptImages,
      correctIndex: corrIdx,
      marks,
      explanation,
      difficulty,
    });
  }

  return out;
}

function getTargetTraineeIds(exam: RawExamRow): number[] {
  return parseJsonArray<unknown>(exam.target_trainee_ids_json)
    .map((v) => Number(v))
    .filter((v) => Number.isInteger(v) && v > 0);
}

function checkTraineeExamAccess(
  exam: RawExamRow,
  userId: number,
  nowMs = Date.now(),
): { ok: true } | { ok: false; status: number; error: string } {
  if (exam.status !== 'published') {
    return { ok: false, status: 403, error: 'This exam is not published yet.' };
  }
  if (Number(exam.is_enabled ?? 1) !== 1) {
    return { ok: false, status: 403, error: 'This exam is currently disabled by the administrator.' };
  }
  const targetIds = getTargetTraineeIds(exam);
  if (targetIds.length > 0 && !targetIds.includes(userId)) {
    return { ok: false, status: 403, error: 'You are not assigned to this examination.' };
  }
  const startMs = parseBoundaryMs(exam.start_at, false);
  if (startMs !== null && nowMs < startMs) {
    return { ok: false, status: 403, error: 'This examination has not started yet.' };
  }
  const endMs = parseBoundaryMs(exam.end_at, true);
  if (endMs !== null && nowMs > endMs) {
    return { ok: false, status: 403, error: 'The schedule window for this examination has closed.' };
  }
  return { ok: true };
}

function computeGrade(marks: number, totalMarks: number): string {
  const pct = totalMarks > 0 ? (marks / totalMarks) * 100 : 0;
  return pct >= 80 ? 'A+' : pct >= 70 ? 'A' : pct >= 60 ? 'B' : pct >= 50 ? 'C' : 'F';
}

function finalizeAttemptAndSaveResult(params: {
  exam: RawExamRow;
  stuId: number;
  stuName: string;
  submittedAnswersPayload: unknown;
  markedReviewIds?: string[];
  attemptRow?: Record<string, unknown> | null;
  submissionMode: 'manual' | 'auto_timeout';
  actorRole: string;
}) {
  const { exam, stuId, stuName, submittedAnswersPayload, markedReviewIds, attemptRow, submissionMode, actorRole } =
    params;

  const rawQuestions = parseJsonArray<Record<string, unknown>>(exam.questions_json);
  const questions: NormalizedExamQuestion[] = rawQuestions.map((q, idx) => ({
    id: String(q.id || `q-${idx + 1}`),
    questionType: (['mcq', 'image_mcq', 'written', 'practical'].includes(String(q.questionType))
      ? String(q.questionType)
      : 'mcq') as ExamQuestionType,
    question: String(q.question || ''),
    imageUrl: String(q.imageUrl || ''),
    options: Array.isArray(q.options) ? q.options.map((o) => String(o)) : [],
    optionImages: Array.isArray(q.optionImages) ? q.optionImages.map((o) => String(o || '')) : [],
    correctIndex: Number.isInteger(Number(q.correctIndex)) ? Number(q.correctIndex) : -1,
    marks: Number.isFinite(Number(q.marks)) && Number(q.marks) > 0 ? Number(q.marks) : 1,
    explanation: String(q.explanation || ''),
    difficulty: (['Easy', 'Medium', 'Hard'].includes(String(q.difficulty))
      ? String(q.difficulty)
      : 'Medium') as 'Easy' | 'Medium' | 'Hard',
  }));

  const rawDraft = attemptRow ? parseJsonRecord(attemptRow.draft_answers_json) : {};
  const isLegacyArray = Array.isArray(submittedAnswersPayload);
  const incomingMap =
    !isLegacyArray && submittedAnswersPayload && typeof submittedAnswersPayload === 'object'
      ? (submittedAnswersPayload as Record<string, { selectedIndex?: number; writtenAnswer?: string }>)
      : {};

  const totalDefinedWeight = questions.reduce((acc, q) => acc + (q.marks > 0 ? q.marks : 1), 0);
  const scaleFactor =
    questions.length > 0 && totalDefinedWeight > 0 ? Number(exam.total_marks) / totalDefinedWeight : 1;

  const markedSet = new Set<string>(
    Array.isArray(markedReviewIds)
      ? markedReviewIds.map((x) => String(x))
      : attemptRow
        ? parseJsonArray<string>(attemptRow.marked_review_json)
        : [],
  );

  let marks = 0;
  let hasManualQuestions = false;
  const breakdown = questions.map((q, idx) => {
    const maxMarks = Math.round((q.marks > 0 ? q.marks : 1) * scaleFactor * 100) / 100;
    const isObjective = q.questionType === 'mcq' || q.questionType === 'image_mcq';

    let selectedIndex: number | null = null;
    let writtenAnswer = '';

    if (isLegacyArray) {
      const val = Number((submittedAnswersPayload as unknown[])[idx]);
      selectedIndex = Number.isInteger(val) && val >= 0 ? val : null;
    } else {
      const entry = incomingMap[q.id] || incomingMap[String(idx)] || rawDraft[q.id] || rawDraft[String(idx)];
      if (entry && typeof entry === 'object') {
        if (entry.selectedIndex !== undefined && entry.selectedIndex !== null && Number.isInteger(Number(entry.selectedIndex))) {
          const idxNum = Number(entry.selectedIndex);
          selectedIndex = idxNum >= 0 ? idxNum : null;
        }
        if (typeof entry.writtenAnswer === 'string') {
          writtenAnswer = entry.writtenAnswer.slice(0, 8000);
        }
      }
    }

    if (isObjective) {
      const unanswered = selectedIndex === null || selectedIndex < 0 || selectedIndex >= q.options.length;
      const isCorrect = !unanswered && selectedIndex === q.correctIndex;
      const marksAwarded = isCorrect ? maxMarks : 0;
      marks += marksAwarded;
      return {
        questionId: q.id,
        questionIndex: idx,
        questionType: q.questionType,
        question: q.question,
        imageUrl: q.imageUrl,
        options: q.options,
        optionImages: q.optionImages,
        selectedIndex,
        writtenAnswer: '',
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        maxMarks,
        marksAwarded,
        isCorrect,
        unanswered,
        markedForReview: markedSet.has(q.id),
        feedback: '',
      };
    }

    hasManualQuestions = true;
    const unanswered = writtenAnswer.trim().length === 0;
    return {
      questionId: q.id,
      questionIndex: idx,
      questionType: q.questionType,
      question: q.question,
      imageUrl: q.imageUrl,
      options: [],
      optionImages: [],
      selectedIndex: null,
      writtenAnswer,
      correctIndex: null,
      explanation: q.explanation,
      maxMarks,
      marksAwarded: 0,
      isCorrect: null,
      unanswered,
      markedForReview: markedSet.has(q.id),
      feedback: '',
    };
  });

  marks = Math.min(Number(exam.total_marks), Math.round(marks * 100) / 100);
  const grade = computeGrade(marks, Number(exam.total_marks));
  const passed = marks >= Number(exam.pass_marks) ? 1 : 0;
  const gradingStatus = hasManualQuestions ? 'pending_manual_review' : 'graded';
  const approvedByAdmin =
    actorRole === 'super_admin' || (Number(exam.auto_publish_mcq ?? 0) === 1 && !hasManualQuestions) ? 1 : 0;
  const nowIso = new Date().toISOString();
  const startedAt = attemptRow ? String(attemptRow.started_at || nowIso) : nowIso;
  const endedAt = attemptRow ? String(attemptRow.expires_at || nowIso) : nowIso;

  const attemptStatus = submissionMode === 'auto_timeout' ? 'auto_submitted' : 'submitted';
  let attemptId: number | null = attemptRow ? Number(attemptRow.id) : null;

  if (attemptId) {
    db.prepare(
      `UPDATE exam_attempts
       SET status = ?, submitted_at = ?, last_saved_at = ?
       WHERE id = ?`,
    ).run(attemptStatus, nowIso, nowIso, attemptId);
  } else {
    const insAtt = db
      .prepare(
        `INSERT INTO exam_attempts (exam_id, student_user_id, student_name, started_at, expires_at, submitted_at, last_saved_at, status, draft_answers_json, marked_review_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(exam_id, student_user_id) DO UPDATE SET
           status = excluded.status,
           submitted_at = excluded.submitted_at,
           last_saved_at = excluded.last_saved_at`,
      )
      .run(
        exam.id,
        stuId,
        stuName,
        startedAt,
        endedAt,
        nowIso,
        nowIso,
        attemptStatus,
        JSON.stringify(incomingMap),
        JSON.stringify(Array.from(markedSet)),
      );
    attemptId = Number(insAtt.lastInsertRowid) || null;
  }

  const resInsert = db
    .prepare(
      `INSERT INTO exam_results (
         exam_id, student_user_id, student_name, marks_obtained, grade, passed, approved_by_admin,
         submitted_at, answers_json, attempt_id, started_at, ended_at, submission_mode, grading_status, review_released
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), ?, ?, ?, ?, ?, ?, 1)
       ON CONFLICT(exam_id, student_user_id) DO UPDATE SET
         student_name = excluded.student_name,
         marks_obtained = excluded.marks_obtained,
         grade = excluded.grade,
         passed = excluded.passed,
         approved_by_admin = excluded.approved_by_admin,
         submitted_at = datetime('now'),
         answers_json = excluded.answers_json,
         attempt_id = excluded.attempt_id,
         started_at = excluded.started_at,
         ended_at = excluded.ended_at,
         submission_mode = excluded.submission_mode,
         grading_status = excluded.grading_status`,
    )
    .run(
      exam.id,
      stuId,
      stuName,
      marks,
      grade,
      passed,
      approvedByAdmin,
      JSON.stringify(breakdown),
      attemptId,
      startedAt,
      endedAt,
      submissionMode,
      gradingStatus,
    );

  const resultRow = db
    .prepare('SELECT id FROM exam_results WHERE exam_id = ? AND student_user_id = ?')
    .get(exam.id, stuId) as { id: number } | undefined;

  return {
    resultId: resultRow?.id || Number(resInsert.lastInsertRowid),
    marksObtained: marks,
    totalMarks: Number(exam.total_marks),
    passMarks: Number(exam.pass_marks),
    grade,
    passed: Boolean(passed),
    approvedByAdmin: Boolean(approvedByAdmin),
    gradingStatus,
    submissionMode,
    startedAt,
    endedAt,
    submittedAt: nowIso,
    breakdown,
  };
}

function buildReviewResponse(exam: RawExamRow, result: Record<string, unknown>, viewerRole: string) {
  const isTrainee = viewerRole === 'trainee';
  const allowReview = Number(exam.allow_answer_review ?? 1) === 1;
  const showCorrect = Number(exam.show_correct_answers ?? 1) === 1;
  const reviewReleased = Number(result.review_released ?? 1) === 1;
  const rawBreakdown = parseJsonArray<Record<string, unknown>>(result.answers_json);

  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;
  let pendingManualCount = 0;

  for (const b of rawBreakdown) {
    if (b.unanswered) unansweredCount += 1;
    if (b.isCorrect === true) correctCount += 1;
    else if (b.isCorrect === false && !b.unanswered) incorrectCount += 1;
    else if (b.isCorrect === null && (b.questionType === 'written' || b.questionType === 'practical')) {
      pendingManualCount += 1;
    }
  }

  const sanitizedBreakdown =
    isTrainee && !allowReview
      ? []
      : rawBreakdown.map((b) => {
          if (isTrainee && !showCorrect) {
            const { correctIndex: _c, explanation: _e, ...rest } = b;
            return rest;
          }
          return b;
        });

  return {
    resultId: Number(result.id),
    examId: Number(result.exam_id),
    examTitle: String(exam.title),
    examType: String(exam.exam_type),
    courseId: String(exam.course_id),
    batchCode: String(exam.batch_code),
    studentUserId: Number(result.student_user_id),
    studentName: String(result.student_name),
    marksObtained: Number(result.marks_obtained || 0),
    totalMarks: Number(exam.total_marks || 100),
    passMarks: Number(exam.pass_marks || 0),
    grade: String(result.grade || 'F'),
    passed: Boolean(result.passed),
    approvedByAdmin: Boolean(result.approved_by_admin),
    reviewReleased,
    gradingStatus: String(result.grading_status || 'graded'),
    submissionMode: String(result.submission_mode || 'manual'),
    startedAt: String(result.started_at || ''),
    endedAt: String(result.ended_at || ''),
    submittedAt: String(result.submitted_at || ''),
    teacherFeedback: String(result.teacher_feedback || ''),
    reviewAllowed: !isTrainee || allowReview,
    showCorrectAnswers: !isTrainee || showCorrect,
    summary: {
      totalQuestions: rawBreakdown.length,
      correctCount,
      incorrectCount,
      unansweredCount,
      pendingManualCount,
    },
    breakdown: sanitizedBreakdown,
  };
}

export function registerExamRoutes(app: Express): void {
  // Upload question / answer option image (Admin & Teacher)
  app.post(
    '/api/exam-media/upload',
    rateLimit(30, 60_000),
    requireAuth,
    requireRole('super_admin', 'teacher'),
    (req: AuthenticatedRequest, res) => {
      try {
        const saved = saveExamMediaImage(req.body?.dataUrl);
        db.prepare(
          `INSERT INTO exam_media (media_uuid, file_name, mime_type, size_bytes, uploaded_by)
           VALUES (?, ?, ?, ?, ?)`,
        ).run(saved.mediaUuid, saved.fileName, saved.mimeType, saved.sizeBytes, req.user!.id);

        writeAuditLog({
          actorId: req.user!.id,
          actorName: req.user!.fullName,
          actorRole: req.user!.role,
          action: 'EXAM_MEDIA_UPLOADED',
          targetType: 'exam_media',
          targetId: saved.mediaUuid,
          details: `${saved.mimeType} (${saved.sizeBytes} bytes)`,
        });

        res.status(201).json({
          ok: true,
          mediaUuid: saved.mediaUuid,
          url: `/api/exam-media/${saved.mediaUuid}`,
        });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid exam image.' });
      }
    },
  );

  // Serve authorized exam media safely
  app.get('/api/exam-media/:uuid', requireAuth, requireApproved, (req, res) => {
    const uuid = String(req.params.uuid || '').trim();
    if (!/^[a-zA-Z0-9-]+$/.test(uuid)) {
      res.status(400).json({ error: 'Invalid media identifier.' });
      return;
    }
    const row = db
      .prepare('SELECT file_name, mime_type FROM exam_media WHERE media_uuid = ?')
      .get(uuid) as { file_name: string; mime_type: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Exam image not found.' });
      return;
    }
    const bytes = readExamMediaFile(row.file_name);
    if (!bytes) {
      res.status(404).json({ error: 'Exam image file missing.' });
      return;
    }
    res.setHeader('Content-Type', row.mime_type);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.send(bytes);
  });

  // List exams, authorized attempts & results
  app.get('/api/exams', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
    const isTrainee = req.user!.role === 'trainee';
    const nowMs = Date.now();
    const allExams = (
      isTrainee
        ? db.prepare("SELECT * FROM exams WHERE status = 'published' ORDER BY id DESC").all()
        : db.prepare('SELECT * FROM exams ORDER BY id DESC').all()
    ) as unknown as RawExamRow[];

    const visibleExams = isTrainee
      ? allExams.filter((ex) => {
          if (Number(ex.is_enabled ?? 1) !== 1) return false;
          const targets = getTargetTraineeIds(ex);
          return targets.length === 0 || targets.includes(req.user!.id);
        })
      : allExams;

    const results = (
      isTrainee
        ? db
            .prepare(
              `SELECT er.*, e.title AS exam_title, e.course_id, e.batch_code, e.exam_type, e.total_marks, e.pass_marks,
                      e.allow_answer_review, e.show_correct_answers
               FROM exam_results er
               JOIN exams e ON e.id = er.exam_id
               WHERE er.student_user_id = ?
               ORDER BY er.id DESC`,
            )
            .all(req.user!.id)
        : db
            .prepare(
              `SELECT er.*, e.title AS exam_title, e.course_id, e.batch_code, e.exam_type, e.total_marks, e.pass_marks,
                      e.allow_answer_review, e.show_correct_answers
               FROM exam_results er
               JOIN exams e ON e.id = er.exam_id
               ORDER BY er.id DESC`,
            )
            .all()
    ) as Record<string, unknown>[];

    const traineeAttempts = isTrainee
      ? (db
          .prepare('SELECT * FROM exam_attempts WHERE student_user_id = ? ORDER BY id DESC')
          .all(req.user!.id) as Record<string, unknown>[])
      : [];

    const activeAttempts = traineeAttempts.map((att) => {
      const expiresMs = Date.parse(String(att.expires_at || ''));
      return {
        id: Number(att.id),
        examId: Number(att.exam_id),
        status: String(att.status),
        startedAt: String(att.started_at),
        expiresAt: String(att.expires_at),
        lastSavedAt: String(att.last_saved_at || ''),
        remainingSeconds: Number.isFinite(expiresMs) ? Math.max(0, Math.ceil((expiresMs - nowMs) / 1000)) : 0,
        serverNow: new Date(nowMs).toISOString(),
        draftAnswers: parseJsonRecord(att.draft_answers_json),
        markedReview: parseJsonArray<string>(att.marked_review_json),
        currentQuestionIndex: Number(att.current_question_index || 0),
      };
    });

    res.json({
      exams: visibleExams.map((ex) => {
        const parsedQuestions = parseJsonArray<Record<string, unknown>>(ex.questions_json);
        // Security: NEVER expose correctIndex or explanation to trainees on GET /api/exams
        const safeQuestions = isTrainee
          ? parsedQuestions.map((q, idx) => ({
              id: String(q.id || `q-${idx + 1}`),
              questionType: String(q.questionType || 'mcq'),
              question: String(q.question || ''),
              imageUrl: String(q.imageUrl || ''),
              options: Array.isArray(q.options) ? q.options : [],
              optionImages: Array.isArray(q.optionImages) ? q.optionImages : [],
              marks: Number.isFinite(Number(q.marks)) && Number(q.marks) > 0 ? Number(q.marks) : 1,
            }))
          : parsedQuestions.map((q, idx) => ({
              id: String(q.id || `q-${idx + 1}`),
              questionType: String(q.questionType || 'mcq'),
              question: String(q.question || ''),
              imageUrl: String(q.imageUrl || ''),
              options: Array.isArray(q.options) ? q.options : [],
              optionImages: Array.isArray(q.optionImages) ? q.optionImages : [],
              correctIndex: Number(q.correctIndex ?? -1),
              marks: Number.isFinite(Number(q.marks)) && Number(q.marks) > 0 ? Number(q.marks) : 1,
              explanation: String(q.explanation || ''),
              difficulty: String(q.difficulty || 'Medium'),
            }));

        return {
          ...ex,
          start_at: String(ex.start_at || ''),
          end_at: String(ex.end_at || ''),
          is_enabled: Number(ex.is_enabled ?? 1),
          allow_answer_review: Number(ex.allow_answer_review ?? 1),
          show_correct_answers: Number(ex.show_correct_answers ?? 1),
          auto_publish_mcq: Number(ex.auto_publish_mcq ?? 0),
          target_trainee_ids: getTargetTraineeIds(ex),
          scheduleState: computeScheduleState(ex, nowMs),
          questions: safeQuestions,
        };
      }),
      results: results.map((r) => {
        if (!isTrainee) return r;
        const released = Number(r.review_released ?? 1) === 1;
        if (!released) {
          return {
            ...r,
            marks_obtained: null,
            grade: 'Withheld',
            passed: 0,
            answers_json: '[]',
            teacher_feedback: '',
          };
        }
        return r;
      }),
      activeAttempts,
    });
  });

  // Create Exam (Admin & Teacher)
  app.post('/api/exams', requireAuth, requireRole('super_admin', 'teacher'), (req: AuthenticatedRequest, res) => {
    const {
      title,
      courseId,
      batchCode,
      examType,
      totalMarks,
      passMarks,
      durationMinutes,
      examDate,
      startAt,
      endAt,
      targetTraineeIds,
      isEnabled,
      allowAnswerReview,
      showCorrectAnswers,
      autoPublishMcq,
      questions,
      status,
    } = req.body || {};

    const cleanTitle = String(title || '').trim();
    const cleanCourseId = String(courseId || 'basic-computer').trim();
    const cleanBatch = String(batchCode || 'BC-2605').trim();
    const allowedTypes = new Set(['Written', 'Practical', 'Viva', 'Online MCQ']);
    const safeType = allowedTypes.has(String(examType)) ? String(examType) : 'Online MCQ';
    const safeTotal = Number(totalMarks);
    const safePass = Number(passMarks);
    const safeDuration = Math.max(1, Math.min(240, Number(durationMinutes) || 30));
    const safeDate = String(examDate || new Date().toISOString().slice(0, 10)).trim();
    const safeStartAt = String(startAt || '').trim();
    const safeEndAt = String(endAt || '').trim();
    const safeStatus = status === 'draft' ? 'draft' : 'published';
    const safeEnabled = isEnabled === false || isEnabled === 0 ? 0 : 1;
    const safeAllowReview = allowAnswerReview === false || allowAnswerReview === 0 ? 0 : 1;
    const safeShowCorrect = showCorrectAnswers === false || showCorrectAnswers === 0 ? 0 : 1;
    const safeAutoPublish = autoPublishMcq === true || autoPublishMcq === 1 ? 1 : 0;

    if (cleanTitle.length < 3) {
      res.status(400).json({ error: 'Exam title must be at least 3 characters.' });
      return;
    }
    if (!Number.isFinite(safeTotal) || safeTotal <= 0 || !Number.isFinite(safePass) || safePass < 0 || safePass > safeTotal) {
      res.status(400).json({ error: 'Valid totalMarks (>0) and passMarks (0..totalMarks) are required.' });
      return;
    }

    const startMs = parseBoundaryMs(safeStartAt, false);
    const endMs = parseBoundaryMs(safeEndAt, true);
    if (safeStartAt && startMs === null) {
      res.status(400).json({ error: 'Invalid start date/time format.' });
      return;
    }
    if (safeEndAt && endMs === null) {
      res.status(400).json({ error: 'Invalid end date/time format.' });
      return;
    }
    if (startMs !== null && endMs !== null && endMs < startMs) {
      res.status(400).json({ error: 'Exam end date/time must not be before start date/time.' });
      return;
    }

    let normalizedQuestions: NormalizedExamQuestion[] = [];
    try {
      normalizedQuestions = normalizeExamQuestions(questions);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid exam question payload.' });
      return;
    }

    if (safeType === 'Online MCQ' && normalizedQuestions.length === 0) {
      res.status(400).json({ error: 'Online MCQ exam requires at least one question.' });
      return;
    }

    const safeTargets = Array.isArray(targetTraineeIds)
      ? targetTraineeIds.map((v) => Number(v)).filter((v) => Number.isInteger(v) && v > 0)
      : [];

    const inserted = db
      .prepare(
        `INSERT INTO exams (
           title, course_id, batch_code, exam_type, total_marks, pass_marks, duration_minutes, exam_date,
           questions_json, status, start_at, end_at, target_trainee_ids_json, is_enabled,
           allow_answer_review, show_correct_answers, auto_publish_mcq
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        cleanTitle,
        cleanCourseId,
        cleanBatch,
        safeType,
        safeTotal,
        safePass,
        safeDuration,
        safeDate,
        JSON.stringify(normalizedQuestions),
        safeStatus,
        safeStartAt,
        safeEndAt,
        JSON.stringify(safeTargets),
        safeEnabled,
        safeAllowReview,
        safeShowCorrect,
        safeAutoPublish,
      );

    const examId = Number(inserted.lastInsertRowid);
    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'EXAM_CREATED',
      targetType: 'exam',
      targetId: String(examId),
      details: `${cleanTitle} (${safeType}, ${safeStatus}, ${normalizedQuestions.length}Q)`,
    });

    if (safeStatus === 'published') {
      createSmartNotification({
        notifType: 'exam_created',
        category: 'exam',
        priority: 'Normal',
        targetRole: 'admin_and_teacher',
        title: `নতুন পরীক্ষা প্রকাশিত: ${cleanTitle}`,
        body: `${req.user!.fullName} "${cleanTitle}" (${cleanBatch}, ${safeDuration} মিনিট, পূর্ণমান ${safeTotal}) পরীক্ষাটি প্রকাশ করেছেন।`,
        courseId: cleanCourseId,
        batchCode: cleanBatch,
        teacherUserId: req.user!.id,
        teacherName: req.user!.fullName,
        relatedEntityType: 'exam',
        relatedEntityId: String(examId),
        actionTab: 'exams_certs',
        statusLabel: 'Published',
        dedupeKey: `exam_pub_staff:${examId}`,
      });

      const targetUsers: Array<{ id: number; full_name: string; student_id_code: string | null }> =
        safeTargets.length > 0
          ? (db
              .prepare(
                `SELECT id, full_name, student_id_code FROM users WHERE id IN (${safeTargets.map(() => '?').join(',')})`,
              )
              .all(...safeTargets) as Array<{ id: number; full_name: string; student_id_code: string | null }>)
          : (db
              .prepare(
                `SELECT DISTINCT u.id, u.full_name, u.student_id_code
                 FROM enrollments e JOIN users u ON u.id = e.student_user_id
                 WHERE UPPER(e.batch_code) = UPPER(?) AND e.status = 'active'`,
              )
              .all(cleanBatch) as Array<{ id: number; full_name: string; student_id_code: string | null }>);

      for (const stu of targetUsers) {
        createSmartNotification({
          notifType: 'exam_created',
          category: 'exam',
          priority: 'Important',
          targetRole: 'trainee',
          targetUserId: stu.id,
          title: `নতুন পরীক্ষা: ${cleanTitle}`,
          body: `${cleanBatch} ব্যাচের জন্য "${cleanTitle}" (${safeType}, ${safeDuration} মিনিট) পরীক্ষাটি প্রকাশিত হয়েছে (তারিখ: ${safeDate})।`,
          courseId: cleanCourseId,
          batchCode: cleanBatch,
          teacherUserId: req.user!.id,
          teacherName: req.user!.fullName,
          studentUserId: stu.id,
          studentName: stu.full_name,
          studentIdCode: stu.student_id_code || '',
          relatedEntityType: 'exam',
          relatedEntityId: String(examId),
          actionTab: 'exams_certs',
          statusLabel: 'Exam Ready',
          dedupeKey: `exam_pub_stu:${examId}:${stu.id}`,
        });
      }
    }

    res.status(201).json({ ok: true, id: examId, status: safeStatus });
  });

  // Update Exam configuration & questions (Admin & Teacher)
  app.put('/api/exams/:id', requireAuth, requireRole('super_admin', 'teacher'), (req: AuthenticatedRequest, res) => {
    const examId = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM exams WHERE id = ?').get(examId) as RawExamRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Exam not found.' });
      return;
    }

    const body = req.body || {};
    const cleanTitle = body.title !== undefined ? String(body.title).trim() : existing.title;
    if (cleanTitle.length < 3) {
      res.status(400).json({ error: 'Exam title must be at least 3 characters.' });
      return;
    }

    const safeTotal = body.totalMarks !== undefined ? Number(body.totalMarks) : Number(existing.total_marks);
    const safePass = body.passMarks !== undefined ? Number(body.passMarks) : Number(existing.pass_marks);
    const safeDuration =
      body.durationMinutes !== undefined
        ? Math.max(1, Math.min(240, Number(body.durationMinutes) || 30))
        : Number(existing.duration_minutes);
    if (!Number.isFinite(safeTotal) || safeTotal <= 0 || !Number.isFinite(safePass) || safePass < 0 || safePass > safeTotal) {
      res.status(400).json({ error: 'Valid totalMarks and passMarks are required.' });
      return;
    }

    const safeStartAt = body.startAt !== undefined ? String(body.startAt || '').trim() : String(existing.start_at || '');
    const safeEndAt = body.endAt !== undefined ? String(body.endAt || '').trim() : String(existing.end_at || '');
    const startMs = parseBoundaryMs(safeStartAt, false);
    const endMs = parseBoundaryMs(safeEndAt, true);
    if ((safeStartAt && startMs === null) || (safeEndAt && endMs === null)) {
      res.status(400).json({ error: 'Invalid start or end date/time.' });
      return;
    }
    if (startMs !== null && endMs !== null && endMs < startMs) {
      res.status(400).json({ error: 'End date/time must not precede start date/time.' });
      return;
    }

    let nextQuestionsJson = existing.questions_json;
    if (Array.isArray(body.questions)) {
      const attemptCount = (
        db.prepare('SELECT COUNT(*) as c FROM exam_attempts WHERE exam_id = ?').get(examId) as { c: number }
      ).c;
      const resultCount = (
        db.prepare('SELECT COUNT(*) as c FROM exam_results WHERE exam_id = ?').get(examId) as { c: number }
      ).c;
      if ((attemptCount > 0 || resultCount > 0) && JSON.stringify(body.questions) !== existing.questions_json) {
        // Still allow metadata updates without breaking existing recorded answers
        const existingParsed = parseJsonArray(existing.questions_json);
        if (existingParsed.length !== body.questions.length) {
          res.status(409).json({ error: 'Cannot add/remove exam questions after trainees have attempted this exam.' });
          return;
        }
      }
      try {
        const normalized = normalizeExamQuestions(body.questions);
        nextQuestionsJson = JSON.stringify(normalized);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid exam questions.' });
        return;
      }
    }

    const safeTargets = Array.isArray(body.targetTraineeIds)
      ? body.targetTraineeIds.map((v: unknown) => Number(v)).filter((v: number) => Number.isInteger(v) && v > 0)
      : getTargetTraineeIds(existing);

    const safeEnabled =
      body.isEnabled !== undefined ? (body.isEnabled ? 1 : 0) : Number(existing.is_enabled ?? 1);
    const safeAllowReview =
      body.allowAnswerReview !== undefined
        ? body.allowAnswerReview
          ? 1
          : 0
        : Number(existing.allow_answer_review ?? 1);
    const safeShowCorrect =
      body.showCorrectAnswers !== undefined
        ? body.showCorrectAnswers
          ? 1
          : 0
        : Number(existing.show_correct_answers ?? 1);
    const safeAutoPublish =
      body.autoPublishMcq !== undefined
        ? body.autoPublishMcq
          ? 1
          : 0
        : Number(existing.auto_publish_mcq ?? 0);
    const safeStatus = body.status === 'draft' ? 'draft' : body.status === 'published' ? 'published' : existing.status;

    db.prepare(
      `UPDATE exams SET
         title = ?,
         course_id = ?,
         batch_code = ?,
         total_marks = ?,
         pass_marks = ?,
         duration_minutes = ?,
         exam_date = ?,
         start_at = ?,
         end_at = ?,
         target_trainee_ids_json = ?,
         is_enabled = ?,
         allow_answer_review = ?,
         show_correct_answers = ?,
         auto_publish_mcq = ?,
         questions_json = ?,
         status = ?
       WHERE id = ?`,
    ).run(
      cleanTitle,
      body.courseId !== undefined ? String(body.courseId).trim() : existing.course_id,
      body.batchCode !== undefined ? String(body.batchCode).trim() : existing.batch_code,
      safeTotal,
      safePass,
      safeDuration,
      body.examDate !== undefined ? String(body.examDate).trim() : existing.exam_date,
      safeStartAt,
      safeEndAt,
      JSON.stringify(safeTargets),
      safeEnabled,
      safeAllowReview,
      safeShowCorrect,
      safeAutoPublish,
      nextQuestionsJson,
      safeStatus,
      examId,
    );

    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'EXAM_UPDATED',
      targetType: 'exam',
      targetId: String(examId),
      details: `${cleanTitle} (${safeStatus}, enabled=${safeEnabled})`,
    });

    res.json({ ok: true });
  });

  app.put('/api/exams/:id/status', requireAuth, requireRole('super_admin', 'teacher'), (req: AuthenticatedRequest, res) => {
    const examId = Number(req.params.id);
    const existing = db
      .prepare('SELECT id, title, course_id, batch_code, exam_type, duration_minutes, total_marks, exam_date, target_trainee_ids_json, status, is_enabled FROM exams WHERE id = ?')
      .get(examId) as
      | {
          id: number;
          title: string;
          course_id: string;
          batch_code: string;
          exam_type: string;
          duration_minutes: number;
          total_marks: number;
          exam_date: string;
          target_trainee_ids_json: string;
          status: string;
          is_enabled?: number;
        }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Exam not found.' });
      return;
    }
    const nextStatus =
      req.body?.status === 'draft' ? 'draft' : req.body?.status === 'published' ? 'published' : existing.status;
    const nextEnabled =
      req.body?.isEnabled !== undefined ? (req.body.isEnabled ? 1 : 0) : Number(existing.is_enabled ?? 1);

    db.prepare('UPDATE exams SET status = ?, is_enabled = ? WHERE id = ?').run(nextStatus, nextEnabled, examId);
    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'EXAM_STATUS_UPDATED',
      targetType: 'exam',
      targetId: String(examId),
      details: `${existing.title} -> ${nextStatus} (enabled=${nextEnabled})`,
    });

    if (existing.status !== 'published' && nextStatus === 'published' && nextEnabled === 1) {
      createSmartNotification({
        notifType: 'exam_created',
        category: 'exam',
        priority: 'Normal',
        targetRole: 'admin_and_teacher',
        title: `পরীক্ষা প্রকাশিত: ${existing.title}`,
        body: `${req.user!.fullName} "${existing.title}" (${existing.batch_code}) পরীক্ষাটি শিক্ষার্থীদের জন্য প্রকাশ করেছেন।`,
        courseId: existing.course_id,
        batchCode: existing.batch_code,
        teacherUserId: req.user!.id,
        teacherName: req.user!.fullName,
        relatedEntityType: 'exam',
        relatedEntityId: String(examId),
        actionTab: 'exams_certs',
        statusLabel: 'Published',
        dedupeKey: `exam_pub_staff:${examId}`,
      });
      const targetIds = parseJsonArray<number>(existing.target_trainee_ids_json);
      const targetUsers =
        targetIds.length > 0
          ? (db
              .prepare(`SELECT id, full_name, student_id_code FROM users WHERE id IN (${targetIds.map(() => '?').join(',')})`)
              .all(...targetIds) as Array<{ id: number; full_name: string; student_id_code: string | null }>)
          : (db
              .prepare(
                `SELECT DISTINCT u.id, u.full_name, u.student_id_code
                 FROM enrollments e JOIN users u ON u.id = e.student_user_id
                 WHERE UPPER(e.batch_code) = UPPER(?) AND e.status = 'active'`,
              )
              .all(existing.batch_code) as Array<{ id: number; full_name: string; student_id_code: string | null }>);
      for (const stu of targetUsers) {
        createSmartNotification({
          notifType: 'exam_created',
          category: 'exam',
          priority: 'Important',
          targetRole: 'trainee',
          targetUserId: stu.id,
          title: `নতুন পরীক্ষা প্রকাশিত: ${existing.title}`,
          body: `${existing.batch_code} ব্যাচের "${existing.title}" (${existing.duration_minutes} মিনিট) পরীক্ষা এখন উন্মুক্ত রয়েছে।`,
          courseId: existing.course_id,
          batchCode: existing.batch_code,
          teacherUserId: req.user!.id,
          teacherName: req.user!.fullName,
          studentUserId: stu.id,
          studentName: stu.full_name,
          studentIdCode: stu.student_id_code || '',
          relatedEntityType: 'exam',
          relatedEntityId: String(examId),
          actionTab: 'exams_certs',
          statusLabel: 'Exam Ready',
          dedupeKey: `exam_pub_stu:${examId}:${stu.id}`,
        });
      }
    }

    res.json({ ok: true, status: nextStatus, isEnabled: Boolean(nextEnabled) });
  });

  app.delete('/api/exams/:id', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    const examId = Number(req.params.id);
    const existing = db.prepare('SELECT id, title FROM exams WHERE id = ?').get(examId) as
      | { id: number; title: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Exam not found.' });
      return;
    }
    const hasResults = db.prepare('SELECT COUNT(*) as c FROM exam_results WHERE exam_id = ?').get(examId) as { c: number };
    if (hasResults.c > 0) {
      res.status(409).json({ error: 'Cannot delete exam with recorded student results.' });
      return;
    }
    db.prepare('DELETE FROM exam_attempts WHERE exam_id = ?').run(examId);
    db.prepare('DELETE FROM exams WHERE id = ?').run(examId);
    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'EXAM_DELETED',
      targetType: 'exam',
      targetId: String(examId),
      details: existing.title,
    });
    res.json({ ok: true });
  });

  // Question Bank CRUD (with questionType, marks, imageUrl, optionImages, edit, archive)
  app.get('/api/question-bank', requireAuth, requireRole('super_admin', 'teacher'), (req, res) => {
    const courseId = String(req.query.courseId || '').trim();
    const includeArchived = req.query.includeArchived === '1' || req.query.includeArchived === 'true';

    let sql = 'SELECT * FROM question_bank WHERE 1=1';
    const params: string[] = [];
    if (courseId) {
      sql += ' AND course_id = ?';
      params.push(courseId);
    }
    if (!includeArchived) {
      sql += ' AND COALESCE(is_archived, 0) = 0';
    }
    sql += ' ORDER BY id DESC';

    const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
    res.json({
      questions: rows.map((r) => ({
        id: Number(r.id),
        courseId: String(r.course_id),
        questionType: String(r.question_type || 'mcq'),
        question: String(r.question),
        imageUrl: String(r.image_url || ''),
        options: parseJsonArray<string>(r.options_json),
        optionImages: parseJsonArray<string>(r.option_images_json),
        correctIndex: Number(r.correct_index),
        marks: Number.isFinite(Number(r.marks)) && Number(r.marks) > 0 ? Number(r.marks) : 1,
        explanation: String(r.explanation || ''),
        difficulty: String(r.difficulty || 'Medium'),
        isArchived: Boolean(r.is_archived),
        createdBy: String(r.created_by || ''),
        createdAt: String(r.created_at || ''),
      })),
    });
  });

  app.post('/api/question-bank', requireAuth, requireRole('super_admin', 'teacher'), (req: AuthenticatedRequest, res) => {
    try {
      const {
        courseId,
        questionType,
        question,
        imageUrl,
        options,
        optionImages,
        correctIndex,
        marks,
        explanation,
        difficulty,
      } = req.body || {};

      const cleanCourseId = String(courseId || 'basic-computer').trim();
      const allowedTypes = new Set<ExamQuestionType>(['mcq', 'image_mcq', 'written', 'practical']);
      const safeType = allowedTypes.has(String(questionType) as ExamQuestionType)
        ? (String(questionType) as ExamQuestionType)
        : 'mcq';
      const cleanQuestion = String(question || '').trim();
      if (cleanQuestion.length < 3) {
        res.status(400).json({ error: 'Question must be at least 3 characters.' });
        return;
      }

      const safeImageUrl = sanitizeExamImageUrl(imageUrl);
      const safeMarks = Number.isFinite(Number(marks)) && Number(marks) > 0 ? Math.round(Number(marks) * 100) / 100 : 1;
      const safeDiff = ['Easy', 'Medium', 'Hard'].includes(String(difficulty)) ? String(difficulty) : 'Medium';

      let cleanOpts: string[] = [];
      let cleanOptImages: string[] = [];
      let corrIdx = -1;

      if (safeType === 'mcq' || safeType === 'image_mcq') {
        const rawOpts = Array.isArray(options) ? options : [];
        const rawOptImgs = Array.isArray(optionImages) ? optionImages : [];
        for (let i = 0; i < rawOpts.length; i += 1) {
          const optText = String(rawOpts[i] || '').trim();
          const optImg = sanitizeExamImageUrl(rawOptImgs[i]);
          if (optText || optImg) {
            cleanOpts.push(optText || `Option ${i + 1}`);
            cleanOptImages.push(optImg);
          }
        }
        corrIdx = Number(correctIndex);
        if (cleanOpts.length < 2 || !Number.isInteger(corrIdx) || corrIdx < 0 || corrIdx >= cleanOpts.length) {
          res.status(400).json({
            error: 'MCQ/Image MCQ questions require at least 2 options and a valid correct option index.',
          });
          return;
        }
      }

      const inserted = db
        .prepare(
          `INSERT INTO question_bank (
             course_id, question_type, question, image_url, options_json, option_images_json,
             correct_index, marks, explanation, difficulty, created_by
           )
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          cleanCourseId,
          safeType,
          cleanQuestion,
          safeImageUrl,
          JSON.stringify(cleanOpts),
          JSON.stringify(cleanOptImages),
          corrIdx,
          safeMarks,
          String(explanation || '').trim(),
          safeDiff,
          req.user!.fullName,
        );

      res.status(201).json({ ok: true, id: Number(inserted.lastInsertRowid) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid question payload.' });
    }
  });

  app.put('/api/question-bank/:id', requireAuth, requireRole('super_admin', 'teacher'), (req, res) => {
    try {
      const qId = Number(req.params.id);
      const existing = db.prepare('SELECT * FROM question_bank WHERE id = ?').get(qId) as
        | Record<string, unknown>
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Question not found.' });
        return;
      }

      const body = req.body || {};
      const allowedTypes = new Set<ExamQuestionType>(['mcq', 'image_mcq', 'written', 'practical']);
      const safeType =
        body.questionType !== undefined && allowedTypes.has(String(body.questionType) as ExamQuestionType)
          ? (String(body.questionType) as ExamQuestionType)
          : (String(existing.question_type || 'mcq') as ExamQuestionType);

      const cleanQuestion =
        body.question !== undefined ? String(body.question).trim() : String(existing.question);
      if (cleanQuestion.length < 3) {
        res.status(400).json({ error: 'Question must be at least 3 characters.' });
        return;
      }

      const safeImageUrl =
        body.imageUrl !== undefined ? sanitizeExamImageUrl(body.imageUrl) : String(existing.image_url || '');
      const safeMarks =
        body.marks !== undefined && Number.isFinite(Number(body.marks)) && Number(body.marks) > 0
          ? Math.round(Number(body.marks) * 100) / 100
          : Number(existing.marks || 1);
      const safeDiff =
        body.difficulty !== undefined && ['Easy', 'Medium', 'Hard'].includes(String(body.difficulty))
          ? String(body.difficulty)
          : String(existing.difficulty || 'Medium');

      let cleanOpts = parseJsonArray<string>(existing.options_json);
      let cleanOptImages = parseJsonArray<string>(existing.option_images_json);
      let corrIdx = Number(existing.correct_index ?? 0);

      if (safeType === 'written' || safeType === 'practical') {
        cleanOpts = [];
        cleanOptImages = [];
        corrIdx = -1;
      } else {
        if (Array.isArray(body.options)) {
          const rawOptImgs = Array.isArray(body.optionImages) ? body.optionImages : cleanOptImages;
          const nextOpts: string[] = [];
          const nextImgs: string[] = [];
          for (let i = 0; i < body.options.length; i += 1) {
            const t = String(body.options[i] || '').trim();
            const img = sanitizeExamImageUrl(rawOptImgs[i]);
            if (t || img) {
              nextOpts.push(t || `Option ${i + 1}`);
              nextImgs.push(img);
            }
          }
          cleanOpts = nextOpts;
          cleanOptImages = nextImgs;
        } else if (Array.isArray(body.optionImages)) {
          cleanOptImages = body.optionImages.map((img: unknown) => sanitizeExamImageUrl(img));
        }

        if (body.correctIndex !== undefined) {
          corrIdx = Number(body.correctIndex);
        }
        if (cleanOpts.length < 2 || !Number.isInteger(corrIdx) || corrIdx < 0 || corrIdx >= cleanOpts.length) {
          res.status(400).json({
            error: 'MCQ/Image MCQ questions require at least 2 options and a valid correct option index.',
          });
          return;
        }
      }

      db.prepare(
        `UPDATE question_bank SET
           course_id = ?,
           question_type = ?,
           question = ?,
           image_url = ?,
           options_json = ?,
           option_images_json = ?,
           correct_index = ?,
           marks = ?,
           explanation = ?,
           difficulty = ?
         WHERE id = ?`,
      ).run(
        body.courseId !== undefined ? String(body.courseId).trim() : String(existing.course_id),
        safeType,
        cleanQuestion,
        safeImageUrl,
        JSON.stringify(cleanOpts),
        JSON.stringify(cleanOptImages),
        corrIdx,
        safeMarks,
        body.explanation !== undefined ? String(body.explanation).trim() : String(existing.explanation || ''),
        safeDiff,
        qId,
      );

      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid question update.' });
    }
  });

  app.put('/api/question-bank/:id/archive', requireAuth, requireRole('super_admin', 'teacher'), (req, res) => {
    const qId = Number(req.params.id);
    const archived = req.body?.isArchived ? 1 : 0;
    const info = db.prepare('UPDATE question_bank SET is_archived = ? WHERE id = ?').run(archived, qId);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    res.json({ ok: true, isArchived: Boolean(archived) });
  });

  app.delete('/api/question-bank/:id', requireAuth, requireRole('super_admin', 'teacher'), (req, res) => {
    const qId = Number(req.params.id);
    const info = db.prepare('DELETE FROM question_bank WHERE id = ?').run(qId);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Start or Resume Timed Examination Attempt
  app.post(
    '/api/exams/:id/start',
    requireAuth,
    requireApproved,
    requireRole('trainee', 'super_admin', 'teacher'),
    (req: AuthenticatedRequest, res) => {
      const examId = Number(req.params.id);
      const exam = db.prepare('SELECT * FROM exams WHERE id = ?').get(examId) as RawExamRow | undefined;
      if (!exam) {
        res.status(404).json({ error: 'Exam not found.' });
        return;
      }

      const nowMs = Date.now();
      if (req.user!.role === 'trainee') {
        const access = checkTraineeExamAccess(exam, req.user!.id, nowMs);
        if (!access.ok) {
          res.status(access.status).json({ error: access.error });
          return;
        }
      }

      const existingResult = db
        .prepare('SELECT * FROM exam_results WHERE exam_id = ? AND student_user_id = ?')
        .get(examId, req.user!.id) as Record<string, unknown> | undefined;

      const existingAttempt = db
        .prepare('SELECT * FROM exam_attempts WHERE exam_id = ? AND student_user_id = ?')
        .get(examId, req.user!.id) as Record<string, unknown> | undefined;

      if (existingResult || (existingAttempt && existingAttempt.status !== 'in_progress')) {
        res.status(409).json({
          error: 'You have already submitted this examination. Duplicate attempts are not allowed.',
        });
        return;
      }

      if (existingAttempt) {
        const expiresMs = Date.parse(String(existingAttempt.expires_at));
        if (Number.isFinite(expiresMs) && nowMs > expiresMs) {
          // Server-enforced auto-submit upon expired timer
          const finalized = finalizeAttemptAndSaveResult({
            exam,
            stuId: req.user!.id,
            stuName: req.user!.fullName,
            submittedAnswersPayload: parseJsonRecord(existingAttempt.draft_answers_json),
            attemptRow: existingAttempt,
            submissionMode: 'auto_timeout',
            actorRole: req.user!.role,
          });
          writeAuditLog({
            actorId: req.user!.id,
            actorName: req.user!.fullName,
            actorRole: req.user!.role,
            action: 'EXAM_AUTO_SUBMITTED',
            targetType: 'exam',
            targetId: String(examId),
            details: `Auto-submitted on expired timer (${finalized.marksObtained}/${exam.total_marks})`,
          });
          createSmartNotification({
            notifType: 'exam_submitted',
            category: 'exam',
            priority: 'Important',
            targetRole: 'admin_and_teacher',
            title: `সময় শেষে অটো-সাবমিট: ${req.user!.fullName}`,
            body: `${req.user!.fullName} — "${exam.title}" পরীক্ষার নির্ধারিত সময় শেষ হওয়ায় উত্তরপত্র স্বয়ংক্রিয়ভাবে জমা হয়েছে (${finalized.marksObtained}/${exam.total_marks})।`,
            courseId: exam.course_id,
            batchCode: exam.batch_code,
            studentUserId: req.user!.id,
            studentName: req.user!.fullName,
            studentIdCode: req.user!.studentIdCode || '',
            relatedEntityType: 'exam_result',
            relatedEntityId: String(finalized.resultId),
            actionTab: 'exams_certs',
            statusLabel: 'Auto Submitted',
            dedupeKey: `exam_submit:${examId}:${req.user!.id}`,
          });
          res.json({ ok: true, autoSubmitted: true, result: finalized });
          return;
        }

        const remainingSeconds = Math.max(0, Math.ceil((expiresMs - nowMs) / 1000));
        res.json({
          ok: true,
          resumed: true,
          attempt: {
            id: Number(existingAttempt.id),
            examId,
            status: 'in_progress',
            startedAt: String(existingAttempt.started_at),
            expiresAt: String(existingAttempt.expires_at),
            lastSavedAt: String(existingAttempt.last_saved_at || ''),
            remainingSeconds,
            serverNow: new Date(nowMs).toISOString(),
            draftAnswers: parseJsonRecord(existingAttempt.draft_answers_json),
            markedReview: parseJsonArray<string>(existingAttempt.marked_review_json),
            currentQuestionIndex: Number(existingAttempt.current_question_index || 0),
          },
        });
        return;
      }

      const durationMs = Math.max(1, Number(exam.duration_minutes || 30)) * 60 * 1000;
      const endWindowMs = parseBoundaryMs(exam.end_at, true);
      const effectiveEndMs =
        endWindowMs !== null ? Math.min(nowMs + durationMs, endWindowMs) : nowMs + durationMs;
      const startedAtIso = new Date(nowMs).toISOString();
      const expiresAtIso = new Date(Math.max(nowMs + 5000, effectiveEndMs)).toISOString();

      const inserted = db
        .prepare(
          `INSERT INTO exam_attempts (
             exam_id, student_user_id, student_name, started_at, expires_at, last_saved_at, status, draft_answers_json, marked_review_json, current_question_index
           )
           VALUES (?, ?, ?, ?, ?, ?, 'in_progress', '{}', '[]', 0)`,
        )
        .run(examId, req.user!.id, req.user!.fullName, startedAtIso, expiresAtIso, startedAtIso);

      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'EXAM_STARTED',
        targetType: 'exam',
        targetId: String(examId),
        details: `Duration ${exam.duration_minutes}m · Expires ${expiresAtIso}`,
      });

      createSmartNotification({
        notifType: 'exam_started',
        category: 'exam',
        priority: 'Normal',
        targetRole: 'admin_and_teacher',
        title: `অনলাইন পরীক্ষা শুরু: ${req.user!.fullName}`,
        body: `${req.user!.fullName} "${exam.title}" (${exam.batch_code}) পরীক্ষা শুরু করেছেন (${exam.duration_minutes} মিনিট)।`,
        courseId: exam.course_id,
        batchCode: exam.batch_code,
        studentUserId: req.user!.id,
        studentName: req.user!.fullName,
        studentIdCode: req.user!.studentIdCode || '',
        relatedEntityType: 'exam',
        relatedEntityId: String(examId),
        actionTab: 'exams_certs',
        statusLabel: 'In Progress',
        dedupeKey: `exam_start:${examId}:${req.user!.id}`,
      });

      res.status(201).json({
        ok: true,
        resumed: false,
        attempt: {
          id: Number(inserted.lastInsertRowid),
          examId,
          status: 'in_progress',
          startedAt: startedAtIso,
          expiresAt: expiresAtIso,
          lastSavedAt: startedAtIso,
          remainingSeconds: Math.max(0, Math.ceil((Date.parse(expiresAtIso) - nowMs) / 1000)),
          serverNow: startedAtIso,
          draftAnswers: {},
          markedReview: [],
          currentQuestionIndex: 0,
        },
      });
    },
  );

  // Continuous Auto-Save Attempt Draft (Trainee)
  app.put(
    '/api/exams/:id/attempt',
    requireAuth,
    requireApproved,
    requireRole('trainee', 'super_admin', 'teacher'),
    (req: AuthenticatedRequest, res) => {
      const examId = Number(req.params.id);
      const exam = db.prepare('SELECT * FROM exams WHERE id = ?').get(examId) as RawExamRow | undefined;
      if (!exam) {
        res.status(404).json({ error: 'Exam not found.' });
        return;
      }

      const attempt = db
        .prepare('SELECT * FROM exam_attempts WHERE exam_id = ? AND student_user_id = ?')
        .get(examId, req.user!.id) as Record<string, unknown> | undefined;
      if (!attempt) {
        res.status(404).json({ error: 'Active exam attempt not found. Start the exam first.' });
        return;
      }
      if (attempt.status !== 'in_progress') {
        res.status(409).json({ error: 'Attempt has already been submitted.' });
        return;
      }

      const { answers, draftAnswers, markedReview, currentQuestionIndex } = req.body || {};
      const incomingAnswers = answers ?? draftAnswers;
      const cleanMap: Record<string, { selectedIndex?: number; writtenAnswer?: string }> = {};
      if (incomingAnswers && typeof incomingAnswers === 'object' && !Array.isArray(incomingAnswers)) {
        for (const [k, v] of Object.entries(incomingAnswers as Record<string, unknown>)) {
          if (v && typeof v === 'object') {
            const obj = v as Record<string, unknown>;
            const entry: { selectedIndex?: number; writtenAnswer?: string } = {};
            if (obj.selectedIndex !== undefined && Number.isInteger(Number(obj.selectedIndex))) {
              entry.selectedIndex = Number(obj.selectedIndex);
            }
            if (typeof obj.writtenAnswer === 'string') {
              entry.writtenAnswer = obj.writtenAnswer.slice(0, 8000);
            }
            cleanMap[String(k)] = entry;
          }
        }
      }
      const cleanMarked = Array.isArray(markedReview) ? markedReview.map((v) => String(v)) : [];
      const qIdx = Number.isInteger(Number(currentQuestionIndex)) ? Math.max(0, Number(currentQuestionIndex)) : 0;

      const nowMs = Date.now();
      const expiresMs = Date.parse(String(attempt.expires_at));
      // Save latest draft first so zero answers are lost even on expiry boundary
      const nowIso = new Date(nowMs).toISOString();
      db.prepare(
        `UPDATE exam_attempts
         SET draft_answers_json = ?, marked_review_json = ?, current_question_index = ?, last_saved_at = ?
         WHERE id = ?`,
      ).run(JSON.stringify(cleanMap), JSON.stringify(cleanMarked), qIdx, nowIso, Number(attempt.id));

      if (Number.isFinite(expiresMs) && nowMs > expiresMs + 3000) {
        const refreshed = db.prepare('SELECT * FROM exam_attempts WHERE id = ?').get(Number(attempt.id)) as Record<
          string,
          unknown
        >;
        const finalized = finalizeAttemptAndSaveResult({
          exam,
          stuId: req.user!.id,
          stuName: req.user!.fullName,
          submittedAnswersPayload: cleanMap,
          markedReviewIds: cleanMarked,
          attemptRow: refreshed,
          submissionMode: 'auto_timeout',
          actorRole: req.user!.role,
        });
        writeAuditLog({
          actorId: req.user!.id,
          actorName: req.user!.fullName,
          actorRole: req.user!.role,
          action: 'EXAM_AUTO_SUBMITTED',
          targetType: 'exam',
          targetId: String(examId),
          details: `Timer expired during auto-save (${finalized.marksObtained}/${exam.total_marks})`,
        });
        createSmartNotification({
          notifType: 'exam_submitted',
          category: 'exam',
          priority: 'Important',
          targetRole: 'admin_and_teacher',
          title: `সময় শেষে অটো-সাবমিট: ${req.user!.fullName}`,
          body: `${req.user!.fullName} — "${exam.title}" পরীক্ষার সময় শেষ হওয়ায় খসড়া উত্তর জমা হয়েছে (${finalized.marksObtained}/${exam.total_marks})।`,
          courseId: exam.course_id,
          batchCode: exam.batch_code,
          studentUserId: req.user!.id,
          studentName: req.user!.fullName,
          studentIdCode: req.user!.studentIdCode || '',
          relatedEntityType: 'exam_result',
          relatedEntityId: String(finalized.resultId),
          actionTab: 'exams_certs',
          statusLabel: 'Auto Submitted',
          dedupeKey: `exam_submit:${examId}:${req.user!.id}`,
        });
        res.json({ ok: true, expired: true, autoSubmitted: true, result: finalized });
        return;
      }

      res.json({
        ok: true,
        lastSavedAt: nowIso,
        remainingSeconds: Number.isFinite(expiresMs) ? Math.max(0, Math.ceil((expiresMs - nowMs) / 1000)) : 0,
      });
    },
  );

  // Submit Exam (Trainee auto/manual submit with duplicate prevention OR Teacher/Admin manual marks)
  app.post(
    '/api/exams/:id/submit',
    requireAuth,
    requireRole('trainee', 'super_admin', 'teacher'),
    (req: AuthenticatedRequest, res) => {
      const examId = Number(req.params.id);
      const exam = db.prepare('SELECT * FROM exams WHERE id = ?').get(examId) as RawExamRow | undefined;
      if (!exam) {
        res.status(404).json({ error: 'Exam not found.' });
        return;
      }

      const nowMs = Date.now();
      const isTrainee = req.user!.role === 'trainee';
      if (isTrainee) {
        const existingAttempt = db
          .prepare('SELECT * FROM exam_attempts WHERE exam_id = ? AND student_user_id = ?')
          .get(examId, req.user!.id) as Record<string, unknown> | undefined;
        const existingResult = db
          .prepare('SELECT id FROM exam_results WHERE exam_id = ? AND student_user_id = ?')
          .get(examId, req.user!.id);

        if (existingResult || (existingAttempt && existingAttempt.status !== 'in_progress')) {
          res.status(409).json({
            error: 'Duplicate submission blocked: you have already submitted this examination.',
          });
          return;
        }

        // If no in-progress attempt exists yet, enforce exam window/enablement rules before accepting
        if (!existingAttempt) {
          const access = checkTraineeExamAccess(exam, req.user!.id, nowMs);
          if (!access.ok) {
            res.status(access.status).json({ error: access.error });
            return;
          }
        }
      }

      const { answers, manualMarks, targetStudentId, targetStudentName, markedReview, submissionMode } =
        req.body || {};
      const isMarkedAbsent = Boolean(req.body?.absent || req.body?.markAbsent);
      const effectiveTargetStudentId = targetStudentId ?? req.body?.studentUserId;
      const effectiveTargetStudentName = targetStudentName ?? req.body?.studentName;

      // Teacher/Admin offline/manual marks entry or absent marking path (preserves TEST-19)
      if ((manualMarks !== undefined || isMarkedAbsent) && !isTrainee) {
        const parsed = isMarkedAbsent && manualMarks === undefined ? 0 : Number(manualMarks);
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > exam.total_marks) {
          res.status(400).json({ error: `Marks must be between 0 and ${exam.total_marks}.` });
          return;
        }
        let stuId = req.user!.id;
        let stuName = req.user!.fullName;
        if (effectiveTargetStudentId !== undefined && effectiveTargetStudentId !== null) {
          const targetUser = db
            .prepare('SELECT id, full_name FROM users WHERE id = ?')
            .get(Number(effectiveTargetStudentId)) as { id: number; full_name: string } | undefined;
          if (!targetUser) {
            res.status(404).json({ error: 'Target student not found.' });
            return;
          }
          stuId = targetUser.id;
          stuName = effectiveTargetStudentName ? String(effectiveTargetStudentName).trim() : targetUser.full_name;
        }

        const grade = computeGrade(parsed, exam.total_marks);
        const passed = parsed >= exam.pass_marks ? 1 : 0;
        const approved = req.user!.role === 'super_admin' ? 1 : 0;

        db.prepare(
          `INSERT INTO exam_results (
             exam_id, student_user_id, student_name, marks_obtained, grade, passed, approved_by_admin,
             submitted_at, submission_mode, grading_status, review_released
           )
           VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), 'teacher_graded', 'graded', 1)
           ON CONFLICT(exam_id, student_user_id)
           DO UPDATE SET
             student_name = excluded.student_name,
             marks_obtained = excluded.marks_obtained,
             grade = excluded.grade,
             passed = excluded.passed,
             approved_by_admin = excluded.approved_by_admin,
             submitted_at = datetime('now'),
             submission_mode = 'teacher_graded',
             grading_status = 'graded'`,
        ).run(examId, stuId, stuName, parsed, grade, passed, approved);

        const stuRow = db
          .prepare('SELECT student_id_code FROM users WHERE id = ?')
          .get(stuId) as { student_id_code: string | null } | undefined;

        writeAuditLog({
          actorId: req.user!.id,
          actorName: req.user!.fullName,
          actorRole: req.user!.role,
          action: isMarkedAbsent ? 'EXAM_MARKED_ABSENT' : 'EXAM_RESULT_MANUALLY_GRADED',
          targetType: 'exam',
          targetId: String(examId),
          details: isMarkedAbsent
            ? `${stuName}: Absent in Exam`
            : `${stuName}: ${parsed}/${exam.total_marks} (${grade})`,
        });

        if (isMarkedAbsent) {
          createSmartNotification({
            notifType: 'exam_absent',
            category: 'exam',
            priority: 'Important',
            targetRole: 'admin_and_teacher',
            title: `পরীক্ষায় অনুপস্থিত: ${stuName}`,
            body: `${stuName} (${stuRow?.student_id_code || ''}) "${exam.title}" (${exam.batch_code}) পরীক্ষায় অনুপস্থিত চিহ্নিত হয়েছেন।`,
            courseId: exam.course_id,
            batchCode: exam.batch_code,
            teacherUserId: req.user!.id,
            teacherName: req.user!.fullName,
            studentUserId: stuId,
            studentName: stuName,
            studentIdCode: stuRow?.student_id_code || '',
            relatedEntityType: 'exam',
            relatedEntityId: String(examId),
            actionTab: 'exams_certs',
            statusLabel: 'Absent',
            dedupeKey: `exam_absent_staff:${examId}:${stuId}`,
          });
          createSmartNotification({
            notifType: 'exam_absent',
            category: 'exam',
            priority: 'Important',
            targetRole: 'trainee',
            targetUserId: stuId,
            title: `পরীক্ষায় অনুপস্থিতি সতর্কতা: ${exam.title}`,
            body: `আপনি "${exam.title}" (${exam.batch_code}) পরীক্ষায় অনুপস্থিত হিসেবে রেকর্ড হয়েছেন। প্রয়োজনে প্রশিক্ষকের সাথে যোগাযোগ করুন।`,
            courseId: exam.course_id,
            batchCode: exam.batch_code,
            teacherUserId: req.user!.id,
            teacherName: req.user!.fullName,
            studentUserId: stuId,
            studentName: stuName,
            studentIdCode: stuRow?.student_id_code || '',
            relatedEntityType: 'exam',
            relatedEntityId: String(examId),
            actionTab: 'exams_certs',
            statusLabel: 'Absent',
            dedupeKey: `exam_absent_stu:${examId}:${stuId}`,
          });
        } else {
          createSmartNotification({
            notifType: 'exam_submitted',
            category: 'exam',
            priority: 'Normal',
            targetRole: 'admin_and_teacher',
            title: `পরীক্ষার নম্বর এন্ট্রি: ${stuName}`,
            body: `${req.user!.fullName} — "${exam.title}" (${exam.batch_code})-এ ${stuName}-এর নম্বর ${parsed}/${exam.total_marks} (${grade}) সংরক্ষণ করেছেন।`,
            courseId: exam.course_id,
            batchCode: exam.batch_code,
            teacherUserId: req.user!.id,
            teacherName: req.user!.fullName,
            studentUserId: stuId,
            studentName: stuName,
            studentIdCode: stuRow?.student_id_code || '',
            relatedEntityType: 'exam',
            relatedEntityId: String(examId),
            actionTab: 'exams_certs',
            statusLabel: grade,
            dedupeKey: `exam_manual:${examId}:${stuId}:${parsed}`,
            dedupeWindowMinutes: 5,
          });
        }

        res.status(201).json({
          ok: true,
          marksObtained: parsed,
          grade,
          passed: Boolean(passed),
          approvedByAdmin: Boolean(approved),
          absent: isMarkedAbsent,
        });
        return;
      }

      if (answers === undefined || (!Array.isArray(answers) && typeof answers !== 'object')) {
        res.status(400).json({ error: 'Provide answers payload or valid manual marks (Teacher/Admin).' });
        return;
      }

      const attemptRow = db
        .prepare('SELECT * FROM exam_attempts WHERE exam_id = ? AND student_user_id = ?')
        .get(examId, req.user!.id) as Record<string, unknown> | undefined;

      const requestedAuto = submissionMode === 'auto_timeout';
      const expiresMs = attemptRow ? Date.parse(String(attemptRow.expires_at)) : Number.POSITIVE_INFINITY;
      const expiredByServer = Number.isFinite(expiresMs) && nowMs > expiresMs + 10_000;
      const effectiveMode: 'manual' | 'auto_timeout' =
        requestedAuto || expiredByServer ? 'auto_timeout' : 'manual';

      const finalized = finalizeAttemptAndSaveResult({
        exam,
        stuId: req.user!.id,
        stuName: req.user!.fullName,
        submittedAnswersPayload: answers,
        markedReviewIds: Array.isArray(markedReview) ? markedReview.map((x) => String(x)) : undefined,
        attemptRow: attemptRow || null,
        submissionMode: effectiveMode,
        actorRole: req.user!.role,
      });

      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: effectiveMode === 'auto_timeout' ? 'EXAM_AUTO_SUBMITTED' : 'EXAM_SUBMITTED',
        targetType: 'exam',
        targetId: String(examId),
        details: `${finalized.marksObtained}/${exam.total_marks} (${finalized.grade}) · ${finalized.gradingStatus}`,
      });

      createSmartNotification({
        notifType: 'exam_submitted',
        category: 'exam',
        priority: finalized.gradingStatus === 'pending_manual' ? 'Important' : 'Normal',
        targetRole: 'admin_and_teacher',
        title: `পরীক্ষা জমা সম্পন্ন: ${req.user!.fullName}`,
        body: `${req.user!.fullName} "${exam.title}" (${exam.batch_code}) পরীক্ষা জমা দিয়েছেন — স্কোর: ${finalized.marksObtained}/${exam.total_marks} (${finalized.grade}, ${finalized.gradingStatus === 'pending_manual' ? 'লিখিত মূল্যায়ন বাকি' : 'স্বয়ংক্রিয় মূল্যায়িত'})।`,
        courseId: exam.course_id,
        batchCode: exam.batch_code,
        studentUserId: req.user!.id,
        studentName: req.user!.fullName,
        studentIdCode: req.user!.studentIdCode || '',
        relatedEntityType: 'exam_result',
        relatedEntityId: String(finalized.resultId),
        actionTab: 'exams_certs',
        statusLabel: finalized.gradingStatus === 'pending_manual' ? 'Pending Review' : 'Submitted',
        dedupeKey: `exam_submit:${examId}:${req.user!.id}`,
      });

      res.status(201).json({
        ok: true,
        resultId: finalized.resultId,
        marksObtained: finalized.marksObtained,
        totalMarks: finalized.totalMarks,
        passMarks: finalized.passMarks,
        grade: finalized.grade,
        passed: finalized.passed,
        approvedByAdmin: finalized.approvedByAdmin,
        gradingStatus: finalized.gradingStatus,
        submissionMode: finalized.submissionMode,
        startedAt: finalized.startedAt,
        endedAt: finalized.endedAt,
        submittedAt: finalized.submittedAt,
      });
    },
  );

  // Authorized Answer Review & Detailed Result Breakdown
  app.get('/api/exam-results/:id/review', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
    const resultId = Number(req.params.id);
    const result = db.prepare('SELECT * FROM exam_results WHERE id = ?').get(resultId) as
      | Record<string, unknown>
      | undefined;
    if (!result) {
      res.status(404).json({ error: 'Exam result not found.' });
      return;
    }

    if (req.user!.role === 'trainee' && Number(result.student_user_id) !== req.user!.id) {
      res.status(403).json({ error: 'Access denied: you may only view your own exam review.' });
      return;
    }
    if (req.user!.role === 'trainee' && Number(result.review_released ?? 1) !== 1) {
      res.status(403).json({ error: 'This result is currently withheld by the administrator.' });
      return;
    }

    const exam = db.prepare('SELECT * FROM exams WHERE id = ?').get(Number(result.exam_id)) as
      | RawExamRow
      | undefined;
    if (!exam) {
      res.status(404).json({ error: 'Associated examination not found.' });
      return;
    }

    res.json({
      ok: true,
      review: buildReviewResponse(exam, result, req.user!.role),
    });
  });

  // Manual Written/Practical Answer Grading + Per-Question Feedback (Admin & Teacher)
  app.put(
    '/api/exam-results/:id/grade',
    requireAuth,
    requireRole('super_admin', 'teacher'),
    (req: AuthenticatedRequest, res) => {
      const resultId = Number(req.params.id);
      const result = db.prepare('SELECT * FROM exam_results WHERE id = ?').get(resultId) as
        | Record<string, unknown>
        | undefined;
      if (!result) {
        res.status(404).json({ error: 'Exam result not found.' });
        return;
      }
      const exam = db.prepare('SELECT * FROM exams WHERE id = ?').get(Number(result.exam_id)) as
        | RawExamRow
        | undefined;
      if (!exam) {
        res.status(404).json({ error: 'Exam not found.' });
        return;
      }

      const { questionGrades, teacherFeedback, marksOverride, reviewReleased, approveNow } = req.body || {};
      const breakdown = parseJsonArray<Record<string, unknown>>(result.answers_json);

      let sumMarks = 0;
      if (breakdown.length > 0) {
        const gradeMap =
          questionGrades && typeof questionGrades === 'object'
            ? (questionGrades as Record<string, { marksAwarded?: number; feedback?: string }>)
            : {};

        for (let i = 0; i < breakdown.length; i += 1) {
          const item = breakdown[i];
          const maxMarks = Number(item.maxMarks || 0);
          const patch = gradeMap[String(item.questionId)] || gradeMap[String(i)];
          if (patch) {
            if (patch.marksAwarded !== undefined) {
              const awarded = Number(patch.marksAwarded);
              if (!Number.isFinite(awarded) || awarded < 0 || awarded > maxMarks) {
                res.status(400).json({
                  error: `Marks for question ${i + 1} must be between 0 and ${maxMarks}.`,
                });
                return;
              }
              item.marksAwarded = Math.round(awarded * 100) / 100;
              if (item.questionType === 'written' || item.questionType === 'practical') {
                item.isCorrect = awarded >= maxMarks * 0.5;
              }
            }
            if (patch.feedback !== undefined) {
              item.feedback = String(patch.feedback || '').trim().slice(0, 1000);
            }
          }
          sumMarks += Number(item.marksAwarded || 0);
        }
      }

      const finalMarks =
        marksOverride !== undefined && marksOverride !== null && marksOverride !== ''
          ? Number(marksOverride)
          : Math.round(sumMarks * 100) / 100;

      if (!Number.isFinite(finalMarks) || finalMarks < 0 || finalMarks > exam.total_marks) {
        res.status(400).json({ error: `Total marks must be between 0 and ${exam.total_marks}.` });
        return;
      }

      const grade = computeGrade(finalMarks, exam.total_marks);
      const passed = finalMarks >= exam.pass_marks ? 1 : 0;
      const nextReviewReleased =
        reviewReleased !== undefined ? (reviewReleased ? 1 : 0) : Number(result.review_released ?? 1);
      const nextApproved =
        req.user!.role === 'super_admin' && approveNow !== undefined
          ? approveNow
            ? 1
            : 0
          : Number(result.approved_by_admin ?? 0);

      db.prepare(
        `UPDATE exam_results SET
           marks_obtained = ?,
           grade = ?,
           passed = ?,
           answers_json = ?,
           teacher_feedback = ?,
           grading_status = 'graded',
           review_released = ?,
           approved_by_admin = ?
         WHERE id = ?`,
      ).run(
        finalMarks,
        grade,
        passed,
        JSON.stringify(breakdown),
        String(teacherFeedback ?? result.teacher_feedback ?? '').trim().slice(0, 2000),
        nextReviewReleased,
        nextApproved,
        resultId,
      );

      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'EXAM_RESULT_MANUALLY_GRADED',
        targetType: 'exam_result',
        targetId: String(resultId),
        details: `${result.student_name}: ${finalMarks}/${exam.total_marks} (${grade})`,
      });

      const updatedRow = db.prepare('SELECT * FROM exam_results WHERE id = ?').get(resultId) as Record<
        string,
        unknown
      >;
      res.json({ ok: true, review: buildReviewResponse(exam, updatedRow, req.user!.role) });
    },
  );

  // Publish / Withhold Exam Result & Review
  app.put(
    '/api/exam-results/:id/publish',
    requireAuth,
    requireRole('super_admin', 'teacher'),
    (req: AuthenticatedRequest, res) => {
      const resultId = Number(req.params.id);
      const existing = db.prepare('SELECT * FROM exam_results WHERE id = ?').get(resultId) as
        | Record<string, unknown>
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Exam result not found.' });
        return;
      }

      const nextReleased =
        req.body?.reviewReleased !== undefined
          ? req.body.reviewReleased
            ? 1
            : 0
          : Number(existing.review_released ?? 1);
      const nextApproved =
        req.user!.role === 'super_admin' && req.body?.approvedByAdmin !== undefined
          ? req.body.approvedByAdmin
            ? 1
            : 0
          : Number(existing.approved_by_admin ?? 0);

      db.prepare('UPDATE exam_results SET review_released = ?, approved_by_admin = ? WHERE id = ?').run(
        nextReleased,
        nextApproved,
        resultId,
      );

      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'EXAM_RESULT_VISIBILITY_UPDATED',
        targetType: 'exam_result',
        targetId: String(resultId),
        details: `reviewReleased=${nextReleased}, approvedByAdmin=${nextApproved}`,
      });

      if (nextReleased === 1 && nextApproved === 1) {
        const exam = db.prepare('SELECT id, title, course_id, batch_code, total_marks FROM exams WHERE id = ?').get(Number(existing.exam_id)) as
          | { id: number; title: string; course_id: string; batch_code: string; total_marks: number }
          | undefined;
        createSmartNotification({
          notifType: 'exam_results_published',
          category: 'exam',
          priority: 'Normal',
          targetRole: 'trainee',
          targetUserId: Number(existing.student_user_id),
          title: `পরীক্ষার ফলাফল প্রকাশিত: ${exam?.title || 'Online Exam'}`,
          body: `${String(existing.student_name)} — আপনার "${exam?.title || 'Exam'}" পরীক্ষার ফলাফল প্রকাশিত হয়েছে (${String(existing.marks_obtained)}/${exam?.total_marks ?? 100}, গ্রেড: ${String(existing.grade)})।`,
          courseId: exam?.course_id || '',
          batchCode: exam?.batch_code || '',
          studentUserId: Number(existing.student_user_id),
          studentName: String(existing.student_name || ''),
          relatedEntityType: 'exam_result',
          relatedEntityId: String(resultId),
          actionTab: 'exams_certs',
          statusLabel: 'Published',
          dedupeKey: `exam_pub:${resultId}:${nextReleased}:${nextApproved}`,
        });
      }

      res.json({ ok: true, reviewReleased: Boolean(nextReleased), approvedByAdmin: Boolean(nextApproved) });
    },
  );

  app.put('/api/exam-results/:id/approve', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    const resultId = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM exam_results WHERE id = ?').get(resultId) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Exam result not found.' });
      return;
    }
    db.prepare('UPDATE exam_results SET approved_by_admin = 1, review_released = 1 WHERE id = ?').run(resultId);
    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'EXAM_RESULT_APPROVED',
      targetType: 'exam_result',
      targetId: String(req.params.id),
    });

    const exam = db.prepare('SELECT id, title, course_id, batch_code, total_marks FROM exams WHERE id = ?').get(Number(existing.exam_id)) as
      | { id: number; title: string; course_id: string; batch_code: string; total_marks: number }
      | undefined;
    createSmartNotification({
      notifType: 'exam_results_published',
      category: 'exam',
      priority: 'Normal',
      targetRole: 'trainee',
      targetUserId: Number(existing.student_user_id),
      title: `ফলাফল অনুমোদিত ও প্রকাশিত: ${exam?.title || 'Exam'}`,
      body: `${String(existing.student_name)} — আপনার "${exam?.title || 'Exam'}" পরীক্ষার ফলাফল (${String(existing.marks_obtained)}/${exam?.total_marks ?? 100}, গ্রেড ${String(existing.grade)}) প্রকাশিত হয়েছে।`,
      courseId: exam?.course_id || '',
      batchCode: exam?.batch_code || '',
      studentUserId: Number(existing.student_user_id),
      studentName: String(existing.student_name || ''),
      relatedEntityType: 'exam_result',
      relatedEntityId: String(resultId),
      actionTab: 'exams_certs',
      statusLabel: 'Published',
      dedupeKey: `exam_approved:${resultId}`,
    });
    createSmartNotification({
      notifType: 'exam_results_published',
      category: 'exam',
      priority: 'Normal',
      targetRole: 'admin_and_teacher',
      title: `ফলাফল প্রকাশিত: ${String(existing.student_name)} (${exam?.title || 'Exam'})`,
      body: `${req.user!.fullName} কর্তৃক "${exam?.title || 'Exam'}" (${exam?.batch_code || ''}) পরীক্ষার ফলাফল অনুমোদিত ও প্রকাশিত হয়েছে।`,
      courseId: exam?.course_id || '',
      batchCode: exam?.batch_code || '',
      studentUserId: Number(existing.student_user_id),
      studentName: String(existing.student_name || ''),
      relatedEntityType: 'exam_result',
      relatedEntityId: String(resultId),
      actionTab: 'exams_certs',
      statusLabel: 'Published',
      dedupeKey: `exam_approved_staff:${resultId}`,
    });

    res.json({ ok: true });
  });

  app.put('/api/exam-results/:id/correct', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    const resultId = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM exam_results WHERE id = ?').get(resultId) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Exam result not found.' });
      return;
    }
    const exam = db.prepare('SELECT id, title, course_id, batch_code, total_marks, pass_marks FROM exams WHERE id = ?').get(Number(existing.exam_id)) as
      | { id: number; title: string; course_id: string; batch_code: string; total_marks: number; pass_marks: number }
      | undefined;
    const totalMarks = Number(exam?.total_marks ?? 100);
    const passMarks = Number(exam?.pass_marks ?? 40);
    const { marksObtained, teacherFeedback, reason } = req.body || {};
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 3) {
      res.status(400).json({ error: 'Audit reason (min 3 chars) is required when correcting exam results.' });
      return;
    }
    const nextMarks = Number(marksObtained);
    if (!Number.isFinite(nextMarks) || nextMarks < 0 || nextMarks > totalMarks) {
      res.status(400).json({ error: `Marks must be between 0 and ${totalMarks}.` });
      return;
    }
    const pct = totalMarks > 0 ? (nextMarks / totalMarks) * 100 : 0;
    const nextPassed = nextMarks >= passMarks ? 1 : 0;
    const nextGrade = !nextPassed
      ? 'F'
      : pct >= 80
        ? 'A+'
        : pct >= 70
          ? 'A'
          : pct >= 60
            ? 'B'
            : pct >= 50
              ? 'C'
              : 'D';
    const nextFeedback =
      teacherFeedback !== undefined ? String(teacherFeedback).trim() : String(existing.teacher_feedback || '');

    db.prepare(
      `UPDATE exam_results
       SET marks_obtained = ?, grade = ?, passed = ?, teacher_feedback = ?, grading_status = 'graded'
       WHERE id = ?`,
    ).run(nextMarks, nextGrade, nextPassed, nextFeedback, resultId);

    writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'EXAM_RESULT_CORRECTED',
      targetType: 'exam_result',
      targetId: String(resultId),
      details: JSON.stringify({
        studentName: existing.student_name,
        examTitle: exam?.title || existing.exam_id,
        reason: cleanReason,
        before: { marks: existing.marks_obtained, grade: existing.grade, passed: existing.passed },
        after: { marks: nextMarks, grade: nextGrade, passed: nextPassed },
      }),
    });

    res.json({
      ok: true,
      marksObtained: nextMarks,
      grade: nextGrade,
      passed: Boolean(nextPassed),
    });
  });
}
