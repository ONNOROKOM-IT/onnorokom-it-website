import { FormEvent, useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Download, FileCheck2, Search } from 'lucide-react';
import { ASSETS } from '../data/onnorokomData';
import { apiRequest } from '../lib/api';
import {
  downloadAdmissionAgreementPdf,
  downloadAdmissionFormPdf,
} from '../lib/credentialPdf';
import type {
  AdmissionAgreementRecord,
  AdmissionRulesVersion,
  BatchItem,
  CourseItem,
  Language,
} from '../types/onnorokom';
import { AdmissionRulesSection } from './AdmissionRulesSection';
import { CroppedPhotoResult, StudentPhotoCropper } from './StudentPhotoCropper';

interface AdmissionPageProps {
  lang: Language;
  courses: CourseItem[];
  batches: BatchItem[];
  preselectedCourseId: string;
}

interface ApplicationStatusRecord {
  applicationId: string;
  studentName: string;
  guardianName?: string;
  dob?: string;
  phone?: string;
  whatsapp?: string;
  address?: string;
  education?: string;
  emergencyContact?: string;
  courseTitle: string;
  preferredBatch?: string;
  status: string;
  reviewNote?: string;
  photoStatus?: string;
  photoReviewNote?: string;
  submittedAt: string;
  rulesAccepted?: boolean;
  rulesAcceptedAt?: string;
  rulesVersion?: string;
  agreementCode?: string;
  digitalSignature?: string;
  agreementRecord?: AdmissionAgreementRecord | null;
}

