import { useEffect, useState } from 'react';
import { CheckCircle2, Keyboard, MousePointerClick, RotateCcw } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { ExternalWebsiteLink, Language } from '../types/onnorokom';
import { ExternalLinksSection } from './ExternalLinksSection';

interface PracticeAppsProps {
  token: string;
  lang?: Language;
  externalLinks?: ExternalWebsiteLink[];
}

const TYPING_LESSONS = [
  {
    id: 'home-row',
    title: 'Lesson 01: Home Row Fundamentals (A S D F J K L)',
    text: 'asdf jkl; asdf jkl; dad sad lad fall ask all flask',
  },
  {
    id: 'office-words',
    title: 'Lesson 02: Office & Excel Vocabulary',
    text: 'onnorokom it computer training excel formula sheet report data',
  },
  {
    id: 'sentences',
    title: 'Lesson 03: Speed & Accuracy Sentence Drill',
    text: 'practice typing every day with accurate finger placement and focus',
  },
];

const KEYBOARD_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/'],
  [' '],
];

const FINGER_MAP: Record<string, string> = {
  q: 'Left Pinky',
  a: 'Left Pinky',
  z: 'Left Pinky',
  w: 'Left Ring',
  s: 'Left Ring',
  x: 'Left Ring',
  e: 'Left Middle',
  d: 'Left Middle',
  c: 'Left Middle',
  r: 'Left Index',
  t: 'Left Index',
  f: 'Left Index',
  g: 'Left Index',
  v: 'Left Index',
  b: 'Left Index',
  y: 'Right Index',
  u: 'Right Index',
  h: 'Right Index',
  j: 'Right Index',
  n: 'Right Index',
  m: 'Right Index',
  i: 'Right Middle',
  k: 'Right Middle',
  ',': 'Right Middle',
  o: 'Right Ring',
  l: 'Right Ring',
  '.': 'Right Ring',
  p: 'Right Pinky',
  ';': 'Right Pinky',
  '/': 'Right Pinky',
  ' ': 'Thumb (Spacebar)',
};

