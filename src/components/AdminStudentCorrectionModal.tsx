import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FileCheck,
  History,
  Save,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { CourseItem, Language } from '../types/onnorokom';
import { AuthorizedImage } from './AuthorizedImage';
import { CroppedPhotoResult, StudentPhotoCropper } from './StudentPhotoCropper';

interface StudentFullProfile {
  userId: number;
  studentIdCode: string;
  role: string;
  approvalStatus: string;
  fullName: string;
  fatherName: string;
  motherName: string;
  guardianName: string;
  mobile: string;
  whatsapp: string;
  address: string;
  dob: string;
  education: string;
  emergencyContact: string;
  nidOrBirthReg: string;
  notes: string;
  enrollmentId: number | null;
  courseId: string;
  courseTitle: string;
  batchCode: string;
  admissionDate: string;
  primaryPhotoId: number | null;
  primaryPhotoStatus: string | null;
  admissionApplicationId: string | null;
}

interface ProfileFullResponse {
  profile: StudentFullProfile;
  enrollments: Record<string, unknown>[];
  idCards: Record<string, unknown>[];
  certificates: Record<string, unknown>[];
  auditHistory: Record<string, unknown>[];
}

interface AdminStudentCorrectionModalProps {
  lang: Language;
  token: string;
  userId: number;
  courses: CourseItem[];
  batches: Record<string, unknown>[];
  initialSection?: 'info' | 'photo' | 'history';
  onClose: () => void;
  onSaved: (message: string) => void;
  onError: (err: unknown) => void;
}

function parseAuditDetails(raw: unknown): {
  reason?: string;
  changedFields?: Record<string, { before: string; after: string }>;
  oldPhotoId?: number | null;
  newPhotoId?: number | null;
} {
  if (typeof raw !== 'string' || !raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return { reason: raw };
  }
}