export function AdmissionPage({
  lang,
  courses,
  batches,
  preselectedCourseId,
}: AdmissionPageProps) {
  const [activeTab, setActiveTab] = useState<'apply' | 'status' | 'appointment'>('apply');

  const [studentName, setStudentName] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [dob, setDob] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [address, setAddress] = useState('');
  const [education, setEducation] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [courseId, setCourseId] = useState(preselectedCourseId || courses[0]?.id || '');
  const [preferredBatch, setPreferredBatch] = useState('');
  const [preferredStartDate, setPreferredStartDate] = useState('');
  const [photoPayload, setPhotoPayload] = useState<CroppedPhotoResult | null>(null);
  const [submittedPhotoPreview, setSubmittedPhotoPreview] = useState<string | null>(null);
  const [activeRules, setActiveRules] = useState<AdmissionRulesVersion | null>(null);
  const [rulesAccepted, setRulesAccepted] = useState(false);
  const [digitalSignature, setDigitalSignature] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdApp, setCreatedApp] = useState<ApplicationStatusRecord | null>(null);

  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResult, setLookupResult] = useState<ApplicationStatusRecord | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [apptName, setApptName] = useState('');
  const [apptPhone, setApptPhone] = useState('');
  const [apptTopic, setApptTopic] = useState('ভর্তি ও কোর্স পরামর্শ');
  const [apptDate, setApptDate] = useState('');
  const [apptSlot, setApptSlot] = useState('11:00 AM');
  const [apptSaved, setApptSaved] = useState(false);
  const [apptErr, setApptErr] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ activeRules: AdmissionRulesVersion }>('/api/public/admission-rules')
      .then((res) => setActiveRules(res.activeRules))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (preselectedCourseId) {
      setCourseId(preselectedCourseId);
      setActiveTab('apply');
    }
  }, [preselectedCourseId]);

  const matchingBatches = batches.filter((b) => b.courseId === courseId);

  const handleSubmitAdmission = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!photoPayload?.croppedDataUrl) {
      setFormError(
        lang === 'bn'
          ? 'অনুগ্রহ করে শিক্ষার্থীর পোর্ট্রেট ছবি আপলোড ও ক্রপ করুন (বাধ্যতামূলক)।'
          : 'Please upload and crop the student portrait photograph (mandatory).',
      );
      return;
    }

    if (!rulesAccepted) {
      setFormError(
        lang === 'bn'
          ? 'ভর্তি সম্পন্ন করার আগে ১০টি ভর্তি নিয়মাবলি পড়ে সম্মতি বক্সে টিক দেওয়া বাধ্যতামূলক।'
          : 'You must read all 10 Admission Rules & Undertaking Agreement and check the mandatory consent box before submitting.',
      );
      return;
    }

    setSubmitting(true);

    try {
      const created = await apiRequest<ApplicationStatusRecord>('/api/public/admissions', {
        method: 'POST',
        body: {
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
          photoCroppedDataUrl: photoPayload.croppedDataUrl,
          photoOriginalDataUrl: photoPayload.originalDataUrl,
          rulesAccepted: true,
          digitalSignature: digitalSignature.trim() || studentName.trim(),
        },
      });
      setSubmittedPhotoPreview(photoPayload.croppedDataUrl);
      setCreatedApp({
        ...created,
        guardianName: created.guardianName || guardianName,
        dob: created.dob || dob,
        phone: created.phone || phone,
        whatsapp: created.whatsapp || whatsapp,
        address: created.address || address,
        education: created.education || education,
        emergencyContact: created.emergencyContact || emergencyContact,
        preferredBatch: created.preferredBatch || preferredBatch,
      });
      setLookupQuery(created.applicationId);
      setPhotoPayload(null);
      setRulesAccepted(false);
      setDigitalSignature('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusSearch = async (e: FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setLookupResult(null);
    try {
      const res = await apiRequest<ApplicationStatusRecord>(
        `/api/public/admissions/status?q=${encodeURIComponent(lookupQuery.trim())}`,
      );
      setLookupResult(res);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Application not found.');
    }
  };

  return (
    <section className="py-12 lg:py-16 bg-[#F8FAFC] dark:bg-slate-950 min-h-[75vh]">
      <div className="max-w-[1000px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-3">
            <img
              src={ASSETS.logo}
              alt="ONNOROKOM IT Logo"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-lg object-contain bg-white border border-slate-200 dark:border-slate-700"
            />
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#0B2447] dark:text-white">
                {lang === 'bn' ? 'অনলাইন ভর্তি ও পরামর্শ' : 'Online Admission & Counseling'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'ছবিসহ সরাসরি ডেটাবেজে ভর্তি আবেদন, স্ট্যাটাস যাচাই এবং ক্যাম্পাস অ্যাপয়েন্টমেন্ট'
                  : 'Persistent online admission with student photo, status lookup, and campus appointments'}
              </p>
            </div>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg self-start max-w-full">
            <button
              type="button"
              onClick={() => setActiveTab('apply')}
              className={`px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium rounded-md whitespace-nowrap cursor-pointer ${
                activeTab === 'apply'
                  ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {lang === 'bn' ? 'ভর্তি ফর্ম' : 'Apply'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('status')}
              className={`px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium rounded-md whitespace-nowrap cursor-pointer ${
                activeTab === 'status'
                  ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {lang === 'bn' ? 'স্ট্যাটাস যাচাই' : 'Status Lookup'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('appointment')}
              className={`px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium rounded-md whitespace-nowrap cursor-pointer ${
                activeTab === 'appointment'
                  ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {lang === 'bn' ? 'অ্যাপয়েন্টমেন্ট' : 'Appointment'}
            </button>
          </div>
        </div>

        {activeTab === 'apply' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
            {createdApp ? (
              <div className="space-y-5 py-4">
                <div className="flex items-center gap-3 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-6 h-6 shrink-0" />
                  <h2 className="text-xl font-bold text-[#0B2447] dark:text-white">
                    {lang === 'bn'
                      ? 'আপনার ছবিসহ অনলাইন ভর্তি আবেদন ডেটাবেজে সংরক্ষিত হয়েছে'
                      : 'Online Admission & Photograph Saved to Database'}
                  </h2>
                </div>

                <div className="p-4 rounded-lg bg-sky-50 dark:bg-slate-800 border border-sky-100 dark:border-slate-700 flex flex-wrap items-center gap-5 text-sm">
                  {submittedPhotoPreview && (
                    <img
                      src={submittedPhotoPreview}
                      alt={createdApp.studentName}
                      className="w-16 h-20 rounded-lg object-cover border-2 border-[#0B2447] bg-white shrink-0"
                    />
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Application ID</div>
                      <div className="font-mono font-bold text-[#0B2447] dark:text-sky-400">
                        {createdApp.applicationId}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Course</div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {createdApp.courseTitle}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Status</div>
                      <div className="font-semibold text-amber-700 dark:text-amber-400">
                        {createdApp.status}
                      </div>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {lang === 'bn'
                    ? 'অ্যাডমিন অনুমোদন দিলে আপনার আপলোড করা ছবি দিয়ে স্বয়ংক্রিয়ভাবে স্টুডেন্ট আইডি কার্ড এবং কোর্স শেষে সার্টিফিকেট তৈরি হবে।'
                    : 'Once approved by Admin, your uploaded photograph will automatically generate your Student ID Card and Certificate.'}
                </p>

                {createdApp.agreementCode && (
                  <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs flex flex-wrap items-center justify-between gap-2 text-emerald-900 dark:text-emerald-200">
                    <div className="flex items-center gap-2">
                      <FileCheck2 className="w-4 h-4 shrink-0" />
                      <span>
                        {lang === 'bn' ? 'সম্মতিপত্র সংরক্ষিত:' : 'Undertaking Saved:'}{' '}
                        <strong className="font-mono">{createdApp.agreementCode}</strong> ·{' '}
                        {createdApp.rulesVersion || 'v1.0'} ·{' '}
                        <span className="font-mono">{createdApp.rulesAcceptedAt}</span>
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      void downloadAdmissionFormPdf({
                        applicationId: createdApp.applicationId,
                        studentName: createdApp.studentName,
                        guardianName: createdApp.guardianName,
                        dob: createdApp.dob,
                        phone: createdApp.phone,
                        whatsapp: createdApp.whatsapp,
                        address: createdApp.address,
                        education: createdApp.education,
                        emergencyContact: createdApp.emergencyContact,
                        courseTitle: createdApp.courseTitle,
                        preferredBatch: createdApp.preferredBatch,
                        status: createdApp.status,
                        submittedAt: createdApp.submittedAt,
                        photoDataUrl: submittedPhotoPreview,
                        agreementCode: createdApp.agreementCode,
                        rulesVersion: createdApp.rulesVersion,
                        rulesAcceptedAt: createdApp.rulesAcceptedAt,
                        digitalSignature: createdApp.digitalSignature,
                      }).catch((err) => {
                        setFormError(err instanceof Error ? err.message : 'Admission PDF download failed');
                      })
                    }
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-sky-600 hover:bg-sky-700 rounded-lg cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>{lang === 'bn' ? 'ভর্তি ফর্ম PDF ডাউনলোড' : 'Download Admission Form PDF'}</span>
                  </button>
                  {createdApp.agreementCode && (
                    <button
                      type="button"
                      onClick={() => {
                        const agr = createdApp.agreementRecord;
                        void downloadAdmissionAgreementPdf({
                          agreementCode: createdApp.agreementCode!,
                          studentName: createdApp.studentName,
                          applicationId: createdApp.applicationId,
                          phone: createdApp.phone,
                          courseTitle: createdApp.courseTitle,
                          batchCode: createdApp.preferredBatch,
                          rulesVersion: createdApp.rulesVersion || activeRules?.version || 'v1.0',
                          acceptedAt: createdApp.rulesAcceptedAt || createdApp.submittedAt,
                          digitalSignature: createdApp.digitalSignature || createdApp.studentName,
                          recordedBy: agr?.recordedBy || 'Online Applicant',
                          rules: agr?.rulesSnapshot || activeRules?.rules || [],
                          undertakingText:
                            agr?.undertakingText ||
                            (activeRules
                              ? `${activeRules.undertakingBn}\n\n${activeRules.undertakingEn}`
                              : ''),
                        }).catch((err) => {
                          setFormError(
                            err instanceof Error ? err.message : 'Agreement PDF download failed',
                          );
                        });
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                    >
                      <FileCheck2 className="w-4 h-4" />
                      <span>
                        {lang === 'bn' ? 'চুক্তিপত্র (Agreement) PDF' : 'Download Agreement PDF'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setLookupResult(createdApp);
                      setActiveTab('status');
                    }}
                    className="px-4 py-2.5 text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
                  >
                    {lang === 'bn' ? 'স্ট্যাটাস যাচাইয়ে দেখুন' : 'Check in Status Lookup'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCreatedApp(null);
                      setSubmittedPhotoPreview(null);
                    }}
                    className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                  >
                    {lang === 'bn' ? 'নতুন আবেদন করুন' : 'Submit Another'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitAdmission} className="space-y-5">
                {formError && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-800 dark:text-red-300"
                  >
                    {formError}
                  </div>
                )}

                <StudentPhotoCropper
                  lang={lang}
                  value={photoPayload}
                  onChange={setPhotoPayload}
                  required
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                      {lang === 'bn' ? 'শিক্ষার্থীর পূর্ণ নাম *' : 'Student Full Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                      {lang === 'bn' ? 'পিতা / অভিভাবকের নাম *' : 'Father / Guardian Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={guardianName}
                      onChange={(e) => setGuardianName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                      {lang === 'bn' ? 'মোবাইল নম্বর *' : 'Mobile Number *'}
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="01XXXXXXXXX"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                      {lang === 'bn' ? 'হোয়াটসঅ্যাপ নম্বর' : 'WhatsApp Number'}
                    </label>
                    <input
                      type="tel"
                      placeholder="01XXXXXXXXX"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                      {lang === 'bn' ? 'জন্ম তারিখ' : 'Date of Birth'}
                    </label>
                    <input
                      type="date"
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                      {lang === 'bn' ? 'শিক্ষাগত যোগ্যতা' : 'Education'}
                    </label>
                    <input
                      type="text"
                      placeholder={lang === 'bn' ? 'এসএসসি / এইচএসসি / স্নাতক' : 'SSC / HSC / Graduate'}
                      value={education}
                      onChange={(e) => setEducation(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                      {lang === 'bn' ? 'কোর্স নির্বাচন করুন *' : 'Select Course *'}
                    </label>
                    <select
                      value={courseId}
                      onChange={(e) => setCourseId(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {lang === 'bn' ? c.title.bn : c.title.en} — ৳{c.offerFee}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                      {lang === 'bn' ? 'পছন্দের ব্যাচ' : 'Preferred Batch'}
                    </label>
                    <select
                      value={preferredBatch}
                      onChange={(e) => setPreferredBatch(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="">
                        {lang === 'bn' ? 'পরবর্তী available ব্যাচ' : 'Next available batch'}
                      </option>
                      {matchingBatches.map((b) => (
                        <option key={b.id} value={`${b.batchCode} (${b.timeSlot})`}>
                          {b.batchCode} · {lang === 'bn' ? b.days.bn : b.days.en} ({b.timeSlot})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                      {lang === 'bn' ? 'জরুরি যোগাযোগ নম্বর' : 'Emergency Contact'}
                    </label>
                    <input
                      type="tel"
                      value={emergencyContact}
                      onChange={(e) => setEmergencyContact(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                      {lang === 'bn' ? 'শুরুর সম্ভাব্য তারিখ' : 'Preferred Start Date'}
                    </label>
                    <input
                      type="date"
                      value={preferredStartDate}
                      onChange={(e) => setPreferredStartDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                    {lang === 'bn' ? 'বর্তমান ঠিকানা *' : 'Current Address *'}
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder={lang === 'bn' ? 'গ্রাম/মহল্লা, উপজেলা, জেলা' : 'Village/Area, Upazila, District'}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>

                <AdmissionRulesSection
                  lang={lang}
                  activeRules={activeRules}
                  accepted={rulesAccepted}
                  onAcceptedChange={setRulesAccepted}
                  digitalSignature={digitalSignature}
                  onDigitalSignatureChange={setDigitalSignature}
                  applicantNameHint={studentName}
                />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-6 py-3 text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 dark:bg-sky-600 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {submitting
                      ? lang === 'bn'
                        ? 'জমা হচ্ছে...'
                        : 'Submitting...'
                      : lang === 'bn'
                        ? 'ছবিসহ ও সম্মতিসহ ভর্তি আবেদন জমা দিন'
                        : 'Submit Admission Form with Agreement'}
                  </button>
                  {!rulesAccepted && (
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'bn'
                        ? '* জমা দেওয়ার আগে ১০টি নিয়মে সম্মতি বক্সে টিক দিন'
                        : '* Check the mandatory Admission Rules consent box above'}
                    </span>
                  )}
                </div>
              </form>
            )}
          </div>
        )}

        {activeTab === 'status' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
            <form onSubmit={handleStatusSearch} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                required
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'Application ID (OIT-2026-...) অথবা মোবাইল নম্বর লিখুন'
                    : 'Enter Application ID (OIT-2026-...) or Mobile'
                }
                className="flex-1 px-4 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 dark:bg-sky-600 rounded-lg cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>{lang === 'bn' ? 'যাচাই করুন' : 'Check Status'}</span>
              </button>
            </form>

            {lookupError && (
              <p className="text-sm text-red-700 dark:text-red-400">{lookupError}</p>
            )}

            {lookupResult && (
              <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-sky-50/50 dark:bg-slate-800/60 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#0B2447] dark:text-sky-400">
                    {lookupResult.applicationId}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {lookupResult.photoStatus && (
                      <span className="text-xs font-semibold px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                        Photo: {lookupResult.photoStatus}
                      </span>
                    )}
                    <span className="text-xs font-semibold px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sky-700 dark:text-sky-300">
                      {lookupResult.status}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                  <div>
                    <span className="text-xs text-slate-500 block">Applicant</span>
                    <span className="font-semibold">{lookupResult.studentName}</span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 block">Course</span>
                    <span className="font-medium">{lookupResult.courseTitle}</span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 block">Submitted</span>
                    <span className="font-mono">{lookupResult.submittedAt}</span>
                  </div>
                </div>
                {(lookupResult.reviewNote || lookupResult.photoReviewNote) && (
                  <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded p-2.5">
                    {lookupResult.reviewNote || lookupResult.photoReviewNote}
                  </div>
                )}
                <div className="pt-1 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void downloadAdmissionFormPdf({
                        applicationId: lookupResult.applicationId,
                        studentName: lookupResult.studentName,
                        guardianName: lookupResult.guardianName,
                        dob: lookupResult.dob,
                        phone: lookupResult.phone,
                        whatsapp: lookupResult.whatsapp,
                        address: lookupResult.address,
                        education: lookupResult.education,
                        emergencyContact: lookupResult.emergencyContact,
                        courseTitle: lookupResult.courseTitle,
                        preferredBatch: lookupResult.preferredBatch,
                        status: lookupResult.status,
                        submittedAt: lookupResult.submittedAt,
                        photoDataUrl:
                          createdApp?.applicationId === lookupResult.applicationId
                            ? submittedPhotoPreview
                            : null,
                        agreementCode: lookupResult.agreementCode,
                        rulesVersion: lookupResult.rulesVersion,
                        rulesAcceptedAt: lookupResult.rulesAcceptedAt,
                        digitalSignature: lookupResult.digitalSignature,
                      }).catch((err) => {
                        setLookupError(err instanceof Error ? err.message : 'Admission PDF download failed');
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'ভর্তি ফর্ম PDF ডাউনলোড' : 'Download Admission Form PDF'}</span>
                  </button>
                  {lookupResult.agreementCode && (
                    <button
                      type="button"
                      onClick={() => {
                        const agr = lookupResult.agreementRecord;
                        void downloadAdmissionAgreementPdf({
                          agreementCode: lookupResult.agreementCode!,
                          studentName: lookupResult.studentName,
                          applicationId: lookupResult.applicationId,
                          phone: lookupResult.phone,
                          courseTitle: lookupResult.courseTitle,
                          batchCode: lookupResult.preferredBatch,
                          rulesVersion:
                            lookupResult.rulesVersion || agr?.rulesVersion || activeRules?.version || 'v1.0',
                          acceptedAt: lookupResult.rulesAcceptedAt || lookupResult.submittedAt,
                          digitalSignature:
                            lookupResult.digitalSignature || lookupResult.studentName,
                          recordedBy: agr?.recordedBy || 'Online Applicant',
                          rules: agr?.rulesSnapshot || activeRules?.rules || [],
                          undertakingText:
                            agr?.undertakingText ||
                            (activeRules
                              ? `${activeRules.undertakingBn}\n\n${activeRules.undertakingEn}`
                              : ''),
                        }).catch((err) => {
                          setLookupError(
                            err instanceof Error ? err.message : 'Agreement PDF download failed',
                          );
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'bn' ? 'সম্মতি চুক্তিপত্র PDF' : 'Download Agreement PDF'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'appointment' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
            {apptSaved ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>
                    {lang === 'bn'
                      ? 'আপনার ক্যাম্পাস অ্যাপয়েন্টমেন্ট নিশ্চিত হয়েছে'
                      : 'Appointment Scheduled'}
                  </span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {apptName} ({apptPhone}) — {apptTopic} ({apptDate} · {apptSlot})
                </p>
                <button
                  type="button"
                  onClick={() => setApptSaved(false)}
                  className="px-4 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
                >
                  {lang === 'bn' ? 'আরেকটি সময় বুক করুন' : 'Book Another'}
                </button>
              </div>
            ) : (
              <form
                onSubmit={async (e: FormEvent) => {
                  e.preventDefault();
                  setApptErr(null);
                  try {
                    await apiRequest('/api/public/appointments', {
                      method: 'POST',
                      body: {
                        name: apptName,
                        phone: apptPhone,
                        topic: apptTopic,
                        apptDate,
                        timeSlot: apptSlot,
                      },
                    });
                    setApptSaved(true);
                  } catch (err) {
                    setApptErr(err instanceof Error ? err.message : 'Booking failed');
                  }
                }}
                className="space-y-4 max-w-lg"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-[#0B2447] dark:text-sky-400">
                  <Calendar className="w-4 h-4" />
                  <span>
                    {lang === 'bn'
                      ? 'ভর্তি, ক্যারিয়ার বা সিইও পরামর্শ সময়সূচি বুকিং'
                      : 'Schedule Admission / Career / CEO Counseling'}
                  </span>
                </div>
                {apptErr && (
                  <p className="text-xs text-red-600">{apptErr}</p>
                )}
                <input
                  type="text"
                  required
                  placeholder={lang === 'bn' ? 'আপনার নাম *' : 'Your Name *'}
                  value={apptName}
                  onChange={(e) => setApptName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="tel"
                  required
                  placeholder={lang === 'bn' ? 'মোবাইল নম্বর *' : 'Mobile Number *'}
                  value={apptPhone}
                  onChange={(e) => setApptPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <select
                  value={apptTopic}
                  onChange={(e) => setApptTopic(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="ভর্তি ও কোর্স পরামর্শ">ভর্তি ও কোর্স পরামর্শ</option>
                  <option value="ক্যারিয়ার ও ফ্রিল্যান্সিং গাইডলাইন">ক্যারিয়ার ও ফ্রিল্যান্সিং গাইডলাইন</option>
                  <option value="CEO (MUHAMMAD HIRA) সাক্ষাৎ">CEO (MUHAMMAD HIRA) সাক্ষাৎ</option>
                </select>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="date"
                    required
                    value={apptDate}
                    onChange={(e) => setApptDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <select
                    value={apptSlot}
                    onChange={(e) => setApptSlot(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="11:00 AM">11:00 AM</option>
                    <option value="03:00 PM">03:00 PM</option>
                    <option value="05:00 PM">05:00 PM</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
                >
                  {lang === 'bn' ? 'সময় নিশ্চিত করুন' : 'Request Appointment'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
