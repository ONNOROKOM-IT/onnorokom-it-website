import React, { FormEvent, useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  ImagePlus,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { CourseItem, ExamQuestionItem, ExamQuestionType, QuestionBankItem } from '../types/onnorokom';

interface ExamBuilderAndBankProps {
  token: string;
  courses: CourseItem[];
  enrollments: Record<string, unknown>[];
  questionBank: QuestionBankItem[];
  exams: Record<string, unknown>[];
  includeArchivedBank: boolean;
  onToggleArchivedBank: (show: boolean) => void;
  onRefresh: () => void;
  onFlash: (msg: string) => void;
  onError: (err: unknown) => void;
}

const QUESTION_TYPE_LABELS: Record<ExamQuestionType, string> = {
  mcq: 'MCQ',
  image_mcq: 'Image-Based MCQ',
  written: 'Written',
  practical: 'Practical',
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });
}

export const ExamBuilderAndBank: React.FC<ExamBuilderAndBankProps> = ({
  token,
  courses,
  enrollments,
  questionBank,
  exams,
  includeArchivedBank,
  onToggleArchivedBank,
  onRefresh,
  onFlash,
  onError,
}) => {
  // Exam Builder State (create / edit)
  const [editingExamId, setEditingExamId] = useState<number | null>(null);
  const [exTitle, setExTitle] = useState('');
  const [exCourseId, setExCourseId] = useState(courses[0]?.id || 'basic-computer');
  const [exBatchCode, setExBatchCode] = useState('BC-2605');
  const [exType, setExType] = useState<'Online MCQ' | 'Practical' | 'Written' | 'Viva'>('Online MCQ');
  const [exTotalMarks, setExTotalMarks] = useState('50');
  const [exPassMarks, setExPassMarks] = useState('25');
  const [exDuration, setExDuration] = useState('20');
  const [exDate, setExDate] = useState(new Date().toISOString().slice(0, 10));
  const [exStartAt, setExStartAt] = useState('');
  const [exEndAt, setExEndAt] = useState('');
  const [exStatus, setExStatus] = useState<'published' | 'draft'>('published');
  const [exIsEnabled, setExIsEnabled] = useState(true);
  const [exAllowReview, setExAllowReview] = useState(true);
  const [exShowCorrect, setExShowCorrect] = useState(true);
  const [exAutoPublishMcq, setExAutoPublishMcq] = useState(false);
  const [exTargetTraineeIds, setExTargetTraineeIds] = useState<number[]>([]);
  const [exSelectedBankIds, setExSelectedBankIds] = useState<number[]>([]);
  const [exInlineQuestions, setExInlineQuestions] = useState<ExamQuestionItem[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);

  // Inline quick-question draft inside Exam Builder (Written / Practical / Custom MCQ)
  const [inlineType, setInlineType] = useState<ExamQuestionType>('written');
  const [inlinePrompt, setInlinePrompt] = useState('');
  const [inlineMarks, setInlineMarks] = useState('10');
  const [inlineImageUrl, setInlineImageUrl] = useState('');
  const [inlineExplanation, setInlineExplanation] = useState('');

  // Question Bank State (create / edit)
  const [editingBankId, setEditingBankId] = useState<number | null>(null);
  const [qbCourseFilter, setQbCourseFilter] = useState('');
  const [qbCourseId, setQbCourseId] = useState(courses[0]?.id || 'basic-computer');
  const [qbType, setQbType] = useState<ExamQuestionType>('mcq');
  const [qbQuestion, setQbQuestion] = useState('');
  const [qbImageUrl, setQbImageUrl] = useState('');
  const [qbOptions, setQbOptions] = useState<string[]>(['', '', '', '']);
  const [qbOptionImages, setQbOptionImages] = useState<string[]>(['', '', '', '']);
  const [qbCorrectIdx, setQbCorrectIdx] = useState(0);
  const [qbMarks, setQbMarks] = useState('2');
  const [qbExplanation, setQbExplanation] = useState('');
  const [qbDifficulty, setQbDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [uploadingMediaTag, setUploadingMediaTag] = useState<string | null>(null);

  const uniqueTrainees = useMemo(() => {
    const map = new Map<number, { userId: number; name: string; code: string; batch: string }>();
    for (const enr of enrollments) {
      const uid = Number(enr.student_user_id);
      if (Number.isInteger(uid) && uid > 0 && !map.has(uid)) {
        map.set(uid, {
          userId: uid,
          name: String(enr.student_name || ''),
          code: String(enr.student_id_code || ''),
          batch: String(enr.batch_code || ''),
        });
      }
    }
    return Array.from(map.values());
  }, [enrollments]);

  const combinedExamQuestions = useMemo<ExamQuestionItem[]>(() => {
    const fromBank = questionBank
      .filter((q) => exSelectedBankIds.includes(q.id))
      .map((q) => ({
        id: `qb-${q.id}`,
        questionType: q.questionType || 'mcq',
        question: q.question,
        imageUrl: q.imageUrl || '',
        options: q.options || [],
        optionImages: q.optionImages || [],
        correctIndex: q.correctIndex,
        marks: q.marks || 1,
        explanation: q.explanation || '',
        difficulty: q.difficulty,
      }));
    return [...fromBank, ...exInlineQuestions];
  }, [questionBank, exSelectedBankIds, exInlineQuestions]);

  const suggestedMarksSum = useMemo(
    () => Math.round(combinedExamQuestions.reduce((sum, q) => sum + (Number(q.marks) || 1), 0) * 100) / 100,
    [combinedExamQuestions],
  );

  const uploadExamImage = async (file: File, tag: string, onDone: (url: string) => void) => {
    try {
      setUploadingMediaTag(tag);
      const dataUrl = await readFileAsDataUrl(file);
      const res = await apiRequest<{ url: string }>('/api/exam-media/upload', {
        method: 'POST',
        token,
        body: { dataUrl },
      });
      onDone(res.url);
      onFlash('Question image uploaded.');
    } catch (err) {
      onError(err);
    } finally {
      setUploadingMediaTag(null);
    }
  };

  const resetExamBuilder = () => {
    setEditingExamId(null);
    setExTitle('');
    setExType('Online MCQ');
    setExTotalMarks('50');
    setExPassMarks('25');
    setExDuration('20');
    setExStartAt('');
    setExEndAt('');
    setExStatus('published');
    setExIsEnabled(true);
    setExAllowReview(true);
    setExShowCorrect(true);
    setExAutoPublishMcq(false);
    setExTargetTraineeIds([]);
    setExSelectedBankIds([]);
    setExInlineQuestions([]);
  };

  const loadExamIntoEditor = (ex: Record<string, unknown>) => {
    setEditingExamId(Number(ex.id));
    setExTitle(String(ex.title || ''));
    setExCourseId(String(ex.course_id || 'basic-computer'));
    setExBatchCode(String(ex.batch_code || 'BC-2605'));
    setExType((String(ex.exam_type || 'Online MCQ') as typeof exType));
    setExTotalMarks(String(ex.total_marks || 50));
    setExPassMarks(String(ex.pass_marks || 25));
    setExDuration(String(ex.duration_minutes || 30));
    setExDate(String(ex.exam_date || new Date().toISOString().slice(0, 10)));
    setExStartAt(String(ex.start_at || ''));
    setExEndAt(String(ex.end_at || ''));
    setExStatus(ex.status === 'draft' ? 'draft' : 'published');
    setExIsEnabled(Number(ex.is_enabled ?? 1) === 1);
    setExAllowReview(Number(ex.allow_answer_review ?? 1) === 1);
    setExShowCorrect(Number(ex.show_correct_answers ?? 1) === 1);
    setExAutoPublishMcq(Number(ex.auto_publish_mcq ?? 0) === 1);
    setExTargetTraineeIds(
      Array.isArray(ex.target_trainee_ids)
        ? (ex.target_trainee_ids as number[])
        : [],
    );
    const qs = Array.isArray(ex.questions) ? (ex.questions as ExamQuestionItem[]) : [];
    setExSelectedBankIds([]);
    setExInlineQuestions(qs);
  };

  const resetQuestionForm = () => {
    setEditingBankId(null);
    setQbType('mcq');
    setQbQuestion('');
    setQbImageUrl('');
    setQbOptions(['', '', '', '']);
    setQbOptionImages(['', '', '', '']);
    setQbCorrectIdx(0);
    setQbMarks('2');
    setQbExplanation('');
    setQbDifficulty('Medium');
  };

  const startEditBankQuestion = (qb: QuestionBankItem) => {
    setEditingBankId(qb.id);
    setQbCourseId(qb.courseId);
    setQbType(qb.questionType || 'mcq');
    setQbQuestion(qb.question);
    setQbImageUrl(qb.imageUrl || '');
    const paddedOpts = [0, 1, 2, 3].map((idx) => qb.options[idx] || '');
    const paddedImgs = [0, 1, 2, 3].map((idx) => (qb.optionImages && qb.optionImages[idx]) || '');
    setQbOptions(paddedOpts);
    setQbOptionImages(paddedImgs);
    setQbCorrectIdx(qb.correctIndex >= 0 ? qb.correctIndex : 0);
    setQbMarks(String(qb.marks || 1));
    setQbExplanation(qb.explanation || '');
    setQbDifficulty(qb.difficulty || 'Medium');
  };

  const filteredBank = useMemo(() => {
    if (!qbCourseFilter) return questionBank;
    return questionBank.filter((q) => q.courseId === qbCourseFilter);
  }, [questionBank, qbCourseFilter]);

  return (
    <div className="space-y-6">
      {/* Exam Builder Card */}
      <form
        onSubmit={async (e: FormEvent) => {
          e.preventDefault();
          try {
            const payload = {
              title: exTitle,
              courseId: exCourseId,
              batchCode: exBatchCode,
              examType: exType,
              totalMarks: Number(exTotalMarks),
              passMarks: Number(exPassMarks),
              durationMinutes: Number(exDuration),
              examDate: exDate,
              startAt: exStartAt,
              endAt: exEndAt,
              targetTraineeIds: exTargetTraineeIds,
              isEnabled: exIsEnabled,
              allowAnswerReview: exAllowReview,
              showCorrectAnswers: exShowCorrect,
              autoPublishMcq: exAutoPublishMcq,
              status: exStatus,
              questions: combinedExamQuestions,
            };

            if (editingExamId) {
              await apiRequest(`/api/exams/${editingExamId}`, {
                method: 'PUT',
                token,
                body: payload,
              });
              onFlash('Exam updated cleanly.');
            } else {
              await apiRequest('/api/exams', {
                method: 'POST',
                token,
                body: payload,
              });
              onFlash('Exam created and saved to database.');
            }
            resetExamBuilder();
            onRefresh();
          } catch (err) {
            onError(err);
          }
        }}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#0B2447] dark:text-white">
              {editingExamId ? `Edit Exam #${editingExamId}` : 'Exam Builder (Timed MCQ / Image / Written / Practical)'}
            </h2>
            <p className="text-xs text-slate-500">
              Trainees never receive answer keys before authorized submission · Schedule &amp; target controls enforced server-side
            </p>
          </div>
          <div className="flex items-center gap-2">
            {combinedExamQuestions.length > 0 && (
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-sky-300 dark:border-sky-800 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40 cursor-pointer whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview Exam ({combinedExamQuestions.length}Q)</span>
              </button>
            )}
            {editingExamId && (
              <button
                type="button"
                onClick={resetExamBuilder}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel Edit</span>
              </button>
            )}
          </div>
        </div>

        {/* Core Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Exam Title</label>
            <input
              required
              placeholder="e.g. MS Excel Final Assessment & Practical Test"
              value={exTitle}
              onChange={(e) => setExTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Exam Mode</label>
            <select
              value={exType}
              onChange={(e) => setExType(e.target.value as typeof exType)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="Online MCQ">Online Assessment (MCQ / Mixed)</option>
              <option value="Written">Written Examination</option>
              <option value="Practical">Practical Examination</option>
              <option value="Viva">Viva</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Course</label>
            <select
              value={exCourseId}
              onChange={(e) => setExCourseId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title.en}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Batch Code</label>
            <input
              required
              value={exBatchCode}
              onChange={(e) => setExBatchCode(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Total Marks / Pass Marks</label>
            <div className="flex gap-1.5 items-center">
              <input
                type="number"
                min={1}
                step="0.5"
                required
                value={exTotalMarks}
                onChange={(e) => setExTotalMarks(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
              />
              <input
                type="number"
                min={0}
                step="0.5"
                required
                value={exPassMarks}
                onChange={(e) => setExPassMarks(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
              />
              {suggestedMarksSum > 0 && (
                <button
                  type="button"
                  title={`Use sum of selected question marks (${suggestedMarksSum})`}
                  onClick={() => setExTotalMarks(String(suggestedMarksSum))}
                  className="px-2 py-2 text-[11px] bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-300 dark:border-slate-700 shrink-0 cursor-pointer"
                >
                  Sum {suggestedMarksSum}
                </button>
              )}
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Duration (Minutes) &amp; Date</label>
            <div className="flex gap-1.5">
              <input
                type="number"
                min={1}
                max={240}
                required
                value={exDuration}
                onChange={(e) => setExDuration(e.target.value)}
                className="w-20 px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
              />
              <input
                type="date"
                required
                value={exDate}
                onChange={(e) => setExDate(e.target.value)}
                className="flex-1 px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Publish Status</label>
            <select
              value={exStatus}
              onChange={(e) => setExStatus(e.target.value as 'published' | 'draft')}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="published">Published</option>
              <option value="draft">Draft</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Window Start (Optional)</label>
            <input
              type="datetime-local"
              value={exStartAt}
              onChange={(e) => setExStartAt(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Window End (Optional)</label>
            <input
              type="datetime-local"
              value={exEndAt}
              onChange={(e) => setExEndAt(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="sm:col-span-2 flex flex-wrap items-center gap-4 pt-4">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={exIsEnabled}
                onChange={(e) => setExIsEnabled(e.target.checked)}
              />
              <span>Exam Enabled</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={exAllowReview}
                onChange={(e) => setExAllowReview(e.target.checked)}
              />
              <span>Allow Post-Submit Review</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={exShowCorrect}
                onChange={(e) => setExShowCorrect(e.target.checked)}
              />
              <span>Show Correct Answers</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={exAutoPublishMcq}
                onChange={(e) => setExAutoPublishMcq(e.target.checked)}
              />
              <span>Auto-Publish Objective Results</span>
            </label>
          </div>
        </div>

        {/* Optional Target Trainees Assignment */}
        {uniqueTrainees.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Assign Specific Trainees ({exTargetTraineeIds.length === 0 ? 'All Batch Trainees' : `${exTargetTraineeIds.length} Selected`})
              </span>
              {exTargetTraineeIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setExTargetTraineeIds([])}
                  className="text-sky-700 dark:text-sky-400 underline cursor-pointer"
                >
                  Clear (Allow All)
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto py-1">
              {uniqueTrainees.map((t) => {
                const selected = exTargetTraineeIds.includes(t.userId);
                return (
                  <label
                    key={t.userId}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] cursor-pointer ${
                      selected
                        ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-400 text-sky-900 dark:text-sky-200'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() =>
                        setExTargetTraineeIds((prev) =>
                          selected ? prev.filter((id) => id !== t.userId) : [...prev, t.userId],
                        )
                      }
                    />
                    <span>
                      {t.name} ({t.code})
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* Select Questions from Question Bank */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs space-y-2">
          <div className="font-semibold text-slate-700 dark:text-slate-300">
            Select Questions from Question Bank ({exSelectedBankIds.length} selected)
          </div>
          <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
            {questionBank
              .filter((q) => !q.isArchived)
              .map((qb) => {
                const checked = exSelectedBankIds.includes(qb.id);
                return (
                  <label
                    key={qb.id}
                    className="flex items-start gap-2 p-2 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setExSelectedBankIds((prev) =>
                          checked ? prev.filter((id) => id !== qb.id) : [...prev, qb.id],
                        )
                      }
                      className="mt-0.5"
                    />
                    <span className="flex-1 min-w-0">
                      <span className="font-mono text-sky-700 dark:text-sky-400">[{qb.courseId}]</span>{' '}
                      <span className="font-medium text-slate-500">
                        {QUESTION_TYPE_LABELS[qb.questionType || 'mcq']} · {qb.marks || 1}m ·
                      </span>{' '}
                      {qb.question}
                    </span>
                  </label>
                );
              })}
          </div>
        </div>

        {/* Add Inline Written / Practical Question to This Exam */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs space-y-2">
          <div className="font-semibold text-slate-700 dark:text-slate-300">
            Add Written / Practical Prompt Directly to Exam ({exInlineQuestions.length} attached)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
            <select
              value={inlineType}
              onChange={(e) => setInlineType(e.target.value as ExamQuestionType)}
              className="px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="written">Written Question</option>
              <option value="practical">Practical Task</option>
            </select>
            <input
              placeholder="Write question prompt or practical instruction..."
              value={inlinePrompt}
              onChange={(e) => setInlinePrompt(e.target.value)}
              className="sm:col-span-3 px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              type="number"
              min={0.5}
              step="0.5"
              value={inlineMarks}
              onChange={(e) => setInlineMarks(e.target.value)}
              placeholder="Marks"
              className="px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
            />
            <button
              type="button"
              onClick={() => {
                if (inlinePrompt.trim().length < 3) {
                  onError(new Error('Prompt must be at least 3 characters.'));
                  return;
                }
                setExInlineQuestions((prev) => [
                  ...prev,
                  {
                    id: `inline-${Date.now()}-${prev.length + 1}`,
                    questionType: inlineType,
                    question: inlinePrompt.trim(),
                    imageUrl: inlineImageUrl,
                    options: [],
                    optionImages: [],
                    correctIndex: -1,
                    marks: Math.max(0.5, Number(inlineMarks) || 5),
                    explanation: inlineExplanation.trim(),
                    difficulty: 'Medium',
                  },
                ]);
                setInlinePrompt('');
                setInlineImageUrl('');
                setInlineExplanation('');
              }}
              className="inline-flex items-center justify-center gap-1 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Attach</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
              <ImagePlus className="w-3.5 h-3.5 text-sky-600" />
              <span>{uploadingMediaTag === 'inline' ? 'Uploading...' : 'Attach Prompt Diagram (PNG/JPG)'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void uploadExamImage(file, 'inline', setInlineImageUrl);
                }}
              />
            </label>
            {inlineImageUrl && (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                Image attached
                <button type="button" onClick={() => setInlineImageUrl('')} className="text-red-600 underline cursor-pointer">
                  Remove
                </button>
              </span>
            )}
            <input
              placeholder="Grading rubric / expected answer notes (optional)"
              value={inlineExplanation}
              onChange={(e) => setInlineExplanation(e.target.value)}
              className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          {exInlineQuestions.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {exInlineQuestions.map((iq, idx) => (
                <div
                  key={iq.id}
                  className="flex items-center justify-between gap-2 p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                >
                  <span className="truncate">
                    <strong>#{idx + 1} [{QUESTION_TYPE_LABELS[iq.questionType]}]</strong> {iq.question} ({iq.marks}m)
                  </span>
                  <button
                    type="button"
                    onClick={() => setExInlineQuestions((prev) => prev.filter((x) => x.id !== iq.id))}
                    className="text-red-600 hover:underline shrink-0 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
          >
            {editingExamId ? 'Save Exam Updates' : 'Create & Save Exam'}
          </button>
          {exams.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
              <span>Quick Load to Edit:</span>
              {exams.slice(0, 4).map((ex) => (
                <button
                  key={String(ex.id)}
                  type="button"
                  onClick={() => loadExamIntoEditor(ex)}
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  #{String(ex.id)} {String(ex.title).slice(0, 22)}
                </button>
              ))}
            </div>
          )}
        </div>
      </form>

      {/* Question Bank Manager */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[#0B2447] dark:text-white">
            Question Bank ({filteredBank.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={qbCourseFilter}
              onChange={(e) => setQbCourseFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">All Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={includeArchivedBank}
                onChange={(e) => onToggleArchivedBank(e.target.checked)}
              />
              <span>Show Archived</span>
            </label>
          </div>
        </div>

        <form
          onSubmit={async (e: FormEvent) => {
            e.preventDefault();
            try {
              const payload = {
                courseId: qbCourseId,
                questionType: qbType,
                question: qbQuestion,
                imageUrl: qbImageUrl,
                options: qbType === 'written' || qbType === 'practical' ? [] : qbOptions,
                optionImages: qbType === 'written' || qbType === 'practical' ? [] : qbOptionImages,
                correctIndex: qbType === 'written' || qbType === 'practical' ? -1 : qbCorrectIdx,
                marks: Math.max(0.5, Number(qbMarks) || 1),
                explanation: qbExplanation,
                difficulty: qbDifficulty,
              };

              if (editingBankId) {
                await apiRequest(`/api/question-bank/${editingBankId}`, {
                  method: 'PUT',
                  token,
                  body: payload,
                });
                onFlash('Question updated.');
              } else {
                await apiRequest('/api/question-bank', {
                  method: 'POST',
                  token,
                  body: payload,
                });
                onFlash('Question added to Question Bank.');
              }
              resetQuestionForm();
              onRefresh();
            } catch (err) {
              onError(err);
            }
          }}
          className="space-y-3 text-xs border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 bg-slate-50/70 dark:bg-slate-950/50"
        >
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
            <select
              value={qbCourseId}
              onChange={(e) => setQbCourseId(e.target.value)}
              className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </select>
            <select
              value={qbType}
              onChange={(e) => setQbType(e.target.value as ExamQuestionType)}
              className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="mcq">MCQ</option>
              <option value="image_mcq">Image-Based MCQ</option>
              <option value="written">Written Question</option>
              <option value="practical">Practical Task</option>
            </select>
            <input
              required
              placeholder="Question prompt (Bengali or English)..."
              value={qbQuestion}
              onChange={(e) => setQbQuestion(e.target.value)}
              className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              type="number"
              min={0.5}
              step="0.5"
              value={qbMarks}
              onChange={(e) => setQbMarks(e.target.value)}
              placeholder="Marks"
              className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
            />
            <select
              value={qbDifficulty}
              onChange={(e) => setQbDifficulty(e.target.value as typeof qbDifficulty)}
              className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </div>

          {/* Question Image Upload */}
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer hover:bg-slate-50">
              <ImagePlus className="w-3.5 h-3.5 text-sky-600" />
              <span>{uploadingMediaTag === 'qb-main' ? 'Uploading...' : 'Upload Question Image'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void uploadExamImage(file, 'qb-main', setQbImageUrl);
                }}
              />
            </label>
            {qbImageUrl && (
              <div className="inline-flex items-center gap-2">
                <img
                  src={qbImageUrl}
                  alt="Question preview"
                  referrerPolicy="no-referrer"
                  className="h-10 w-16 object-cover rounded border border-slate-300"
                />
                <button
                  type="button"
                  onClick={() => setQbImageUrl('')}
                  className="text-red-600 hover:underline cursor-pointer"
                >
                  Remove Image
                </button>
              </div>
            )}
          </div>

          {(qbType === 'mcq' || qbType === 'image_mcq') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="flex flex-col gap-1.5 p-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="qb-correct"
                      checked={qbCorrectIdx === idx}
                      onChange={() => setQbCorrectIdx(idx)}
                      title="Mark as correct option"
                    />
                    <input
                      required={idx < 2}
                      placeholder={`Option ${String.fromCharCode(65 + idx)} text`}
                      value={qbOptions[idx] || ''}
                      onChange={(e) =>
                        setQbOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                      }
                      className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 pl-5">
                    <label className="inline-flex items-center gap-1 text-[11px] text-sky-700 dark:text-sky-400 cursor-pointer">
                      <ImagePlus className="w-3 h-3" />
                      <span>
                        {uploadingMediaTag === `opt-${idx}` ? 'Uploading...' : 'Option Image'}
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            void uploadExamImage(file, `opt-${idx}`, (url) =>
                              setQbOptionImages((prev) => prev.map((v, i) => (i === idx ? url : v))),
                            );
                          }
                        }}
                      />
                    </label>
                    {qbOptionImages[idx] && (
                      <div className="inline-flex items-center gap-1.5">
                        <img
                          src={qbOptionImages[idx]}
                          alt={`Option ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="h-7 w-10 object-cover rounded border border-slate-300"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setQbOptionImages((prev) => prev.map((v, i) => (i === idx ? '' : v)))
                          }
                          className="text-[11px] text-red-600 cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <input
              placeholder="Answer explanation / grading hint (shown after authorized review)..."
              value={qbExplanation}
              onChange={(e) => setQbExplanation(e.target.value)}
              className="flex-1 min-w-[220px] px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <button
              type="submit"
              className="px-4 py-2 bg-[#0B2447] hover:bg-sky-700 text-white font-semibold rounded-lg cursor-pointer"
            >
              {editingBankId ? 'Update Question' : '+ Add Question'}
            </button>
            {editingBankId && (
              <button
                type="button"
                onClick={resetQuestionForm}
                className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-64 overflow-y-auto">
          {filteredBank.map((qb) => (
            <div key={qb.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {qb.imageUrl && (
                  <img
                    src={qb.imageUrl}
                    alt="Question diagram"
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 object-cover rounded border border-slate-200 shrink-0"
                  />
                )}
                <div className="min-w-0 break-words">
                  <span className="font-mono text-sky-700 dark:text-sky-400">[{qb.courseId}]</span>{' '}
                  <span className="text-slate-500">
                    {QUESTION_TYPE_LABELS[qb.questionType || 'mcq']} · {qb.marks || 1}m · {qb.difficulty}
                  </span>{' '}
                  {qb.isArchived && <span className="text-amber-700 font-semibold">[Archived] </span>}
                  <strong className="text-slate-900 dark:text-slate-100">{qb.question}</strong>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => startEditBankQuestion(qb)}
                  className="inline-flex items-center gap-1 px-2 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiRequest(`/api/question-bank/${qb.id}/archive`, {
                        method: 'PUT',
                        token,
                        body: { isArchived: !qb.isArchived },
                      });
                      onFlash(qb.isArchived ? 'Question restored.' : 'Question archived.');
                      onRefresh();
                    } catch (err) {
                      onError(err);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 border border-amber-300 text-amber-800 dark:text-amber-300 rounded cursor-pointer"
                >
                  {qb.isArchived ? <RotateCcw className="w-3 h-3" /> : <Archive className="w-3 h-3" />}
                  <span>{qb.isArchived ? 'Restore' : 'Archive'}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiRequest(`/api/question-bank/${qb.id}`, { method: 'DELETE', token });
                      onFlash('Question deleted permanently.');
                      onRefresh();
                    } catch (err) {
                      onError(err);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 border border-red-300 text-red-700 rounded cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Exam Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0B2447] dark:text-white">
                  Trainee Preview: {exTitle || 'Untitled Examination'}
                </h3>
                <p className="text-xs text-slate-500">
                  {exType} · {combinedExamQuestions.length} Questions · Total {exTotalMarks} Marks · Duration {exDuration} mins
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-sky-700 dark:text-sky-400">
                  <Clock className="w-4 h-4" />
                  {String(Number(exDuration) || 20).padStart(2, '0')}:00
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-5 overflow-y-auto space-y-5 text-sm">
              {combinedExamQuestions.map((q, idx) => (
                <div key={q.id} className="pb-4 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      Question {idx + 1} · {QUESTION_TYPE_LABELS[q.questionType]}
                    </span>
                    <span className="tabular-nums font-semibold">{q.marks} Marks</span>
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{q.question}</div>
                  {q.imageUrl && (
                    <img
                      src={q.imageUrl}
                      alt={`Question ${idx + 1} visual`}
                      referrerPolicy="no-referrer"
                      className="max-h-56 rounded-lg border border-slate-200 dark:border-slate-700 object-contain"
                    />
                  )}
                  {q.questionType === 'written' || q.questionType === 'practical' ? (
                    <textarea
                      disabled
                      rows={3}
                      placeholder="Trainee written/practical response field..."
                      className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    />
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, oIdx) => (
                        <div
                          key={oIdx}
                          className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center gap-2 text-xs"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                          <div className="flex-1 space-y-1">
                            <span>{opt}</span>
                            {q.optionImages?.[oIdx] && (
                              <img
                                src={q.optionImages[oIdx]}
                                alt={`Option ${oIdx + 1}`}
                                referrerPolicy="no-referrer"
                                className="max-h-24 rounded border border-slate-200 object-contain"
                              />
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