export function PracticeApps({ token, lang = 'en', externalLinks = [] }: PracticeAppsProps) {
  const isBn = lang === 'bn';
  const [activeTool, setActiveTool] = useState<'typing' | 'mouse'>('typing');
  const [logs, setLogs] = useState<
    { id: number; app_type: string; lesson_name: string; score_value: number; accuracy: number; mistakes: number; created_at: string }[]
  >([]);

  // Typing App State
  const [lessonIdx, setLessonIdx] = useState(0);
  const [cursor, setCursor] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [lastWrongKey, setLastWrongKey] = useState<string | null>(null);
  const [typingDone, setTypingDone] = useState(false);

  // Mouse App State
  const [mouseStage, setMouseStage] = useState<1 | 2 | 3 | 4>(1);
  const [mouseHits, setMouseHits] = useState(0);
  const [mouseMisses, setMouseMisses] = useState(0);
  const [dragSuccess, setDragSuccess] = useState(false);
  const [scrollDone, setScrollDone] = useState(false);

  const lesson = TYPING_LESSONS[lessonIdx];
  const targetChar = lesson.text[cursor] || '';

  const loadLogs = () => {
    apiRequest<{ logs: typeof logs }>('/api/lms/practice-logs', { token })
      .then((res) => setLogs(res.logs))
      .catch(() => {});
  };

  useEffect(() => {
    loadLogs();
  }, [token]);

  const resetTyping = (nextIdx = lessonIdx) => {
    setLessonIdx(nextIdx);
    setCursor(0);
    setMistakes(0);
    setStartedAt(null);
    setLastWrongKey(null);
    setTypingDone(false);
  };

  useEffect(() => {
    if (activeTool !== 'typing' || typingDone) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key.length !== 1) return;
      e.preventDefault();

      if (!startedAt) setStartedAt(Date.now());
      if (e.key === targetChar) {
        setLastWrongKey(null);
        const nextCursor = cursor + 1;
        if (nextCursor >= lesson.text.length) {
          setCursor(nextCursor);
          setTypingDone(true);
          const mins = Math.max(0.1, (Date.now() - (startedAt || Date.now())) / 60000);
          const wpm = Math.round(lesson.text.length / 5 / mins);
          const acc = Math.max(
            0,
            Math.round(((lesson.text.length - mistakes) / lesson.text.length) * 100),
          );
          apiRequest('/api/lms/practice-logs', {
            method: 'POST',
            token,
            body: {
              appType: 'typing',
              lessonName: lesson.title,
              scoreValue: wpm,
              accuracy: acc,
              mistakes,
            },
          })
            .then(loadLogs)
            .catch(() => {});
        } else {
          setCursor(nextCursor);
        }
      } else {
        setMistakes((m) => m + 1);
        setLastWrongKey(e.key);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTool, typingDone, cursor, targetChar, startedAt, mistakes, lesson, token]);

  const elapsedMins = startedAt ? Math.max(0.05, (Date.now() - startedAt) / 60000) : 0;
  const liveWpm = elapsedMins > 0 ? Math.round(cursor / 5 / elapsedMins) : 0;
  const liveAcc =
    cursor + mistakes > 0
      ? Math.max(0, Math.round((cursor / (cursor + mistakes)) * 100))
      : 100;

  const saveMouseStage = (stageLabel: string, score: number) => {
    const acc =
      mouseHits + mouseMisses > 0
        ? Math.round((mouseHits / (mouseHits + mouseMisses)) * 100)
        : 100;
    apiRequest('/api/lms/practice-logs', {
      method: 'POST',
      token,
      body: {
        appType: 'mouse',
        lessonName: stageLabel,
        scoreValue: score,
        accuracy: acc,
        mistakes: mouseMisses,
      },
    })
      .then(loadLogs)
      .catch(() => {});
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#0B2447] dark:text-white">
            {isBn ? 'ইন্টারেক্টিভ টাইপিং ও মাউস প্র্যাকটিস ল্যাব' : 'Interactive Typing & Mouse Lab'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isBn
              ? 'আঙুলের নির্দেশনাসহ কী-বোর্ড টাইপিং স্পিড অথবা মাউস প্রিসিশন অনুশীলন করুন।'
              : 'Practice keyboard speed with finger guides or master cursor precision stages.'}
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTool('typing')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md cursor-pointer ${
              activeTool === 'typing'
                ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Keyboard className="w-4 h-4" />
            <span>{isBn ? 'টাইপিং প্র্যাকটিস' : 'Typing Practice'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTool('mouse')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md cursor-pointer ${
              activeTool === 'mouse'
                ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <MousePointerClick className="w-4 h-4" />
            <span>{isBn ? 'মাউস প্র্যাকটিস' : 'Mouse Practice'}</span>
          </button>
        </div>
      </div>

      <ExternalLinksSection
        links={externalLinks}
        locations={['practice_tools']}
        lang={lang}
        compact
        eyebrowBn="বহির্ভূত ওয়েবসাইট অনুশীলন"
        eyebrowEn="External Interactive Practice"
        headingBn="অতিরিক্ত মাউস ও কিবোর্ড প্র্যাকটিস পোর্টাল"
        headingEn="Dedicated Mouse & Keyboard Practice Portal"
      />

      {activeTool === 'typing' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={lessonIdx}
              onChange={(e) => resetTyping(Number(e.target.value))}
              className="px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {TYPING_LESSONS.map((l, idx) => (
                <option key={l.id} value={idx}>
                  {l.title}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-4 text-xs sm:text-sm font-mono tabular-nums">
              <span>WPM: <strong>{liveWpm}</strong></span>
              <span>Accuracy: <strong>{liveAcc}%</strong></span>
              <span>Mistakes: <strong className="text-red-600">{mistakes}</strong></span>
              <button
                type="button"
                onClick={() => resetTyping()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Upcoming Character Tiles */}
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-base sm:text-lg leading-loose tracking-wide flex flex-wrap gap-0.5">
            {lesson.text.split('').map((ch, idx) => {
              const isDone = idx < cursor;
              const isCurrent = idx === cursor;
              return (
                <span
                  key={idx}
                  className={`px-1 rounded ${
                    isCurrent
                      ? 'bg-sky-600 text-white font-bold'
                      : isDone
                        ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40'
                        : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {ch === ' ' ? '␣' : ch}
                </span>
              );
            })}
          </div>

          {typingDone ? (
            <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-semibold text-sm">
                <CheckCircle2 className="w-5 h-5" />
                <span>Lesson Completed! Speed: {liveWpm} WPM · Accuracy: {liveAcc}% (Saved)</span>
              </div>
              <button
                type="button"
                onClick={() => resetTyping((lessonIdx + 1) % TYPING_LESSONS.length)}
                className="px-3.5 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-md cursor-pointer"
              >
                Next Lesson
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span>
                Target Finger Guide:{' '}
                <strong className="text-sky-700 dark:text-sky-400">
                  {FINGER_MAP[targetChar.toLowerCase()] || 'Finger'}
                </strong>{' '}
                for key{' '}
                <strong className="font-mono uppercase">
                  {targetChar === ' ' ? 'SPACE' : targetChar}
                </strong>
              </span>
              {lastWrongKey && (
                <span className="text-red-600 font-medium">
                  Wrong key pressed (“{lastWrongKey}”) — press “{targetChar === ' ' ? 'SPACE' : targetChar}”
                </span>
              )}
            </div>
          )}

          {/* Virtual Keyboard with Active Blue Key Highlight */}
          <div className="max-w-lg mx-auto space-y-1.5 pt-2 select-none">
            {KEYBOARD_ROWS.map((row, rIdx) => (
              <div key={rIdx} className="flex justify-center gap-1 sm:gap-1.5">
                {row.map((key) => {
                  const isTarget = key === targetChar.toLowerCase();
                  return (
                    <div
                      key={key}
                      className={`h-8 sm:h-10 flex items-center justify-center rounded-md border text-[10px] sm:text-xs font-mono uppercase transition-colors ${
                        key === ' ' ? 'w-40 sm:w-64 max-w-[65%]' : 'flex-1 max-w-10 min-w-0'
                      } ${
                        isTarget
                          ? 'bg-sky-600 border-sky-700 text-white font-bold shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {key === ' ' ? 'SPACE' : key}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-xs font-medium">
              {([1, 2, 3, 4] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setMouseStage(s)}
                  className={`px-3 py-1.5 rounded-md border cursor-pointer ${
                    mouseStage === s
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Stage {s}
                </button>
              ))}
            </div>
            <div className="text-xs font-mono tabular-nums space-x-3">
              <span>Hits: <strong>{mouseHits}</strong></span>
              <span>Misses: <strong className="text-red-600">{mouseMisses}</strong></span>
            </div>
          </div>

          {mouseStage === 1 && (
            <div
              onClick={() => setMouseMisses((m) => m + 1)}
              className="p-8 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-center space-y-4"
            >
              <p className="text-sm font-medium">
                Stage 1: Single-Click the Blue Target Button (Avoid clicking background)
              </p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMouseHits((h) => h + 1);
                  saveMouseStage('Mouse Stage 1: Single Click', mouseHits + 1);
                }}
                className="px-6 py-3 bg-sky-600 hover:bg-sky-700 text-white font-semibold rounded-lg cursor-pointer"
              >
                Click Target ({mouseHits})
              </button>
            </div>
          )}

          {mouseStage === 2 && (
            <div className="p-8 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex flex-wrap justify-center gap-6">
              <button
                type="button"
                onDoubleClick={() => {
                  setMouseHits((h) => h + 1);
                  saveMouseStage('Mouse Stage 2: Double Click', mouseHits + 1);
                }}
                className="px-5 py-3 bg-[#0B2447] text-white text-sm font-medium rounded-lg cursor-pointer"
              >
                Double-Click Me
              </button>
              <button
                type="button"
                onContextMenu={(e) => {
                  e.preventDefault();
                  setMouseHits((h) => h + 1);
                  saveMouseStage('Mouse Stage 2: Right Click', mouseHits + 1);
                }}
                className="px-5 py-3 bg-sky-600 text-white text-sm font-medium rounded-lg cursor-pointer"
              >
                Right-Click Me
              </button>
            </div>
          )}

          {mouseStage === 3 && (
            <div className="p-8 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex flex-col sm:flex-row items-center justify-around gap-6">
              <div
                draggable
                onDragStart={(e) => e.dataTransfer.setData('text/plain', 'oit-file')}
                className="px-5 py-3 bg-white dark:bg-slate-900 border-2 border-sky-600 rounded-lg text-sm font-semibold cursor-grab"
              >
                Drag This Document
              </div>
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.getData('text/plain') === 'oit-file') {
                    setDragSuccess(true);
                    setMouseHits((h) => h + 1);
                    saveMouseStage('Mouse Stage 3: Drag & Drop', mouseHits + 1);
                  }
                }}
                className={`px-8 py-6 rounded-lg border-2 border-dashed text-sm font-medium ${
                  dragSuccess
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-400 text-slate-500'
                }`}
              >
                {dragSuccess ? 'Dropped Successfully!' : 'Drop Here'}
              </div>
            </div>
          )}

          {mouseStage === 4 && (
            <div className="space-y-2">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Stage 4: Scroll cleanly to the bottom of this container and click Confirm.
              </p>
              <div className="h-44 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-lg p-4 space-y-6 bg-slate-50 dark:bg-slate-950">
                <p className="text-xs text-slate-500">Scroll down carefully using your mouse wheel...</p>
                <div className="h-24" />
                <button
                  type="button"
                  onClick={() => {
                    setScrollDone(true);
                    setMouseHits((h) => h + 1);
                    saveMouseStage('Mouse Stage 4: Precision Scroll', mouseHits + 1);
                  }}
                  className="px-4 py-2 bg-sky-600 text-white text-xs font-medium rounded-md cursor-pointer"
                >
                  {scrollDone ? 'Precision Scroll Verified!' : 'Confirm Bottom Reached'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recent Saved Practice History */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#0B2447] dark:text-white">
          Saved Practice History
        </h3>
        {logs.length === 0 ? (
          <p className="text-xs text-slate-500">
            Complete a typing or mouse drill above to record your progress.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {logs.slice(0, 6).map((log) => (
              <div key={log.id} className="py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  [{log.app_type.toUpperCase()}] {log.lesson_name}
                </span>
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                  Score/WPM: {log.score_value} · Acc: {log.accuracy}% · Mistakes: {log.mistakes}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
