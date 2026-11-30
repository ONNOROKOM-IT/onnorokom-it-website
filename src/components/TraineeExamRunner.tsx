import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { ExamAttemptState, ExamQuestionItem } from '../types/onnorokom';

interface TraineeExamRunnerProps {
  token: string;
  userId: number;
  exam: {
    id: number;
    title: string;
    exam_type: string;
    total_marks: number;
    pass_marks: number;
    duration_minutes: number;
    questions: ExamQuestionItem[];
  };
  initialAttempt: ExamAttemptState;
  onClose: () => void;
  onSubmitted: (payload: {
    resultId?: number;
    marksObtained: number;
    grade: string;
    passed: boolean;
    submissionMode: string;
  }) => void;
  onFlash: (msg: string) => void;
  onError: (err: unknown) => void;
}

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const TraineeExamRunner: React.FC<TraineeExamRunnerProps> = ({
  token,
  userId,
  exam,
  initialAttempt,
  onClose,
  onSubmitted,
  onFlash,
  onError,
}) => {
  const draftStorageKey = `onnorokom_exam_draft_${userId}_${exam.id}`;

  const [answers, setAnswers] = useState<
    Record<string, { selectedIndex?: number; writtenAnswer?: string }>
  >(() => {
    try {
      const localRaw = sessionStorage.getItem(draftStorageKey);
      if (localRaw) {
        const localParsed = JSON.parse(localRaw) as Record<
          string,
          { selectedIndex?: number; writtenAnswer?: string }
        >;
        return { ...(initialAttempt.draftAnswers || {}), ...localParsed };
      }
    } catch {
      // ignore storage issues
    }
    return initialAttempt.draftAnswers || {};
  });

  const [markedReview, setMarkedReview] = useState<string[]>(initialAttempt.markedReview || []);
  const [currentIdx, setCurrentIdx] = useState<number>(
    Math.min(
      Math.max(0, initialAttempt.currentQuestionIndex || 0),
      Math.max(0, exam.questions.length - 1),
    ),
  );
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'offline'>('saved');
  const [lastSavedText, setLastSavedText] = useState<string>(initialAttempt.lastSavedAt || '');
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Accurate clock-skew compensated deadline
  const serverDeltaMsRef = useRef<number>(
    Number.isFinite(Date.parse(initialAttempt.serverNow))
      ? Date.parse(initialAttempt.serverNow) - Date.now()
      : 0,
  );
  const expiresMs = Date.parse(initialAttempt.expiresAt);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    Math.max(0, Math.ceil((expiresMs - (Date.now() + serverDeltaMsRef.current)) / 1000)),
  );

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const markedRef = useRef(markedReview);
  markedRef.current = markedReview;
  const currentIdxRef = useRef(currentIdx);
  currentIdxRef.current = currentIdx;
  const submittedOnceRef = useRef(false);

  const questions = exam.questions || [];
  const currentQ = questions[currentIdx];

  const isQuestionAnswered = useCallback(
    (q: ExamQuestionItem) => {
      const entry = answers[q.id];
      if (!entry) return false;
      if (q.questionType === 'written' || q.questionType === 'practical') {
        return Boolean(entry.writtenAnswer && entry.writtenAnswer.trim().length > 0);
      }
      return entry.selectedIndex !== undefined && entry.selectedIndex >= 0;
    },
    [answers],
  );

  const answeredCount = useMemo(
    () => questions.filter((q) => isQuestionAnswered(q)).length,
    [questions, isQuestionAnswered],
  );
  const unansweredCount = Math.max(0, questions.length - answeredCount);

  const handleFinalSubmit = useCallback(
    async (mode: 'manual' | 'auto_timeout') => {
      if (submittedOnceRef.current) return;
      submittedOnceRef.current = true;
      setSubmitting(true);
      try {
        const res = await apiRequest<{
          resultId?: number;
          marksObtained: number;
          grade: string;
          passed: boolean;
          submissionMode: string;
        }>(`/api/exams/${exam.id}/submit`, {
          method: 'POST',
          token,
          body: {
            answers: answersRef.current,
            markedReview: markedRef.current,
            submissionMode: mode,
          },
        });
        try {
          sessionStorage.removeItem(draftStorageKey);
        } catch {
          // ignore
        }
        onFlash(
          mode === 'auto_timeout'
            ? `Time expired — exam auto-submitted cleanly (${res.marksObtained} marks, Grade ${res.grade}).`
            : `Exam submitted (${res.marksObtained} marks, Grade ${res.grade}).`,
        );
        onSubmitted(res);
      } catch (err) {
        submittedOnceRef.current = false;
        onError(err);
      } finally {
        setSubmitting(false);
        setConfirmSubmitOpen(false);
      }
    },
    [draftStorageKey, exam.id, onError, onFlash, onSubmitted, token],
  );

  // Sync draft to sessionStorage immediately
  useEffect(() => {
    try {
      sessionStorage.setItem(draftStorageKey, JSON.stringify(answers));
    } catch {
      // ignore storage quota
    }
  }, [answers, draftStorageKey]);

  // Debounced auto-save to backend
  const syncAttemptToServer = useCallback(async () => {
    if (submittedOnceRef.current) return;
    setSaveState('saving');
    try {
      const res = await apiRequest<{
        ok: boolean;
        expired?: boolean;
        autoSubmitted?: boolean;
        result?: {
          resultId?: number;
          marksObtained: number;
          grade: string;
          passed: boolean;
          submissionMode: string;
        };
        lastSavedAt?: string;
        remainingSeconds?: number;
      }>(`/api/exams/${exam.id}/attempt`, {
        method: 'PUT',
        token,
        body: {
          answers: answersRef.current,
          markedReview: markedRef.current,
          currentQuestionIndex: currentIdxRef.current,
        },
      });
      if (res.autoSubmitted && res.result) {
        submittedOnceRef.current = true;
        try {
          sessionStorage.removeItem(draftStorageKey);
        } catch {
          // ignore
        }
        onFlash('Time expired — saved answers were auto-submitted.');
        onSubmitted(res.result);
        return;
      }
      setSaveState('saved');
      if (res.lastSavedAt) setLastSavedText(res.lastSavedAt);
      if (typeof res.remainingSeconds === 'number') setRemainingSeconds(res.remainingSeconds);
    } catch {
      setSaveState('offline');
    }
  }, [draftStorageKey, exam.id, onFlash, onSubmitted, token]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void syncAttemptToServer();
    }, 900);
    return () => window.clearTimeout(t);
  }, [answers, markedReview, currentIdx, syncAttemptToServer]);

  // Periodic heartbeat save every 12s & reconnect flush
  useEffect(() => {
    const hb = window.setInterval(() => {
      void syncAttemptToServer();
    }, 12_000);
    const onOnline = () => void syncAttemptToServer();
    window.addEventListener('online', onOnline);
    return () => {
      window.clearInterval(hb);
      window.removeEventListener('online', onOnline);
    };
  }, [syncAttemptToServer]);

  // Live countdown ticker & automatic timeout submission
  useEffect(() => {
    const tick = () => {
      const approxServerNow = Date.now() + serverDeltaMsRef.current;
      const secs = Math.max(0, Math.ceil((expiresMs - approxServerNow) / 1000));
      setRemainingSeconds(secs);
      if (secs <= 0 && !submittedOnceRef.current) {
        void handleFinalSubmit('auto_timeout');
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [expiresMs, handleFinalSubmit]);

  const totalAllowedSeconds = Math.max(60, Number(exam.duration_minutes || 20) * 60);
  const lowTimeWarning = remainingSeconds > 0 && remainingSeconds <= Math.min(180, Math.round(totalAllowedSeconds * 0.25));
  const criticalTimeWarning = remainingSeconds > 0 && remainingSeconds <= 60;

  if (!currentQ) {
    return null;
  }

  const currentEntry = answers[currentQ.id] || {};
  const isMarked = markedReview.includes(currentQ.id);

  return (
    <div className="fixed inset-0 z-50 bg-slate-50 dark:bg-slate-950 flex flex-col overflow-hidden">
      {/* Top Assessment Header */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-sky-600 shrink-0" />
            <span>{exam.exam_type}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">Total {exam.total_marks} Marks</span>
            <span aria-hidden="true">·</span>
            <span>
              {saveState === 'saving'
                ? 'Auto-saving...'
                : saveState === 'offline'
                  ? 'Saved locally (reconnecting)'
                  : lastSavedText
                    ? 'All answers saved'
                    : 'Auto-save ready'}
            </span>
          </div>
          <h2 className="text-base sm:text-lg font-bold text-[#0B2447] dark:text-white truncate">
            {exam.title}
          </h2>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div
            role="timer"
            aria-live="polite"
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border font-mono text-sm sm:text-base font-bold tabular-nums ${
              criticalTimeWarning
                ? 'bg-red-50 dark:bg-red-950/60 border-red-400 text-red-700 dark:text-red-300'
                : lowTimeWarning
                  ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-400 text-amber-800 dark:text-amber-300'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-[#0B2447] dark:text-white'
            }`}
          >
            <Clock className="w-4 h-4 shrink-0" />
            <span>{formatCountdown(remainingSeconds)}</span>
            <span className="text-[11px] font-sans font-medium">
              {criticalTimeWarning ? 'FINAL MINUTE' : lowTimeWarning ? 'LOW TIME' : 'LEFT'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setConfirmSubmitOpen(true)}
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            <span>Submit Exam</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void syncAttemptToServer();
              onClose();
            }}
            title="Minimize runner (timer continues running on server)"
            className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Low-Time Warning Strip */}
      {lowTimeWarning && (
        <div className="bg-amber-50 dark:bg-amber-950/70 border-b border-amber-300 dark:border-amber-800 px-4 sm:px-6 py-2 flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200 shrink-0">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Warning: Less than {Math.ceil(remainingSeconds / 60)} minute(s) remaining. Your answers are auto-saved and will submit automatically when the timer reaches 00:00.
          </span>
        </div>
      )}

      {/* Main Two-Zone Responsive Assessment Workspace */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left / Primary Question Stage */}
          <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-[#0B2447] dark:text-sky-300 text-sm">
                  Question {currentIdx + 1} of {questions.length}
                </span>
                <span aria-hidden="true">·</span>
                <span className="uppercase">{currentQ.questionType.replace('_', ' ')}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums font-semibold">{currentQ.marks} Marks</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setMarkedReview((prev) =>
                    prev.includes(currentQ.id)
                      ? prev.filter((id) => id !== currentQ.id)
                      : [...prev, currentQ.id],
                  )
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                  isMarked
                    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 text-amber-800 dark:text-amber-200'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <BookmarkCheck className="w-3.5 h-3.5" />
                <span>{isMarked ? 'Marked for Review' : 'Mark for Review'}</span>
              </button>
            </div>

            <div className="space-y-4">
              <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-relaxed">
                {currentQ.question}
              </h3>

              {currentQ.imageUrl && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex justify-center">
                  <img
                    src={currentQ.imageUrl}
                    alt={`Illustration for question ${currentIdx + 1}`}
                    referrerPolicy="no-referrer"
                    className="max-h-72 rounded-lg object-contain"
                  />
                </div>
              )}

              {currentQ.questionType === 'written' || currentQ.questionType === 'practical' ? (
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    {currentQ.questionType === 'practical'
                      ? 'Write your practical solution steps, formulas, or submission notes:'
                      : 'Write your answer below (auto-saved continuously):'}
                  </label>
                  <textarea
                    rows={7}
                    value={currentEntry.writtenAnswer || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAnswers((prev) => ({
                        ...prev,
                        [currentQ.id]: { ...prev[currentQ.id], writtenAnswer: val },
                      }));
                    }}
                    placeholder="Type your detailed response here..."
                    className="w-full p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  <div className="text-[11px] text-slate-500 tabular-nums text-right">
                    {(currentEntry.writtenAnswer || '').length} characters
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3">
                  {currentQ.options.map((opt, oIdx) => {
                    const selected = currentEntry.selectedIndex === oIdx;
                    const optImg = currentQ.optionImages?.[oIdx];
                    return (
                      <button
                        key={oIdx}
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [currentQ.id]: { ...prev[currentQ.id], selectedIndex: oIdx },
                          }))
                        }
                        className={`w-full min-h-[46px] p-3.5 rounded-xl border text-left transition-colors flex items-start gap-3 cursor-pointer ${
                          selected
                            ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-600 text-[#0B2447] dark:text-sky-100'
                            : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-slate-400 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                            selected
                              ? 'bg-sky-600 border-sky-600 text-white'
                              : 'border-slate-300 dark:border-slate-700 text-slate-500'
                          }`}
                        >
                          {String.fromCharCode(65 + oIdx)}
                        </span>
                        <div className="flex-1 space-y-2 min-w-0">
                          <div className="text-sm font-medium break-words">{opt}</div>
                          {optImg && (
                            <img
                              src={optImg}
                              alt={`Option ${String.fromCharCode(65 + oIdx)}`}
                              referrerPolicy="no-referrer"
                              className="max-h-36 rounded-lg border border-slate-200 dark:border-slate-700 object-contain"
                            />
                          )}
                        </div>
                        {selected && (
                          <CheckCircle2 className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Navigation Footer */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
                >
                  <span>Next Question</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmSubmitOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Review &amp; Submit</span>
                </button>
              )}
            </div>
          </section>

          {/* Right Question Navigator & Progress Deck */}
          <aside className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[#0B2447] dark:text-white">Question Progress</span>
                <span className="tabular-nums text-sky-700 dark:text-sky-400">
                  {answeredCount} / {questions.length} Answered
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-sky-600 transition-all"
                  style={{
                    width: `${questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0}%`,
                  }}
                />
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 pt-1">
                <span>Answered: {answeredCount}</span>
                <span aria-hidden="true">·</span>
                <span>Unanswered: {unansweredCount}</span>
                <span aria-hidden="true">·</span>
                <span>Marked: {markedReview.length}</span>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const answered = isQuestionAnswered(q);
                const marked = markedReview.includes(q.id);
                const active = idx === currentIdx;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    aria-label={`Question ${idx + 1} ${answered ? 'Answered' : 'Unanswered'}${marked ? ' Marked for review' : ''}`}
                    className={`h-11 rounded-lg border text-xs font-bold tabular-nums flex flex-col items-center justify-center cursor-pointer ${
                      active
                        ? 'ring-2 ring-sky-600 border-sky-600 bg-sky-50 dark:bg-sky-950/50 text-[#0B2447] dark:text-white'
                        : marked
                          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 text-amber-800 dark:text-amber-200'
                          : answered
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-800 dark:text-emerald-200'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{idx + 1}</span>
                    <span className="text-[9px] font-normal leading-none">
                      {marked ? 'Mark' : answered ? 'Done' : 'Open'}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      </div>

      {/* Submit Confirmation Modal */}
      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#0B2447] dark:text-white">
              Submit Examination?
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Once submitted, duplicate attempts are locked. Please review your question summary below before confirming:
            </p>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                <div className="font-bold text-base tabular-nums text-emerald-700 dark:text-emerald-300">
                  {answeredCount}
                </div>
                <div className="text-slate-600 dark:text-slate-400">Answered</div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="font-bold text-base tabular-nums text-slate-800 dark:text-white">
                  {unansweredCount}
                </div>
                <div className="text-slate-600 dark:text-slate-400">Unanswered</div>
              </div>
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                <div className="font-bold text-base tabular-nums text-amber-800 dark:text-amber-300">
                  {markedReview.length}
                </div>
                <div className="text-slate-600 dark:text-slate-400">Marked</div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
              >
                Continue Exam
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleFinalSubmit('manual')}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
