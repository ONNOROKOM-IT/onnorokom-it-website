import React, { useState } from 'react';
import { CheckCircle2, Download, HelpCircle, MessageSquare, X, XCircle } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { downloadExamResultPdf } from '../lib/credentialPdf';
import type { CourseItem, ExamResultReviewPayload } from '../types/onnorokom';

interface ExamResultReviewModalProps {
  token: string;
  review: ExamResultReviewPayload;
  canGrade: boolean;
  isAdmin: boolean;
  courses: CourseItem[];
  onClose: () => void;
  onUpdated: (updated: ExamResultReviewPayload) => void;
  onFlash: (msg: string) => void;
  onError: (err: unknown) => void;
}

export const ExamResultReviewModal: React.FC<ExamResultReviewModalProps> = ({
  token,
  review,
  canGrade,
  isAdmin,
  courses,
  onClose,
  onUpdated,
  onFlash,
  onError,
}) => {
  const [questionEdits, setQuestionEdits] = useState<
    Record<string, { marksAwarded: string; feedback: string }>
  >(() => {
    const map: Record<string, { marksAwarded: string; feedback: string }> = {};
    for (const item of review.breakdown) {
      map[item.questionId] = {
        marksAwarded: String(item.marksAwarded ?? 0),
        feedback: item.feedback || '',
      };
    }
    return map;
  });

  const [teacherFeedback, setTeacherFeedback] = useState(review.teacherFeedback || '');
  const [reviewReleased, setReviewReleased] = useState(review.reviewReleased);
  const [savingGrades, setSavingGrades] = useState(false);

  const handleSaveManualGrading = async (approveNow?: boolean) => {
    setSavingGrades(true);
    try {
      const questionGrades: Record<string, { marksAwarded: number; feedback: string }> = {};
      for (const item of review.breakdown) {
        const edit = questionEdits[item.questionId];
        if (edit) {
          questionGrades[item.questionId] = {
            marksAwarded: Number(edit.marksAwarded || 0),
            feedback: edit.feedback,
          };
        }
      }
      const res = await apiRequest<{ review: ExamResultReviewPayload }>(
        `/api/exam-results/${review.resultId}/grade`,
        {
          method: 'PUT',
          token,
          body: {
            questionGrades,
            teacherFeedback,
            reviewReleased,
            ...(isAdmin && approveNow !== undefined ? { approveNow } : {}),
          },
        },
      );
      onFlash('Written grading and feedback saved.');
      onUpdated(res.review);
    } catch (err) {
      onError(err);
    } finally {
      setSavingGrades(false);
    }
  };

  const courseTitle =
    courses.find((c) => c.id === review.courseId)?.title.en || review.courseId || 'IT Training';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#0B2447] dark:text-white">
              Answer Review &amp; Marks Sheet · {review.examTitle}
            </h3>
            <p className="text-xs text-slate-500">
              {review.studentName} · {courseTitle} ({review.batchCode}) ·{' '}
              {review.submissionMode === 'auto_timeout'
                ? 'Auto-Submitted on Expiry'
                : review.submissionMode === 'teacher_graded'
                  ? 'Instructor Evaluated'
                  : 'Submitted Manually'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                void downloadExamResultPdf({
                  examId: review.examId,
                  examTitle: review.examTitle,
                  examType: review.examType,
                  courseTitle,
                  batchCode: review.batchCode,
                  studentName: review.studentName,
                  marksObtained: review.marksObtained,
                  totalMarks: review.totalMarks,
                  passMarks: review.passMarks,
                  grade: review.grade,
                  passed: review.passed,
                  approvedByAdmin: review.approvedByAdmin,
                  submittedAt: String(review.submittedAt || '').slice(0, 10),
                  breakdownSummary: {
                    correctCount: review.summary.correctCount,
                    incorrectCount: review.summary.incorrectCount,
                    unansweredCount: review.summary.unansweredCount,
                    teacherFeedback: review.teacherFeedback,
                  },
                }).catch(onError)
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Result PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          {/* Score & Breakdown Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-center">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-base font-bold tabular-nums text-[#0B2447] dark:text-white">
                {review.marksObtained} / {review.totalMarks}
              </div>
              <div className="text-slate-500">Obtained Marks</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div
                className={`text-base font-bold ${
                  review.passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'
                }`}
              >
                {review.grade} · {review.passed ? 'PASSED' : 'FAILED'}
              </div>
              <div className="text-slate-500">Pass Mark: {review.passMarks}</div>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
              <div className="text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                {review.summary.correctCount}
              </div>
              <div className="text-slate-600 dark:text-slate-400">Correct</div>
            </div>
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800">
              <div className="text-base font-bold tabular-nums text-red-700 dark:text-red-300">
                {review.summary.incorrectCount}
              </div>
              <div className="text-slate-600 dark:text-slate-400">Incorrect</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-base font-bold tabular-nums text-slate-700 dark:text-slate-300">
                {review.summary.unansweredCount}
              </div>
              <div className="text-slate-500">Unanswered</div>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
              <div className="text-base font-bold tabular-nums text-amber-800 dark:text-amber-300">
                {review.gradingStatus === 'pending_manual_review' ? 'Pending' : 'Complete'}
              </div>
              <div className="text-slate-600 dark:text-slate-400">Grading Status</div>
            </div>
          </div>

          {/* Timestamps & Overall Feedback */}
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 border-b border-slate-100 dark:border-slate-800 pb-3">
            {review.startedAt && <span>Started: {review.startedAt.replace('T', ' ').slice(0, 19)}</span>}
            {review.endedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span>Deadline: {review.endedAt.replace('T', ' ').slice(0, 19)}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>Submitted: {review.submittedAt.replace('T', ' ').slice(0, 19)}</span>
          </div>

          {review.teacherFeedback && !canGrade && (
            <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-slate-800 dark:text-slate-200">
              <strong>Instructor Feedback:</strong> {review.teacherFeedback}
            </div>
          )}

          {!review.reviewAllowed ? (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-slate-500">
              Detailed question-by-question answer review is disabled by the administrator for this examination.
            </div>
          ) : (
            <div className="space-y-3">
              {review.breakdown.map((item, idx) => {
                const edit = questionEdits[item.questionId] || {
                  marksAwarded: String(item.marksAwarded),
                  feedback: item.feedback || '',
                };
                return (
                  <div
                    key={item.questionId || idx}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5 bg-white dark:bg-slate-950"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white">
                        {item.isCorrect === true ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : item.isCorrect === false ? (
                          <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                        ) : (
                          <HelpCircle className="w-4 h-4 text-amber-600 shrink-0" />
                        )}
                        <span>
                          {idx + 1}. {item.question}
                        </span>
                      </div>
                      <span className="tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                        {item.marksAwarded} / {item.maxMarks} Marks
                      </span>
                    </div>

                    {item.imageUrl && (
                      <img
                        src={item.imageUrl}
                        alt={`Question ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="max-h-40 rounded border border-slate-200 dark:border-slate-800 object-contain"
                      />
                    )}

                    {item.questionType === 'written' || item.questionType === 'practical' ? (
                      <div className="space-y-2">
                        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 whitespace-pre-wrap">
                          <span className="text-[11px] font-semibold text-slate-500 block mb-1">
                            Trainee Response:
                          </span>
                          {item.writtenAnswer?.trim() ? item.writtenAnswer : '(No response submitted)'}
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {item.options.map((opt, oIdx) => {
                          const isChosen = item.selectedIndex === oIdx;
                          const isAnswer =
                            review.showCorrectAnswers &&
                            item.correctIndex !== null &&
                            item.correctIndex !== undefined &&
                            item.correctIndex === oIdx;
                          return (
                            <div
                              key={oIdx}
                              className={`p-2 rounded-lg border flex items-center justify-between gap-2 ${
                                isAnswer
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-900 dark:text-emerald-200'
                                  : isChosen && item.isCorrect === false
                                    ? 'bg-red-50 dark:bg-red-950/40 border-red-400 text-red-900 dark:text-red-200'
                                    : isChosen
                                      ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-400'
                                      : 'border-slate-200 dark:border-slate-800'
                              }`}
                            >
                              <span>
                                <strong>{String.fromCharCode(65 + oIdx)}.</strong> {opt}
                              </span>
                              <span className="text-[10px] font-semibold shrink-0">
                                {isChosen && isAnswer
                                  ? 'Your Answer (Correct)'
                                  : isChosen
                                    ? 'Your Choice'
                                    : isAnswer
                                      ? 'Correct Answer'
                                      : ''}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {review.showCorrectAnswers && item.explanation && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 px-3 py-2 rounded-lg">
                        <strong>Explanation:</strong> {item.explanation}
                      </div>
                    )}

                    {item.feedback && !canGrade && (
                      <div className="text-[11px] text-sky-700 dark:text-sky-300 inline-flex items-center gap-1">
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Feedback: {item.feedback}</span>
                      </div>
                    )}

                    {/* Manual Grading Controls for Admin & Teacher */}
                    {canGrade && (
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div>
                          <label className="block text-[11px] font-medium mb-0.5">
                            Award Marks (0–{item.maxMarks})
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={item.maxMarks}
                            step="0.5"
                            value={edit.marksAwarded}
                            onChange={(e) =>
                              setQuestionEdits((prev) => ({
                                ...prev,
                                [item.questionId]: { ...edit, marksAwarded: e.target.value },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-medium mb-0.5">
                            Question Feedback
                          </label>
                          <input
                            placeholder="Optional remarks for this answer..."
                            value={edit.feedback}
                            onChange={(e) =>
                              setQuestionEdits((prev) => ({
                                ...prev,
                                [item.questionId]: { ...edit, feedback: e.target.value },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Teacher / Admin Overall Grading & Visibility Bar */}
          {canGrade && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3">
              <div>
                <label className="block font-semibold mb-1">Overall Examiner Feedback</label>
                <textarea
                  rows={2}
                  value={teacherFeedback}
                  onChange={(e) => setTeacherFeedback(e.target.value)}
                  placeholder="Write overall assessment comments for the trainee..."
                  className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={reviewReleased}
                    onChange={(e) => setReviewReleased(e.target.checked)}
                  />
                  <span>Publish Result &amp; Review to Trainee (uncheck to withhold)</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingGrades}
                    onClick={() => void handleSaveManualGrading()}
                    className="px-4 py-2 font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
                  >
                    {savingGrades ? 'Saving...' : 'Save Evaluation'}
                  </button>
                  {isAdmin && !review.approvedByAdmin && (
                    <button
                      type="button"
                      disabled={savingGrades}
                      onClick={() => void handleSaveManualGrading(true)}
                      className="px-4 py-2 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                    >
                      Save &amp; Official Approve
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
