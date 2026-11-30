import { FormEvent, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { ASSETS, INSTITUTION_INFO } from '../data/onnorokomData';
import { ApiError, apiRequest } from '../lib/api';
import { Language } from '../types/onnorokom';

export interface PortalUser {
  id: number;
  fullName: string;
  mobile: string;
  role: 'super_admin' | 'teacher' | 'trainee' | 'guardian' | 'staff';
  approvalStatus: 'pending' | 'approved' | 'suspended' | 'rejected';
  profileCompleted: boolean;
  studentIdCode: string | null;
}

export type AuthViewMode = 'login' | 'register' | 'forgot' | 'setup_admin';

interface PortalAuthPageProps {
  lang: Language;
  initialMode?: 'login' | 'register' | 'forgot';
  onAuthenticated: (token: string, user: PortalUser) => void;
}

function formatAuthError(err: unknown, lang: Language): string {
  const isBn = lang === 'bn';
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'ADMIN_SETUP_REQUIRED':
        return isBn
          ? 'সুপার অ্যাডমিনের পাসওয়ার্ড এখনো সেট করা হয়নি। নিচের ফর্মে নতুন পাসওয়ার্ড সেট করে লগইন করুন।'
          : err.message;
      case 'ADMIN_ALREADY_CONFIGURED':
        return isBn
          ? 'সুপার অ্যাডমিনের পাসওয়ার্ড আগে থেকেই সেট করা আছে। অনুগ্রহ করে লগইন ট্যাবে গিয়ে পাসওয়ার্ড দিয়ে প্রবেশ করুন।'
          : err.message;
      case 'ADMIN_IDENTITY_MISMATCH':
        return isBn
          ? 'অ্যাডমিনের নাম ও মোবাইল নম্বর সিস্টেমের নির্ধারিত সুপার অ্যাডমিন তথ্যের সাথে মিলতে হবে।'
          : err.message;
      case 'WEAK_ADMIN_PASSWORD':
        return isBn
          ? 'সুপার অ্যাডমিনের পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।'
          : err.message;
      case 'INVALID_CREDENTIALS':
        return isBn
          ? 'পূর্ণ নাম, মোবাইল নম্বর অথবা পাসওয়ার্ড মেলেনি। সঠিক তথ্য দিয়ে আবার চেষ্টা করুন।'
          : err.message;
      case 'ACCOUNT_LOCKED':
        return isBn
          ? 'অনেকবার ভুল পাসওয়ার্ড দেওয়ার কারণে অ্যাকাউন্টটি সাময়িকভাবে লক করা হয়েছে। ১০ মিনিট পর আবার চেষ্টা করুন।'
          : err.message;
      case 'ACCOUNT_SUSPENDED':
        return isBn
          ? 'এই অ্যাকাউন্টটি সাময়িকভাবে স্থগিত বা বাতিল করা হয়েছে। অফিস নম্বরে (01861-298104) যোগাযোগ করুন।'
          : err.message;
      case 'DUPLICATE_MOBILE':
        return isBn
          ? 'এই মোবাইল নম্বর দিয়ে আগেই একটি অ্যাকাউন্ট খোলা আছে। অনুগ্রহ করে লগইন করুন অথবা পাসওয়ার্ড ভুলে গেলে রিসেট করুন।'
          : err.message;
      case 'INVALID_REGISTRATION_INPUT':
        return isBn
          ? 'পূর্ণ নাম, সঠিক মোবাইল নম্বর এবং কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।'
          : err.message;
      case 'MISSING_LOGIN_FIELDS':
        return isBn
          ? 'লগইনের জন্য পূর্ণ নাম, মোবাইল নম্বর এবং পাসওয়ার্ড তিনটিই পূরণ করুন।'
          : err.message;
      case 'ADMIN_RECOVERY_RESTRICTED':
        return isBn
          ? 'নিরাপত্তার কারণে সুপার অ্যাডমিন পাসওয়ার্ড পাবলিক ফর্ম থেকে রিসেট করা যায় না। প্রোজেক্ট Secrets-এ ADMIN_INITIAL_PASSWORD আপডেট করুন অথবা ড্যাশবোর্ডে লগইন করে Change Password ব্যবহার করুন।'
          : err.message;
      case 'INVALID_RECOVERY_CODE':
        return isBn
          ? 'রিকভারি কোড বা অ্যাকাউন্টের তথ্য সঠিক নয় অথবা মেয়াদ শেষ হয়েছে। অ্যাডমিনের কাছ থেকে নতুন কোড নিন।'
          : err.message;
      case 'CSRF_FAILED':
        return isBn
          ? 'নিরাপত্তা যাচাই ব্যর্থ হয়েছে। অনুগ্রহ করে পেজটি রিফ্রেশ করে আবার চেষ্টা করুন।'
          : err.message;
      default:
        break;
    }

    if (err.status === 403) {
      return isBn
        ? 'অনুমতি সংক্রান্ত সমস্যা (৪০৩): অনুগ্রহ করে আপনার অ্যাকাউন্ট স্ট্যাটাস ও তথ্য যাচাই করে আবার চেষ্টা করুন।'
        : err.message;
    }
    if (err.status === 401) {
      return isBn
        ? 'পূর্ণ নাম, মোবাইল নম্বর অথবা পাসওয়ার্ড সঠিক নয়।'
        : err.message;
    }
    if (err.status === 429) {
      return isBn
        ? 'অতিরিক্ত চেষ্টা করা হয়েছে। অনুগ্রহ করে ১ মিনিট অপেক্ষা করে আবার চেষ্টা করুন।'
        : err.message;
    }
    return err.message;
  }

  if (err instanceof Error) {
    if (err.message.toLowerCase().includes('failed to fetch')) {
      return isBn
        ? 'সার্ভারের সাথে সংযোগ পাওয়া যাচ্ছে না। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।'
        : 'Cannot reach authentication server. Please try again.';
    }
    return err.message;
  }
  return isBn ? 'লগইন সম্পন্ন করা যায়নি।' : 'Authentication failed.';
}

