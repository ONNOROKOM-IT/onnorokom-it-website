import { FormEvent, useEffect, useState } from 'react';
import { CheckCircle2, Search, ShieldAlert, User, XCircle } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  BatchItem,
  CertificateRecord,
  Language,
  NoticeItem,
  PublishedBatchResultSummary,
  VerifiedIdCardPayload,
} from '../types/onnorokom';
import { BrandedCertificateCard } from './PortalWorkspaceExtras';

interface BatchesAndNoticesPageProps {
  lang: Language;
  batches: BatchItem[];
  notices: NoticeItem[];
  publishedResults: PublishedBatchResultSummary[];
  onApplyCourse: (courseId: string) => void;
  onOpenPortal: () => void;
}

export function BatchesAndNoticesPage({
  lang,
  batches,
  notices,
  publishedResults,
  onApplyCourse,
  onOpenPortal,
}: BatchesAndNoticesPageProps) {
  return (
    <section className="py-12 lg:py-16 bg-[#F8FAFC] dark:bg-slate-950 min-h-[75vh]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div>
          <p className="text-sm font-semibold text-sky-700 dark:text-sky-400 mb-1.5">
            {lang === 'bn' ? 'একাডেমিক সময়সূচি ও ফলাফল' : 'Academic Schedule & Notices'}
          </p>
          <h1 className="text-3xl font-bold text-[#0B2447] dark:text-white">
            {lang === 'bn' ? 'চলমান ব্যাচ, ক্লাস রুটিন ও নোটিশ বোর্ড' : 'Batches, Routine & Notice Board'}
          </h1>
        </div>

        {/* Batch Schedule Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#0B2447] dark:text-white">
              {lang === 'bn' ? 'ব্যাচ ও রুটিন তালিকা' : 'Active & Upcoming Batches'}
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'bn' ? 'ল্যাব ০১ · বিশ্বনাথ ক্যাম্পাস' : 'Lab 01 · Bishwanath Campus'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'ব্যাচ কোড' : 'Batch'}</th>
                  <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'কোর্স' : 'Course'}</th>
                  <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'দিন' : 'Days'}</th>
                  <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'সময়' : 'Time'}</th>
                  <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'প্রশিক্ষক' : 'Instructor'}</th>
                  <th className="py-3 px-4 font-semibold text-right">{lang === 'bn' ? 'খালি আসন' : 'Seats'}</th>
                  <th className="py-3 px-4 font-semibold text-right">{lang === 'bn' ? 'পদক্ষেপ' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {batches.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3.5 px-4 font-mono font-semibold text-sky-700 dark:text-sky-400">
                      {b.batchCode}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-900 dark:text-white">
                      {lang === 'bn' ? b.courseTitle.bn : b.courseTitle.en}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                      {lang === 'bn' ? b.days.bn : b.days.en}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                      {b.timeSlot}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300">{b.instructor}</td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                      {b.seatsLeft}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onApplyCourse(b.courseId)}
                        className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        {lang === 'bn' ? 'আবেদন' : 'Apply'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Notices + Public Results */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-xl font-bold text-[#0B2447] dark:text-white">
              {lang === 'bn' ? 'সকল নোটিশ' : 'Notice Board'}
            </h2>
            <div className="space-y-3">
              {notices.map((n) => (
                <div
                  key={n.id}
                  className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1.5"
                >
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {n.date} · {lang === 'bn' ? n.category.bn : n.category.en}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {lang === 'bn' ? n.title.bn : n.title.en}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {lang === 'bn' ? n.summary.bn : n.summary.en}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <h2 className="text-xl font-bold text-[#0B2447] dark:text-white">
              {lang === 'bn' ? 'ফলাফল প্রকাশ (সাম্প্রতিক ব্যাচ)' : 'Published Batch Results'}
            </h2>
            <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
              <div className="text-sm text-slate-600 dark:text-slate-300">
                {lang === 'bn'
                  ? 'অ্যাডমিন-অনুমোদিত ব্যবহারিক, লিখিত ও অনলাইন MCQ পরীক্ষার প্রকাশিত ফলাফল:'
                  : 'Admin-approved practical, written, and online exam results from the academy database:'}
              </div>
              {publishedResults.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-3 border-y border-slate-100 dark:border-slate-800">
                  {lang === 'bn'
                    ? 'এখনও কোনো ব্যাচের চূড়ান্ত পরীক্ষার ফলাফল অ্যাডমিন দ্বারা প্রকাশিত হয়নি। শিক্ষার্থী পোর্টালে লগইন করে ব্যক্তিগত পরীক্ষার ফলাফল দেখা যাবে।'
                    : 'No final batch exam results have been approved for public summary yet. Sign in to the Trainee Portal to view individual scores.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {publishedResults.map((res) => (
                    <div
                      key={`${res.courseId}-${res.batchCode}`}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-medium text-slate-900 dark:text-white block">
                          {lang === 'bn' ? res.courseTitle.bn : res.courseTitle.en} ({res.batchCode})
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono">
                          Candidates: {res.totalCandidates} · Exam Date: {res.latestExamDate}
                        </span>
                      </div>
                      <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400 shrink-0">
                        Published · Pass {res.passRatePct}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between gap-2 pt-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'bn'
                    ? 'ব্যক্তিগত নম্বর, গ্রেড ও সনদ পেতে শিক্ষার্থী পোর্টালে লগইন করুন।'
                    : 'Sign in to the Student Portal for individual marksheets and certificates.'}
                </p>
                <button
                  type="button"
                  onClick={onOpenPortal}
                  className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline shrink-0 cursor-pointer"
                >
                  {lang === 'bn' ? 'পোর্টাল →' : 'Portal →'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function CertificateVerifyPage({
  lang,
  initialVerifyMode = 'cert',
  initialVerifyQuery = '',
}: {
  lang: Language;
  initialVerifyMode?: 'cert' | 'id';
  initialVerifyQuery?: string;
}) {
  const [verifyTab, setVerifyTab] = useState<'cert' | 'id'>(initialVerifyMode);

  // Certificate lookup state
  const [certInput, setCertInput] = useState(
    initialVerifyMode === 'cert' && initialVerifyQuery ? initialVerifyQuery : 'OIT-CERT-2026-001',
  );
  const [certResult, setCertResult] = useState<'idle' | 'found' | 'not_found'>('idle');
  const [certRecord, setCertRecord] = useState<CertificateRecord | null>(null);

  // Student ID Card lookup state
  const [idInput, setIdInput] = useState(
    initialVerifyMode === 'id' && initialVerifyQuery ? initialVerifyQuery : '',
  );
  const [idResult, setIdResult] = useState<'idle' | 'found' | 'not_found'>('idle');
  const [idRecord, setIdRecord] = useState<VerifiedIdCardPayload | null>(null);

  const runCertVerify = async (query: string) => {
    const clean = query.trim();
    if (!clean) return;
    try {
      const param = clean.toUpperCase().startsWith('OIT-CRT-')
        ? `token=${encodeURIComponent(clean)}`
        : `serial=${encodeURIComponent(clean)}`;
      const data = await apiRequest<CertificateRecord>(`/api/public/certificates/verify?${param}`);
      setCertRecord(data);
      setCertResult('found');
    } catch {
      setCertRecord(null);
      setCertResult('not_found');
    }
  };

  const runIdVerify = async (query: string) => {
    const clean = query.trim();
    if (!clean) return;
    try {
      const param = clean.toUpperCase().startsWith('OIT-ID-')
        ? `token=${encodeURIComponent(clean)}`
        : `studentId=${encodeURIComponent(clean)}`;
      const data = await apiRequest<VerifiedIdCardPayload>(`/api/public/id-cards/verify?${param}`);
      setIdRecord(data);
      setIdResult('found');
    } catch {
      setIdRecord(null);
      setIdResult('not_found');
    }
  };

  useEffect(() => {
    setVerifyTab(initialVerifyMode);
    if (initialVerifyMode === 'id' && initialVerifyQuery) {
      setIdInput(initialVerifyQuery);
      runIdVerify(initialVerifyQuery);
    } else if (initialVerifyMode === 'cert' && initialVerifyQuery) {
      setCertInput(initialVerifyQuery);
      runCertVerify(initialVerifyQuery);
    } else {
      runCertVerify('OIT-CERT-2026-001');
    }
  }, [initialVerifyMode, initialVerifyQuery]);

  const handleCertSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await runCertVerify(certInput);
  };

  const handleIdSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await runIdVerify(idInput);
  };

  return (
    <section className="py-12 lg:py-16 bg-[#F8FAFC] dark:bg-slate-950 min-h-[75vh]">
      <div className="max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-sky-700 dark:text-sky-400 mb-1.5">
              {lang === 'bn' ? 'অফিশিয়াল QR যাচাই পোর্টাল' : 'Official QR Verification Portal'}
            </p>
            <h1 className="text-3xl font-bold text-[#0B2447] dark:text-white mb-2">
              {verifyTab === 'cert'
                ? lang === 'bn'
                  ? 'সনদপত্র (Certificate) যাচাই করুন'
                  : 'Verify ONNOROKOM IT Certificate'
                : lang === 'bn'
                  ? 'স্টুডেন্ট আইডি কার্ড যাচাই করুন'
                  : 'Verify Student ID Card'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {verifyTab === 'cert'
                ? lang === 'bn'
                  ? 'সনদের সিরিয়াল (যেমন OIT-CERT-2026-001) অথবা QR কোড টোকেন লিখুন।'
                  : 'Enter Certificate Serial (e.g. OIT-CERT-2026-001) or QR Token.'
                : lang === 'bn'
                  ? 'স্টুডেন্ট আইডি (যেমন OIT-STU-...) অথবা আইডি কার্ডের QR টোকেন লিখুন।'
                  : 'Enter Student ID (e.g. OIT-STU-...) or ID Card QR Token (OIT-ID-...).'}
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setVerifyTab('cert')}
              className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md whitespace-nowrap cursor-pointer ${
                verifyTab === 'cert'
                  ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {lang === 'bn' ? 'সার্টিফিকেট যাচাই' : 'Certificate Verify'}
            </button>
            <button
              type="button"
              onClick={() => setVerifyTab('id')}
              className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md whitespace-nowrap cursor-pointer ${
                verifyTab === 'id'
                  ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {lang === 'bn' ? 'আইডি কার্ড যাচাই' : 'Student ID Verify'}
            </button>
          </div>
        </div>

        {verifyTab === 'cert' ? (
          <>
            <form
              onSubmit={handleCertSubmit}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                value={certInput}
                onChange={(e) => setCertInput(e.target.value)}
                placeholder="OIT-CERT-2026-001 or OIT-CRT-..."
                className="flex-1 px-4 py-2.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 dark:bg-sky-600 rounded-lg cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>{lang === 'bn' ? 'যাচাই করুন' : 'Verify Certificate'}</span>
              </button>
            </form>

            {certResult === 'not_found' && (
              <div className="p-6 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-xl flex items-start gap-3 text-red-700 dark:text-red-400">
                <XCircle className="w-6 h-6 shrink-0" />
                <div>
                  <h2 className="font-bold text-base">NOT FOUND / সনদ পাওয়া যায়নি</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                    {lang === 'bn'
                      ? 'প্রদত্ত সিরিয়াল বা QR টোকেনের কোনো সনদ আমাদের রেকর্ডে নেই।'
                      : 'No certificate record matches the provided serial number or QR token.'}
                  </p>
                </div>
              </div>
            )}

            {certResult === 'found' && certRecord && (
              <div className="space-y-4">
                <div
                  className={`px-4 sm:px-6 py-4 rounded-xl flex flex-wrap items-center justify-between gap-3 border ${
                    certRecord.status === 'Valid'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                      : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 font-bold">
                    {certRecord.status === 'Valid' ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : (
                      <ShieldAlert className="w-5 h-5" />
                    )}
                    <span>
                      {certRecord.status === 'Valid'
                        ? lang === 'bn'
                          ? 'VALID — এই সনদটি বৈধ ও অনুমোদিত'
                          : 'VALID — Official Certificate Verified'
                        : lang === 'bn'
                          ? 'REVOKED — এই সনদটি বাতিল/স্থগিত করা হয়েছে'
                          : 'REVOKED — Certificate Suspended/Revoked'}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-semibold">{certRecord.serial}</span>
                </div>

                {certRecord.revokeReason && (
                  <p className="text-sm text-red-700 dark:text-red-400 px-2">
                    Reason: {certRecord.revokeReason}
                  </p>
                )}

                <BrandedCertificateCard
                  serial={certRecord.serial}
                  qrToken={certRecord.qrToken}
                  studentName={certRecord.studentName}
                  studentId={certRecord.studentId}
                  courseTitle={certRecord.courseTitle}
                  duration={certRecord.duration}
                  completionDate={certRecord.completionDate}
                  issueDate={certRecord.issueDate}
                  grade={certRecord.grade}
                  status={certRecord.status}
                  photoUrl={certRecord.photoUrl}
                  ceoLine={certRecord.ceoLine}
                  sealText={certRecord.sealText}
                  showActions={certRecord.status === 'Valid'}
                />
              </div>
            )}
          </>
        ) : (
          <>
            <form
              onSubmit={handleIdSubmit}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                required
                value={idInput}
                onChange={(e) => setIdInput(e.target.value)}
                placeholder="OIT-STU-... or OIT-ID-..."
                className="flex-1 px-4 py-2.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 dark:bg-sky-600 rounded-lg cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>{lang === 'bn' ? 'আইডি যাচাই করুন' : 'Verify Student ID'}</span>
              </button>
            </form>

            {idResult === 'not_found' && (
              <div className="p-6 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-xl flex items-start gap-3 text-red-700 dark:text-red-400">
                <XCircle className="w-6 h-6 shrink-0" />
                <div>
                  <h2 className="font-bold text-base">NOT FOUND / আইডি কার্ড পাওয়া যায়নি</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                    {lang === 'bn'
                      ? 'প্রদত্ত স্টুডেন্ট আইডি বা QR টোকেন আমাদের সিস্টেমে পাওয়া যায়নি।'
                      : 'No issued Student ID card matches the provided ID or QR token.'}
                  </p>
                </div>
              </div>
            )}

            {idResult === 'found' && idRecord && (
              <div className="space-y-4">
                <div
                  className={`px-4 sm:px-6 py-4 rounded-xl flex flex-wrap items-center justify-between gap-3 border ${
                    idRecord.verificationStatus === 'VALID'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                      : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 font-bold">
                    {idRecord.verificationStatus === 'VALID' ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : (
                      <ShieldAlert className="w-5 h-5" />
                    )}
                    <span>
                      {idRecord.verificationStatus} —{' '}
                      {idRecord.verificationStatus === 'VALID'
                        ? lang === 'bn'
                          ? 'বৈধ ও সক্রিয় স্টুডেন্ট আইডি কার্ড'
                          : 'Verified Active Student ID Card'
                        : idRecord.statusReason || 'Student ID Card Suspended or Revoked'}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-semibold">{idRecord.studentIdCode}</span>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row items-center sm:items-start gap-6">
                  <div className="w-28 h-36 rounded-xl border-2 border-[#0B2447] overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                    {idRecord.photoUrl ? (
                      <img
                        src={idRecord.photoUrl}
                        alt={idRecord.studentName || 'Student'}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-10 h-10 text-slate-400" />
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 text-sm w-full">
                    <div>
                      <span className="text-xs text-slate-500 block">Student Full Name</span>
                      <span className="text-base font-bold text-[#0B2447] dark:text-white">
                        {idRecord.studentName}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 block">Unique Student ID</span>
                      <span className="font-mono font-bold text-sky-700 dark:text-sky-400">
                        {idRecord.studentIdCode}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 block">Course & Batch</span>
                      <span className="font-semibold">
                        {idRecord.courseTitle} ({idRecord.batchCode})
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 block">Enrollment Status</span>
                      <span className="font-semibold capitalize">{idRecord.enrollmentStatus}</span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 block">Admission & Issue Date</span>
                      <span className="font-mono">
                        {idRecord.admissionDate} · Issued: {idRecord.issueDate}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 block">Valid Until</span>
                      <span className="font-mono">{idRecord.validUntil}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
