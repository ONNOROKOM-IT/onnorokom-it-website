import { FormEvent, useEffect, useState } from 'react';
import { Award, KeyRound, Lock, ShieldCheck, Smartphone, UserCog } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { AdminAccountSummary, Language } from '../types/onnorokom';
import { PortalUser } from './PortalAuthPage';

interface AdminAccountSecurityPanelProps {
  lang: Language;
  token: string;
  user: PortalUser;
  onUserUpdated: (updated: PortalUser) => void;
  onNotify: (msg: string) => void;
  onError: (err: unknown) => void;
}

interface ActiveChallenge {
  challengeId: number;
  purpose: 'update_identity' | 'change_password';
  maskedMobile: string;
  verificationCode: string;
  expiresAt: number;
}

export function AdminAccountSecurityPanel({
  lang,
  token,
  user,
  onUserUpdated,
  onNotify,
  onError,
}: AdminAccountSecurityPanelProps) {
  const isBn = lang === 'bn';
  const [account, setAccount] = useState<AdminAccountSummary | null>(null);

  // Identity Update State
  const [fullName, setFullName] = useState(user.fullName);
  const [mobile, setMobile] = useState(user.mobile);
  const [idCurrPass, setIdCurrPass] = useState('');
  const [idOtp, setIdOtp] = useState('');
  const [idChallenge, setIdChallenge] = useState<ActiveChallenge | null>(null);
  const [idBusy, setIdBusy] = useState(false);

  // Password Change State
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwOtp, setPwOtp] = useState('');
  const [pwChallenge, setPwChallenge] = useState<ActiveChallenge | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  useEffect(() => {
    apiRequest<{ account: AdminAccountSummary }>('/api/admin/account', { token })
      .then((res) => {
        if (res.account) {
          setAccount(res.account);
          setFullName(res.account.fullName);
          setMobile(res.account.mobile);
        }
      })
      .catch(() => {});
  }, [token]);

  const requestOtp = async (purpose: 'update_identity' | 'change_password') => {
    try {
      const res = await apiRequest<{
        ok: boolean;
        challengeId: number;
        purpose: 'update_identity' | 'change_password';
        maskedMobile: string;
        expiresAt: number;
        verificationCode: string;
      }>('/api/admin/account/request-otp', {
        method: 'POST',
        token,
        body: {
          purpose,
          targetMobile: purpose === 'update_identity' ? mobile : account?.mobile || user.mobile,
        },
      });
      if (purpose === 'update_identity') {
        setIdChallenge(res);
      } else {
        setPwChallenge(res);
      }
      onNotify(
        isBn
          ? `নিরাপত্তা যাচাইয়ের ৬-অঙ্কের OTP কোড তৈরি হয়েছে (${res.maskedMobile})।`
          : `6-digit security verification code generated for ${res.maskedMobile}.`,
      );
    } catch (err) {
      onError(err);
    }
  };

  const handleSaveIdentity = async (e: FormEvent) => {
    e.preventDefault();
    setIdBusy(true);
    try {
      const res = await apiRequest<{ ok: boolean; user: PortalUser }>(
        '/api/admin/account/identity',
        {
          method: 'PUT',
          token,
          body: {
            fullName,
            mobile,
            currentPassword: idCurrPass,
            challengeId: idChallenge?.challengeId,
            otpCode: idOtp,
          },
        },
      );
      if (res.user) {
        onUserUpdated(res.user);
        setAccount((prev) =>
          prev
            ? { ...prev, fullName: res.user.fullName, mobile: res.user.mobile }
            : prev,
        );
      }
      setIdCurrPass('');
      setIdOtp('');
      setIdChallenge(null);
      onNotify(
        isBn
          ? 'সুপার অ্যাডমিন অ্যাকাউন্টের নাম ও মোবাইল নম্বর সফলভাবে হালনাগাদ হয়েছে। অফিসিয়াল সিইও স্বাক্ষর (MUHAMMAD HIRA) অপরিবর্তিত রয়েছে।'
          : 'Super Admin login identity updated securely. Official CEO signature branding (MUHAMMAD HIRA) remains preserved.',
      );
    } catch (err) {
      onError(err);
    } finally {
      setIdBusy(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (pwNew.length < 8) {
      onError(
        new Error(
          isBn
            ? 'নতুন সুপার অ্যাডমিন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।'
            : 'New Super Admin password must be at least 8 characters.',
        ),
      );
      return;
    }
    if (pwNew !== pwConfirm) {
      onError(
        new Error(
          isBn
            ? 'নতুন পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মেলেনি।'
            : 'New password and confirmation do not match.',
        ),
      );
      return;
    }
    setPwBusy(true);
    try {
      await apiRequest('/api/admin/account/password', {
        method: 'POST',
        token,
        body: {
          currentPassword: pwCurrent,
          newPassword: pwNew,
          challengeId: pwChallenge?.challengeId,
          otpCode: pwOtp,
        },
      });
      setPwCurrent('');
      setPwNew('');
      setPwConfirm('');
      setPwOtp('');
      setPwChallenge(null);
      onNotify(
        isBn
          ? 'সুপার অ্যাডমিন পাসওয়ার্ড OTP যাচাইকরণের মাধ্যমে সফলভাবে পরিবর্তিত হয়েছে।'
          : 'Super Admin password updated securely with OTP confirmation.',
      );
    } catch (err) {
      onError(err);
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0B2447] text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0B2447] dark:text-white">
              {isBn
                ? 'সুপার অ্যাডমিন অ্যাকাউন্ট আইডেন্টিটি ও নিরাপত্তা সেটিংস'
                : 'Super Admin Account Identity & Security Settings'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isBn
                ? 'বর্তমান পাসওয়ার্ড ও ৬-অঙ্কের OTP যাচাই ছাড়া অ্যাডমিনের মোবাইল বা পাসওয়ার্ড পরিবর্তন করা যাবে না।'
                : 'Requires current password + 6-digit OTP verification before changing Super Admin mobile, username, or password.'}
            </p>
          </div>
        </div>
        <div className="text-xs font-mono px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300">
          {account?.fullName || user.fullName} · {account?.mobile || user.mobile} · {account?.studentIdCode || 'OIT-CEO-001'}
        </div>
      </div>

      {/* Branding Separation Assurance Notice */}
      <div className="p-3.5 rounded-lg bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-xs text-slate-700 dark:text-slate-200 flex items-start gap-2.5">
        <Award className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
        <div>
          <strong className="text-[#0B2447] dark:text-sky-300">
            {isBn
              ? 'অফিসিয়াল সিইও ডকুমেন্ট ব্র্যান্ডিং সুরক্ষিত:'
              : 'Official CEO Branding Strictly Preserved:'}
          </strong>{' '}
          {isBn
            ? 'অ্যাডমিন লগইন নাম/নম্বর পরিবর্তন করলেও সার্টিফিকেট, স্টুডেন্ট আইডি কার্ড, ভর্তি ফরম ও PDF ডকুমেন্টে অফিসিয়াল স্বাক্ষর "MUHAMMAD HIRA — CEO – ONNOROKOM IT" হিসেবেই থাকবে (সিএমএস ব্র্যান্ডিং সেকশন থেকে আলাদাভাবে নিয়ন্ত্রিত)।'
            : 'Updating Super Admin login credentials does NOT alter official CEO signature ("MUHAMMAD HIRA / CEO – ONNOROKOM IT") on certificates, ID cards, admission forms, and PDFs.'}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Form 1: Identity & Mobile Update */}
        <form
          onSubmit={handleSaveIdentity}
          className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-3 text-xs"
        >
          <div className="flex items-center gap-2 font-bold text-sm text-[#0B2447] dark:text-white">
            <UserCog className="w-4 h-4 text-sky-600" />
            <span>{isBn ? 'অ্যাডমিন ইউজারনেম ও মোবাইল নম্বর পরিবর্তন' : 'Update Admin Username & Mobile'}</span>
          </div>

          <div>
            <label className="block font-semibold mb-1">
              {isBn ? 'অ্যাডমিন প্রদর্শন নাম / ইউজারনেম *' : 'Admin Display Name / Username *'}
            </label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">
              {isBn ? 'অ্যাডমিন মোবাইল নম্বর *' : 'Admin Mobile Number *'}
            </label>
            <input
              required
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className="w-full px-3 py-2 rounded-lg font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">
              {isBn ? 'বর্তমান পাসওয়ার্ড নিশ্চিত করুন *' : 'Current Password Confirmation *'}
            </label>
            <input
              type="password"
              required
              value={idCurrPass}
              onChange={(e) => setIdCurrPass(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void requestOtp('update_identity')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-sky-300 bg-sky-50 dark:bg-sky-950/50 text-[#0B2447] dark:text-sky-300 font-semibold cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>{isBn ? '৬-অঙ্কের OTP তৈরি করুন' : 'Generate 6-Digit OTP'}</span>
            </button>
            {idChallenge && (
              <span className="px-2.5 py-1 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 font-mono text-emerald-800 dark:text-emerald-300">
                OTP ({idChallenge.maskedMobile}): <strong>{idChallenge.verificationCode}</strong>
              </span>
            )}
          </div>

          {idChallenge && (
            <div>
              <label className="block font-semibold mb-1">
                {isBn ? '৬-অঙ্কের OTP কোড লিখুন *' : 'Enter 6-Digit OTP Code *'}
              </label>
              <input
                required
                value={idOtp}
                onChange={(e) => setIdOtp(e.target.value)}
                placeholder="6-digit code"
                className="w-full px-3 py-2 rounded-lg font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={idBusy}
            className="w-full py-2.5 px-4 rounded-lg bg-[#0B2447] hover:bg-sky-700 text-white font-semibold cursor-pointer disabled:opacity-50"
          >
            {idBusy
              ? isBn
                ? 'যাচাই ও সংরক্ষণ হচ্ছে...'
                : 'Verifying & Saving...'
              : isBn
                ? 'অ্যাডমিন আইডেন্টিটি সংরক্ষণ করুন'
                : 'Verify & Save Admin Identity'}
          </button>
        </form>

        {/* Form 2: Secure OTP Password Update */}
        <form
          onSubmit={handleChangePassword}
          className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-3 text-xs"
        >
          <div className="flex items-center gap-2 font-bold text-sm text-[#0B2447] dark:text-white">
            <KeyRound className="w-4 h-4 text-sky-600" />
            <span>{isBn ? 'OTP-সমর্থিত নিরাপদ পাসওয়ার্ড পরিবর্তন' : 'OTP-Confirmed Password Security'}</span>
          </div>

          <div>
            <label className="block font-semibold mb-1">
              {isBn ? 'বর্তমান পাসওয়ার্ড *' : 'Current Password *'}
            </label>
            <input
              type="password"
              required
              value={pwCurrent}
              onChange={(e) => setPwCurrent(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold mb-1">
                {isBn ? 'নতুন পাসওয়ার্ড (৮+ অক্ষর) *' : 'New Password (8+ chars) *'}
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={pwNew}
                onChange={(e) => setPwNew(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">
                {isBn ? 'নতুন পাসওয়ার্ড নিশ্চিত করুন *' : 'Confirm New Password *'}
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={pwConfirm}
                onChange={(e) => setPwConfirm(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void requestOtp('change_password')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-sky-300 bg-sky-50 dark:bg-sky-950/50 text-[#0B2447] dark:text-sky-300 font-semibold cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>{isBn ? 'পাসওয়ার্ড OTP তৈরি করুন' : 'Generate Password OTP'}</span>
            </button>
            {pwChallenge && (
              <span className="px-2.5 py-1 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 font-mono text-emerald-800 dark:text-emerald-300">
                OTP ({pwChallenge.maskedMobile}): <strong>{pwChallenge.verificationCode}</strong>
              </span>
            )}
          </div>

          <div>
            <label className="block font-semibold mb-1">
              {isBn ? '৬-অঙ্কের OTP কোড লিখুন *' : '6-Digit OTP Verification Code *'}
            </label>
            <input
              required
              value={pwOtp}
              onChange={(e) => setPwOtp(e.target.value)}
              placeholder="Generate & enter 6-digit OTP"
              className="w-full px-3 py-2 rounded-lg font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <button
            type="submit"
            disabled={pwBusy || !pwChallenge}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>
              {pwBusy
                ? isBn
                  ? 'হালনাগাদ হচ্ছে...'
                  : 'Updating...'
                : isBn
                  ? 'OTP যাচাই করে পাসওয়ার্ড পরিবর্তন করুন'
                  : 'Verify OTP & Update Password'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