export function PortalAuthPage({
  lang,
  initialMode = 'login',
  onAuthenticated,
}: PortalAuthPageProps) {
  const [mode, setMode] = useState<AuthViewMode>(initialMode);
  const [forgotStep, setForgotStep] = useState<'request' | 'redeem'>('request');
  const [adminSetupRequired, setAdminSetupRequired] = useState(false);
  const [adminIdentity, setAdminIdentity] = useState<{ adminName: string; adminMobile: string }>({
    adminName: 'ONNOROKOM-IT',
    adminMobile: '01861298104',
  });

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [regRole, setRegRole] = useState<'trainee' | 'teacher'>('trainee');

  const [resetReason, setResetReason] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
    setInfoMsg(null);
  }, [initialMode]);

  useEffect(() => {
    apiRequest<{ adminSetupRequired: boolean; adminName?: string; adminMobile?: string }>(
      '/api/auth/status',
    )
      .then((res) => {
        setAdminSetupRequired(res.adminSetupRequired);
        if (res.adminName || res.adminMobile) {
          setAdminIdentity({
            adminName: res.adminName || 'ONNOROKOM-IT',
            adminMobile: res.adminMobile || '01861298104',
          });
        }
      })
      .catch(() => {
        // Ignore auth status fetch error
      });
  }, []);

  const switchMode = (nextMode: AuthViewMode) => {
    setMode(nextMode);
    setError(null);
    setInfoMsg(null);
    setPassword('');
    setConfirmPassword('');
    if (nextMode === 'setup_admin') {
      setFullName(adminIdentity.adminName);
      setMobile(adminIdentity.adminMobile);
    } else if (nextMode === 'register') {
      setFullName('');
      setMobile('');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);

    if ((mode === 'register' || (mode === 'forgot' && forgotStep === 'redeem') || mode === 'setup_admin') && password !== confirmPassword) {
      setError(
        lang === 'bn'
          ? 'পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মেলেনি।'
          : 'Password and Confirm Password do not match.',
      );
      return;
    }

    setLoading(true);
    try {
      if (mode === 'setup_admin') {
        const res = await apiRequest<{ token: string; user: PortalUser }>(
          '/api/auth/setup-admin',
          {
            method: 'POST',
            body: { fullName, mobile, password },
          },
        );
        onAuthenticated(res.token, res.user);
      } else if (mode === 'register') {
        const res = await apiRequest<{ token: string; user: PortalUser }>(
          '/api/auth/register',
          {
            method: 'POST',
            body: { fullName, mobile, password, role: regRole },
          },
        );
        onAuthenticated(res.token, res.user);
      } else if (mode === 'forgot') {
        if (forgotStep === 'request') {
          const res = await apiRequest<{ ok: boolean; message: string }>(
            '/api/auth/forgot-password',
            {
              method: 'POST',
              body: { fullName, mobile, reason: resetReason },
            },
          );
          setInfoMsg(res.message);
          setForgotStep('redeem');
        } else {
          const res = await apiRequest<{ ok: boolean; message: string }>(
            '/api/auth/reset-password',
            {
              method: 'POST',
              body: { fullName, mobile, recoveryCode, newPassword: password },
            },
          );
          setMode('login');
          setPassword('');
          setConfirmPassword('');
          setRecoveryCode('');
          setInfoMsg(res.message);
        }
      } else {
        const res = await apiRequest<{ token: string; user: PortalUser }>(
          '/api/auth/login',
          {
            method: 'POST',
            body: { fullName, mobile, password },
          },
        );
        onAuthenticated(res.token, res.user);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ADMIN_SETUP_REQUIRED') {
        setAdminSetupRequired(true);
        setMode('setup_admin');
        setFullName(adminIdentity.adminName);
        setMobile(adminIdentity.adminMobile);
        setPassword('');
        setConfirmPassword('');
      } else if (err instanceof ApiError && err.code === 'ADMIN_ALREADY_CONFIGURED') {
        setAdminSetupRequired(false);
        setMode('login');
        setFullName(adminIdentity.adminName);
        setMobile(adminIdentity.adminMobile);
        setPassword('');
        setConfirmPassword('');
      }
      setError(formatAuthError(err, lang));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="py-12 lg:py-16 bg-[#F8FAFC] dark:bg-slate-950 min-h-[78vh]">
      <div className="max-w-lg mx-auto px-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6 shadow-xs">
          {/* Header */}
          <div className="flex items-center gap-3">
            <img
              src={ASSETS.logo}
              alt="ONNOROKOM IT Official Logo"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-lg object-contain bg-white border border-slate-200 shrink-0"
            />
            <div>
              <h1 className="text-xl font-bold text-[#0B2447] dark:text-white">
                {lang === 'bn'
                  ? 'অন্যরকম আইটি — পোর্টাল লগইন ও নিবন্ধন'
                  : 'ONNOROKOM IT — Portal Login & Registration'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'পূর্ণ নাম + মোবাইল নম্বর + পাসওয়ার্ড (SMS OTP ছাড়া)'
                  : 'Full Name + Mobile Number + Password (No SMS OTP)'}
              </p>
            </div>
          </div>

          {/* First-Time Admin Setup Prompt Banner */}
          {adminSetupRequired && mode !== 'setup_admin' && (
            <div className="p-3.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 flex items-center justify-between gap-3 text-xs">
              <div className="text-slate-700 dark:text-slate-200">
                <strong className="text-[#0B2447] dark:text-sky-300">
                  {lang === 'bn'
                    ? 'সুপার অ্যাডমিন পাসওয়ার্ড সেটআপ বাকি আছে'
                    : 'First-Time Super Admin Setup Required'}
                </strong>
                <div className="text-slate-500 dark:text-slate-400">
                  {adminIdentity.adminName} ({adminIdentity.adminMobile})
                </div>
              </div>
              <button
                type="button"
                onClick={() => switchMode('setup_admin')}
                className="px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white font-semibold shrink-0 cursor-pointer"
              >
                {lang === 'bn' ? 'অ্যাডমিন সেটআপ' : 'Setup Admin'}
              </button>
            </div>
          )}

          {/* Mode Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`py-2 rounded-md transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              {lang === 'bn' ? 'লগইন (Login)' : 'Login'}
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`py-2 rounded-md transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              {lang === 'bn' ? 'নতুন নিবন্ধন' : 'New Registration'}
            </button>
            <button
              type="button"
              onClick={() => {
                setForgotStep('request');
                switchMode('forgot');
              }}
              className={`py-2 rounded-md transition-colors cursor-pointer ${
                mode === 'forgot'
                  ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              {lang === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot Password'}
            </button>
          </div>

          {mode === 'setup_admin' && (
            <div className="p-3.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-xs text-slate-700 dark:text-slate-200 space-y-1">
              <div className="font-bold flex items-center justify-between text-[#0B2447] dark:text-sky-300">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {lang === 'bn'
                      ? 'প্রথমবার সুপার অ্যাডমিন পাসওয়ার্ড সেটআপ'
                      : 'First-Time Super Admin Credential Setup'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span>{lang === 'bn' ? 'ফিরুন' : 'Back'}</span>
                </button>
              </div>
              <p>
                {lang === 'bn'
                  ? `${adminIdentity.adminName} (${adminIdentity.adminMobile}) সুপার অ্যাডমিন অ্যাকাউন্টের জন্য কমপক্ষে ৮ অক্ষরের শক্তিশালী পাসওয়ার্ড সেট করুন।`
                  : `Configure the initial password (min 8 characters) for Super Admin ${adminIdentity.adminName} (${adminIdentity.adminMobile}). Stored hashed on the server.`}
              </p>
            </div>
          )}

          {infoMsg && (
            <div
              role="status"
              className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs sm:text-sm text-emerald-800 dark:text-emerald-300 flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs sm:text-sm text-red-800 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {mode === 'forgot' && (
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setForgotStep('request')}
                className={`px-3 py-1.5 rounded-md border cursor-pointer ${
                  forgotStep === 'request'
                    ? 'bg-[#0B2447] text-white border-[#0B2447]'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {lang === 'bn' ? '১. রিসেট অনুরোধ' : '1. Request Reset'}
              </button>
              <button
                type="button"
                onClick={() => setForgotStep('redeem')}
                className={`px-3 py-1.5 rounded-md border cursor-pointer ${
                  forgotStep === 'redeem'
                    ? 'bg-[#0B2447] text-white border-[#0B2447]'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {lang === 'bn' ? '২. রিকভারি কোড ব্যবহার' : '2. Use Recovery Code'}
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* 1. Full Name */}
            <div>
              <label
                htmlFor="auth-full-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                {lang === 'bn' ? 'পূর্ণ নাম (Full Name) *' : 'Full Name *'}
              </label>
              <input
                id="auth-full-name"
                type="text"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={
                  mode === 'setup_admin'
                    ? adminIdentity.adminName
                    : lang === 'bn'
                      ? 'আপনার নিবন্ধিত পূর্ণ নাম'
                      : 'Enter your full name'
                }
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>

            {/* 2. Mobile Number */}
            <div>
              <label
                htmlFor="auth-mobile"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                {lang === 'bn' ? 'মোবাইল নম্বর (Mobile Number) *' : 'Mobile Number *'}
              </label>
              <input
                id="auth-mobile"
                type="tel"
                required
                autoComplete="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>

            {/* Registration Role */}
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-role"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  {lang === 'bn' ? 'অ্যাকাউন্টের ধরন (Role) *' : 'Account Role *'}
                </label>
                <select
                  id="auth-role"
                  value={regRole}
                  onChange={(e) =>
                    setRegRole(e.target.value === 'teacher' ? 'teacher' : 'trainee')
                  }
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="trainee">
                    {lang === 'bn' ? 'শিক্ষার্থী (Trainee / Student)' : 'Trainee / Student'}
                  </option>
                  <option value="teacher">
                    {lang === 'bn' ? 'প্রশিক্ষক (Teacher / Instructor)' : 'Teacher / Instructor'}
                  </option>
                </select>
              </div>
            )}

            {/* Forgot Password: Step 1 Optional Reason */}
            {mode === 'forgot' && forgotStep === 'request' && (
              <div>
                <label
                  htmlFor="auth-reset-reason"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  {lang === 'bn' ? 'সংক্ষিপ্ত তথ্য / ব্যাচ (ঐচ্ছিক)' : 'Batch or Verification Note (Optional)'}
                </label>
                <input
                  id="auth-reset-reason"
                  type="text"
                  value={resetReason}
                  onChange={(e) => setResetReason(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: ব্যাচ BC-2605, পাসওয়ার্ড ভুলে গেছি' : 'e.g. Batch BC-2605'}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            )}

            {/* Forgot Password: Step 2 Recovery Code */}
            {mode === 'forgot' && forgotStep === 'redeem' && (
              <div>
                <label
                  htmlFor="auth-recovery-code"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  {lang === 'bn' ? 'অ্যাডমিন রিকভারি কোড *' : 'Admin Recovery Code *'}
                </label>
                <input
                  id="auth-recovery-code"
                  type="text"
                  required
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  placeholder="OIT-XXXXXX"
                  className="w-full px-3.5 py-2.5 text-sm font-mono uppercase rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            )}

            {/* 3. Password */}
            {(mode !== 'forgot' || forgotStep === 'redeem') && (
              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  {mode === 'forgot'
                    ? lang === 'bn'
                      ? 'নতুন পাসওয়ার্ড *'
                      : 'New Password *'
                    : lang === 'bn'
                      ? 'পাসওয়ার্ড (Password) *'
                      : 'Password *'}
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'setup_admin' ? 8 : 6}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 pr-10 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {/* Confirm Password for Register / Setup Admin / Reset */}
            {(mode === 'register' ||
              mode === 'setup_admin' ||
              (mode === 'forgot' && forgotStep === 'redeem')) && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  {lang === 'bn' ? 'পাসওয়ার্ড নিশ্চিত করুন *' : 'Confirm Password *'}
                </label>
                <input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'setup_admin' ? 8 : 6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            )}

            {/* 4. Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#0B2447] hover:bg-sky-700 dark:bg-sky-600 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {mode === 'register' ? (
                <UserPlus className="w-4 h-4" />
              ) : mode === 'setup_admin' || mode === 'forgot' ? (
                <KeyRound className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              <span>
                {loading
                  ? lang === 'bn'
                    ? 'অপেক্ষা করুন...'
                    : 'Processing...'
                  : mode === 'setup_admin'
                    ? lang === 'bn'
                      ? 'সুপার অ্যাডমিন পাসওয়ার্ড সেট ও লগইন করুন'
                      : 'Set Super Admin Password & Login'
                    : mode === 'register'
                      ? lang === 'bn'
                        ? 'নতুন অ্যাকাউন্ট নিবন্ধন করুন'
                        : 'Register Account'
                      : mode === 'forgot'
                        ? forgotStep === 'request'
                          ? lang === 'bn'
                            ? 'পাসওয়ার্ড রিসেট অনুরোধ পাঠান'
                            : 'Request Password Reset'
                          : lang === 'bn'
                            ? 'নতুন পাসওয়ার্ড সেট করুন'
                            : 'Reset Password'
                        : lang === 'bn'
                          ? 'লগইন করুন (Login)'
                          : 'Login to Dashboard'}
              </span>
            </button>
          </form>

          {/* Footer helper links on Login view */}
          {mode === 'login' && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setForgotStep('request');
                  switchMode('forgot');
                }}
                className="text-sky-700 dark:text-sky-400 hover:underline font-medium cursor-pointer"
              >
                {lang === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন? (Forgot Password)' : 'Forgot Password?'}
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="text-[#0B2447] dark:text-white hover:underline font-semibold cursor-pointer"
              >
                {lang === 'bn' ? 'নতুন ব্যবহারকারী নিবন্ধন →' : 'New User Registration →'}
              </button>
            </div>
          )}

          {mode === 'register' && (
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {lang === 'bn'
                ? `নিরাপত্তা নোট: SMS OTP ছাড়াই পাসওয়ার্ড হ্যাশ করে সংরক্ষণ করা হয়। নতুন শিক্ষার্থী বা শিক্ষক অ্যাকাউন্ট সুপার অ্যাডমিন (${adminIdentity.adminName}) অনুমোদন দেওয়ার পর পূর্ণ ড্যাশবোর্ড অ্যাক্সেস পাবে।`
                : `Security Note: Passwords are salted and hashed with scrypt (no SMS OTP). New Trainee and Teacher accounts receive full dashboard access after Super Admin (${adminIdentity.adminName}) approves them.`}
            </p>
          )}

          {mode === 'forgot' && (
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {lang === 'bn'
                ? `SMS OTP বা পেইড SMS ছাড়া পাসওয়ার্ড রিসেট: অনুরোধ পাঠানোর পর অফিস নম্বরে (${INSTITUTION_INFO.publicPhone}) যোগাযোগ করে সুপার অ্যাডমিন (${adminIdentity.adminName})–এর কাছ থেকে ওয়ান-টাইম রিকভারি কোড নিয়ে পাসওয়ার্ড পরিবর্তন করুন।`
                : `No SMS OTP recovery: After submitting a reset request, contact Super Admin ${adminIdentity.adminName} (${INSTITUTION_INFO.publicPhone}) to receive your 30-minute one-time recovery code.`}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