export function AdminStudentCorrectionModal({
  lang,
  token,
  userId,
  courses,
  batches,
  initialSection = 'info',
  onClose,
  onSaved,
  onError,
}: AdminStudentCorrectionModalProps) {
  const isBn = lang === 'bn';
  const [section, setSection] = useState<'info' | 'photo' | 'history'>(initialSection);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmSave, setConfirmSave] = useState(false);

  const [data, setData] = useState<ProfileFullResponse | null>(null);
  const [form, setForm] = useState<StudentFullProfile | null>(null);
  const [reason, setReason] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const [photoCrop, setPhotoCrop] = useState<CroppedPhotoResult | null>(null);
  const [photoReason, setPhotoReason] = useState(
    'Official portrait photograph updated by Super Admin',
  );
  const [savingPhoto, setSavingPhoto] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setLocalError(null);
    try {
      const res = await apiRequest<ProfileFullResponse>(
        `/api/admin/students/${userId}/profile-full`,
        { token },
      );
      setData(res);
      setForm(res.profile);
    } catch (err) {
      onError(err);
      setLocalError(err instanceof Error ? err.message : 'Failed to load student profile.');
    } finally {
      setLoading(false);
    }
  }, [userId, token, onError]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const handleInfoSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setLocalError(null);
    if (reason.trim().length < 5) {
      setLocalError(
        isBn
          ? 'সংশোধনের কারণ কমপক্ষে ৫ অক্ষরের হতে হবে।'
          : 'Mandatory audit reason must be at least 5 characters.',
      );
      return;
    }
    if (!confirmSave) {
      setConfirmSave(true);
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        changedFields: Record<string, { before: string; after: string }>;
      }>(`/api/admin/students/${userId}/correct`, {
        method: 'PUT',
        token,
        body: {
          fullName: form.fullName,
          fatherName: form.fatherName,
          motherName: form.motherName,
          guardianName: form.guardianName,
          mobile: form.mobile,
          whatsapp: form.whatsapp,
          address: form.address,
          dob: form.dob,
          education: form.education,
          emergencyContact: form.emergencyContact,
          nidOrBirthReg: form.nidOrBirthReg,
          notes: form.notes,
          enrollmentId: form.enrollmentId,
          courseId: form.courseId,
          courseTitle: form.courseTitle,
          batchCode: form.batchCode,
          admissionDate: form.admissionDate,
          reason: reason.trim(),
        },
      });
      setConfirmSave(false);
      setReason('');
      const count = Object.keys(res.changedFields || {}).length;
      await loadProfile();
      onSaved(
        isBn
          ? `শিক্ষার্থীর ${count}টি তথ্য সংশোধন করে পোর্টাল ও সক্রিয় আইডি কার্ডে সিঙ্ক করা হয়েছে।`
          : `Updated ${count} student field(s) and synced Portal Profile & Active ID Card.`,
      );
    } catch (err) {
      setConfirmSave(false);
      onError(err);
      setLocalError(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async () => {
    if (!photoCrop?.croppedDataUrl) {
      setLocalError(
        isBn ? 'নতুন পোর্ট্রেট ছবি নির্বাচন ও ক্রপ করুন।' : 'Select and crop a portrait photograph first.',
      );
      return;
    }
    if (photoReason.trim().length < 3) {
      setLocalError(isBn ? 'ছবি পরিবর্তনের কারণ লিখুন।' : 'Please provide a brief audit note.');
      return;
    }
    setLocalError(null);
    setSavingPhoto(true);
    try {
      await apiRequest(`/api/admin/students/${userId}/replace-photo`, {
        method: 'POST',
        token,
        body: {
          photoCroppedDataUrl: photoCrop.croppedDataUrl,
          photoOriginalDataUrl: photoCrop.originalDataUrl,
          reason: photoReason.trim(),
        },
      });
      setPhotoCrop(null);
      await loadProfile();
      onSaved(
        isBn
          ? 'শিক্ষার্থীর ছবি সফলভাবে হালনাগাদ ও আইডি কার্ডে সিঙ্ক করা হয়েছে।'
          : 'Student photograph updated and synced to Portal & Active ID Cards.',
      );
    } catch (err) {
      onError(err);
      setLocalError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setSavingPhoto(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-14 rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
              {form?.primaryPhotoId ? (
                <AuthorizedImage
                  src={`/api/photos/${form.primaryPhotoId}/image`}
                  token={token}
                  alt={form.fullName}
                  className="w-full h-full object-cover"
                  fallback={<User className="w-5 h-5 text-slate-400" />}
                />
              ) : (
                <User className="w-5 h-5 text-slate-400" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-[#0B2447] dark:text-white truncate">
                {form ? form.fullName : isBn ? 'শিক্ষার্থীর তথ্য লোড হচ্ছে...' : 'Loading Student Record...'}
              </h2>
              <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 font-mono">
                <span>{form?.studentIdCode || `USER-${userId}`}</span>
                {form?.admissionApplicationId && <span>· {form.admissionApplicationId}</span>}
                {form && (
                  <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                    {form.approvalStatus}
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-5 pt-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-2 bg-white dark:bg-slate-900 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setSection('info')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 border-b-2 cursor-pointer transition-colors ${
              section === 'info'
                ? 'border-[#0B2447] dark:border-sky-400 text-[#0B2447] dark:text-sky-300'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{isBn ? 'তথ্য সংশোধন ও সিঙ্ক' : 'Correct Information & Sync'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('photo')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 border-b-2 cursor-pointer transition-colors ${
              section === 'photo'
                ? 'border-[#0B2447] dark:border-sky-400 text-[#0B2447] dark:text-sky-300'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{isBn ? 'ছবি পরিবর্তন / সংযুক্তি' : 'Replace / Assign Photo'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('history')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 border-b-2 cursor-pointer transition-colors ${
              section === 'history'
                ? 'border-[#0B2447] dark:border-sky-400 text-[#0B2447] dark:text-sky-300'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>
              {isBn ? 'অডিট লগ ও সনদ/আইডি' : 'Audit Trail & Documents'} ({data?.auditHistory.length ?? 0})
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {localError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{localError}</span>
            </div>
          )}

          {loading || !form || !data ? (
            <div className="py-12 text-center text-xs text-slate-500">
              {isBn ? 'শিক্ষার্থীর পূর্ণাঙ্গ রেকর্ড লোড হচ্ছে...' : 'Loading complete student record...'}
            </div>
          ) : (
            <>
              {section === 'info' && (
                <form onSubmit={handleInfoSubmit} className="space-y-4 text-xs">
                  <div className="p-3 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200 leading-relaxed">
                    {isBn
                      ? 'এখান থেকে সংশোধন করলে শিক্ষার্থীর প্রোফাইল, এনরোলমেন্ট, লিংকড ভর্তি ফরম এবং সক্রিয় (VALID) আইডি কার্ড স্বয়ংক্রিয়ভাবে আপডেট হবে। পূর্বের ইস্যুকৃত সনদপত্রের মূল রেকর্ড সংরক্ষিত থাকবে এবং ভবিষ্যতের নতুন সনদপত্রে সংশোধিত তথ্য ব্যবহৃত হবে।'
                      : 'Saving corrections updates the student account, enrollment, linked admission form, and active (VALID) ID Cards immediately. Previously issued certificates preserve their original historical snapshot, while future certificates use the corrected details.'}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">
                        {isBn ? 'পূর্ণ নাম *' : 'Full Name *'}
                      </label>
                      <input
                        required
                        value={form.fullName}
                        onChange={(e) => {
                          setConfirmSave(false);
                          setForm({ ...form, fullName: e.target.value });
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">
                        {isBn ? 'মোবাইল নম্বর *' : 'Mobile Number *'}
                      </label>
                      <input
                        required
                        value={form.mobile}
                        onChange={(e) => {
                          setConfirmSave(false);
                          setForm({ ...form, mobile: e.target.value });
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">
                        {isBn ? 'হোয়াটসঅ্যাপ' : 'WhatsApp'}
                      </label>
                      <input
                        value={form.whatsapp}
                        onChange={(e) => {
                          setConfirmSave(false);
                          setForm({ ...form, whatsapp: e.target.value });
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">
                        {isBn ? 'পিতার নাম' : "Father's Name"}
                      </label>
                      <input
                        value={form.fatherName}
                        onChange={(e) => {
                          setConfirmSave(false);
                          setForm({ ...form, fatherName: e.target.value });
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">
                        {isBn ? 'মাতার নাম' : "Mother's Name"}
                      </label>
                      <input
                        value={form.motherName}
                        onChange={(e) => {
                          setConfirmSave(false);
                          setForm({ ...form, motherName: e.target.value });
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">
                        {isBn ? 'অভিভাবকের নাম' : 'Guardian Name'}
                      </label>
                      <input
                        value={form.guardianName}
                        onChange={(e) => {
                          setConfirmSave(false);
                          setForm({ ...form, guardianName: e.target.value });
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">
                        {isBn ? 'জন্ম তারিখ' : 'Date of Birth'}
                      </label>
                      <input
                        type="date"
                        value={form.dob}
                        onChange={(e) => {
                          setConfirmSave(false);
                          setForm({ ...form, dob: e.target.value });
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">
                        {isBn ? 'শিক্ষাগত যোগ্যতা' : 'Education'}
                      </label>
                      <input
                        value={form.education}
                        onChange={(e) => {
                          setConfirmSave(false);
                          setForm({ ...form, education: e.target.value });
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">
                        {isBn ? 'জরুরি যোগাযোগ' : 'Emergency Contact'}
                      </label>
                      <input
                        value={form.emergencyContact}
                        onChange={(e) => {
                          setConfirmSave(false);
                          setForm({ ...form, emergencyContact: e.target.value });
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">
                        {isBn ? 'এনআইডি / জন্ম নিবন্ধন' : 'NID / Birth Reg No.'}
                      </label>
                      <input
                        value={form.nidOrBirthReg}
                        onChange={(e) => {
                          setConfirmSave(false);
                          setForm({ ...form, nidOrBirthReg: e.target.value });
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold mb-1">
                        {isBn ? 'ঠিকানা' : 'Present Address'}
                      </label>
                      <input
                        value={form.address}
                        onChange={(e) => {
                          setConfirmSave(false);
                          setForm({ ...form, address: e.target.value });
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  </div>

                  {/* Enrollment & Academic Fields */}
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">
                        {isBn ? 'কোর্স' : 'Course'}
                      </label>
                      <select
                        value={form.courseId}
                        onChange={(e) => {
                          setConfirmSave(false);
                          const c = courses.find((item) => item.id === e.target.value);
                          setForm({
                            ...form,
                            courseId: e.target.value,
                            courseTitle: c ? `${c.title.bn} (${c.title.en})` : form.courseTitle,
                          });
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <option value="">-- Keep / Select Course --</option>
                        {courses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title.bn} ({c.title.en})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">
                        {isBn ? 'ব্যাচ কোড' : 'Batch Code'}
                      </label>
                      <input
                        list="admin-correction-batch-list"
                        value={form.batchCode}
                        onChange={(e) => {
                          setConfirmSave(false);
                          setForm({ ...form, batchCode: e.target.value });
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                      />
                      <datalist id="admin-correction-batch-list">
                        {batches.map((b) => (
                          <option key={String(b.id)} value={String(b.batch_code)} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">
                        {isBn ? 'ভর্তির তারিখ' : 'Admission Date'}
                      </label>
                      <input
                        type="date"
                        value={form.admissionDate.slice(0, 10)}
                        onChange={(e) => {
                          setConfirmSave(false);
                          setForm({ ...form, admissionDate: e.target.value });
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">
                        {isBn ? 'অভ্যন্তরীণ নোট (ঐচ্ছিক)' : 'Internal Admin Note (Optional)'}
                      </label>
                      <input
                        value={form.notes}
                        onChange={(e) => {
                          setConfirmSave(false);
                          setForm({ ...form, notes: e.target.value });
                        }}
                        placeholder="Optional office remark..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1 text-amber-800 dark:text-amber-300">
                        {isBn ? 'সংশোধনের বাধ্যতামূলক কারণ (কমপক্ষে ৫ অক্ষর) *' : 'Mandatory Audit Reason (min 5 chars) *'}
                      </label>
                      <input
                        required
                        minLength={5}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder={
                          isBn
                            ? 'যেমন: শিক্ষার্থীর নামের বানান সংশোধন'
                            : 'e.g. Spelling correction per NID document'
                        }
                        className="w-full px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-slate-950"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                    {confirmSave ? (
                      <div className="w-full p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 flex flex-wrap items-center justify-between gap-3">
                        <span className="font-semibold text-amber-900 dark:text-amber-200">
                          {isBn
                            ? 'নিশ্চিত করুন: সংশোধিত তথ্য পোর্টাল ও সক্রিয় আইডি কার্ডে সংরক্ষণ করতে চান?'
                            : 'Confirm: Save corrections, sync Active ID Cards, and record before/after audit log?'}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmSave(false)}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                          >
                            {isBn ? 'বাতিল' : 'Cancel'}
                          </button>
                          <button
                            type="submit"
                            disabled={saving}
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{saving ? (isBn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : isBn ? 'হ্যাঁ, সংরক্ষণ করুন' : 'Confirm & Save'}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B2447] hover:bg-sky-700 text-white font-semibold cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{isBn ? 'তথ্য সংশোধন ও সিঙ্ক করুন' : 'Review & Save Corrections'}</span>
                      </button>
                    )}
                  </div>
                </form>
              )}

              {section === 'photo' && (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                    <div className="md:col-span-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2 text-center">
                      <div className="font-bold text-slate-700 dark:text-slate-200">
                        {isBn ? 'বর্তমান সংরক্ষিত ছবি' : 'Current Stored Portrait'}
                      </div>
                      <div className="mx-auto w-32 h-40 rounded-xl border border-slate-300 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900 flex items-center justify-center">
                        {form.primaryPhotoId ? (
                          <AuthorizedImage
                            src={`/api/photos/${form.primaryPhotoId}/image`}
                            token={token}
                            alt={form.fullName}
                            className="w-full h-full object-cover"
                            fallback={<User className="w-8 h-8 text-slate-400" />}
                          />
                        ) : (
                          <div className="text-center p-2 text-slate-400">
                            <User className="w-8 h-8 mx-auto mb-1" />
                            <span>{isBn ? 'কোনো ছবি নেই' : 'No Photo Yet'}</span>
                          </div>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {form.primaryPhotoId
                          ? `Photo #${form.primaryPhotoId} (${form.primaryPhotoStatus || 'approved'})`
                          : isBn
                            ? 'প্রথমবার ছবি যুক্ত করা যাবে'
                            : 'Supports assigning first official photo'}
                      </div>
                    </div>

                    <div className="md:col-span-8 space-y-3">
                      <StudentPhotoCropper
                        lang={lang}
                        value={photoCrop}
                        onChange={setPhotoCrop}
                        required={false}
                        label={
                          isBn
                            ? 'নতুন পোর্ট্রেট ছবি আপলোড ও ক্রপ করুন (৩:৪)'
                            : 'Upload & Crop New Portrait Photograph (3:4)'
                        }
                      />
                      <div>
                        <label className="block font-semibold mb-1">
                          {isBn ? 'ছবি আপডেটের কারণ' : 'Audit Reason / Note'}
                        </label>
                        <input
                          value={photoReason}
                          onChange={(e) => setPhotoReason(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={savingPhoto || !photoCrop?.croppedDataUrl}
                        onClick={() => void handlePhotoUpload()}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <Camera className="w-4 h-4" />
                        <span>
                          {savingPhoto
                            ? isBn
                              ? 'আপলোড হচ্ছে...'
                              : 'Uploading...'
                            : isBn
                              ? 'নতুন ছবি সংরক্ষণ ও আইডি কার্ডে সিঙ্ক করুন'
                              : 'Save & Sync New Photo'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {section === 'history' && (
                <div className="space-y-5 text-xs">
                  {/* Active ID Cards & Historical Certificates */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <h3 className="font-bold text-[#0B2447] dark:text-white flex items-center gap-1.5">
                        <FileCheck className="w-4 h-4 text-sky-600" />
                        <span>{isBn ? 'আইডি কার্ড রেকর্ডসমূহ' : 'Student ID Cards'} ({data.idCards.length})</span>
                      </h3>
                      {data.idCards.length === 0 ? (
                        <p className="text-slate-500">No ID cards generated yet.</p>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {data.idCards.map((c) => (
                            <div key={String(c.id)} className="py-2 flex items-center justify-between gap-2">
                              <div>
                                <div className="font-semibold">{String(c.full_name)}</div>
                                <div className="text-slate-500 font-mono text-[11px]">
                                  {String(c.qr_token)} · Batch {String(c.batch_code)} · Photo #{String(c.photo_id || 'none')}
                                </div>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded font-semibold ${
                                  String(c.status) === 'VALID'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {String(c.status)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <h3 className="font-bold text-[#0B2447] dark:text-white flex items-center gap-1.5">
                        <FileCheck className="w-4 h-4 text-emerald-600" />
                        <span>
                          {isBn ? 'ইস্যুকৃত সনদপত্র (ঐতিহাসিক স্ন্যাপশট)' : 'Issued Certificates (Historical Snapshot)'} ({data.certificates.length})
                        </span>
                      </h3>
                      {data.certificates.length === 0 ? (
                        <p className="text-slate-500">No certificates issued yet.</p>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {data.certificates.map((cert) => (
                            <div key={String(cert.id)} className="py-2">
                              <div className="font-semibold">
                                {String(cert.student_name)} — <span className="font-mono">{String(cert.serial)}</span>
                              </div>
                              <div className="text-slate-500 text-[11px]">
                                {String(cert.course_title)} · Issued {String(cert.issue_date)} · Grade {String(cert.grade)} · Photo #{String(cert.photo_id || 'none')} ({String(cert.status)})
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Field-Level Audit History */}
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                    <h3 className="font-bold text-[#0B2447] dark:text-white">
                      {isBn ? 'তথ্য ও ছবি সংশোধনের অডিট ইতিহাস' : 'Field-Level Correction & Photo Audit History'}
                    </h3>
                    {data.auditHistory.length === 0 ? (
                      <p className="text-slate-500">
                        {isBn ? 'এখনো কোনো সংশোধনের রেকর্ড নেই।' : 'No corrections logged for this student yet.'}
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {data.auditHistory.map((log) => {
                          const parsed = parseAuditDetails(log.details);
                          const diffs = parsed.changedFields ? Object.entries(parsed.changedFields) : [];
                          return (
                            <div
                              key={String(log.id)}
                              className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-bold text-[#0B2447] dark:text-sky-300">
                                  {String(log.action)}
                                </span>
                                <span className="font-mono text-[11px] text-slate-500">
                                  {String(log.actor_name)} · {String(log.created_at)}
                                </span>
                              </div>
                              {parsed.reason && (
                                <div className="text-slate-700 dark:text-slate-300">
                                  <strong>Reason:</strong> {parsed.reason}
                                </div>
                              )}
                              {diffs.length > 0 && (
                                <div className="overflow-x-auto">
                                  <table className="w-full text-left border-collapse text-[11px]">
                                    <thead>
                                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                                        <th className="py-1 pr-3">Field</th>
                                        <th className="py-1 pr-3">Before</th>
                                        <th className="py-1">After</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {diffs.map(([field, val]) => (
                                        <tr
                                          key={field}
                                          className="border-b border-slate-100 dark:border-slate-800/60"
                                        >
                                          <td className="py-1 pr-3 font-mono font-semibold">{field}</td>
                                          <td className="py-1 pr-3 text-red-700 dark:text-red-400">
                                            {val.before || '—'}
                                          </td>
                                          <td className="py-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                                            {val.after || '—'}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                              {parsed.newPhotoId && (
                                <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                                  Photo ID: {parsed.oldPhotoId ?? 'none'} → {parsed.newPhotoId}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
