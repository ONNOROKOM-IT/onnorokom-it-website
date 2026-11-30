import { FormEvent, useEffect, useRef, useState } from 'react';
import { Bell, Bot, Download, Printer, Send, Trash2, User } from 'lucide-react';
import { ASSETS } from '../data/onnorokomData';
import { apiRequest } from '../lib/api';
import {
  getDocumentControl,
  getEffectiveBranding,
  resolveCombinedSocialLandingUrl,
  resolveWebsiteUrl,
  subscribeBranding,
} from '../lib/brandingConfig';
import {
  downloadCertificatePdf,
  downloadStudentIdCardPdf,
  generateQrDataUrl,
} from '../lib/credentialPdf';
import { printTargetElement } from '../lib/printTarget';
import { PortalUser } from './PortalAuthPage';
import { Language, OfficialBrandingConfig } from '../types/onnorokom';
import { AuthorizedImage } from './AuthorizedImage';
import { CeoOfficialSignature } from './CeoOfficialSignature';
import { OfficialLogoWatermark } from './OfficialLogoWatermark';

export function ChatAndNotificationsPanel({
  token,
  user,
  lang = 'en',
  onUnreadChange,
}: {
  token: string;
  user: PortalUser;
  lang?: Language;
  onUnreadChange?: (count: number) => void;
}) {
  const isBn = lang === 'bn';
  const [channel, setChannel] = useState<'batch' | 'support' | 'announcements'>('batch');
  const [messages, setMessages] = useState<
    { id: number; sender_name: string; sender_role: string; message: string; is_deleted: number; created_at: string }[]
  >([]);
  const [notifications, setNotifications] = useState<
    { id: number; title: string; body: string; category: string; is_read?: number; created_at: string }[]
  >([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const loadData = () => {
    apiRequest<{ messages: typeof messages }>(`/api/chat/messages?channel=${channel}`, { token })
      .then((res) => setMessages(res.messages))
      .catch(() => {});
    apiRequest<{ notifications: typeof notifications; unreadCount?: number }>('/api/notifications', { token })
      .then((res) => {
        setNotifications(res.notifications);
        const count =
          typeof res.unreadCount === 'number'
            ? res.unreadCount
            : res.notifications.filter((n) => !n.is_read).length;
        setUnreadCount(count);
        onUnreadChange?.(count);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadData();
  }, [channel, token]);

  const sendMsg = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!text.trim()) return;
    try {
      await apiRequest('/api/chat/messages', {
        method: 'POST',
        token,
        body: { channel, message: text },
      });
      setText('');
      loadData();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to send');
    }
  };

  const deleteMsg = async (id: number) => {
    await apiRequest(`/api/chat/messages/${id}`, { method: 'DELETE', token });
    loadData();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-8 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between min-h-[420px]">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-[#0B2447] dark:text-white">
                {isBn
                  ? 'ক্যাম্পাস চ্যাট (গোপনীয়তার জন্য মোবাইল নম্বর গোপন রাখা হয়েছে)'
                  : 'Campus Chat (Phones Hidden for Privacy)'}
              </h2>
              <p className="text-xs text-slate-500">
                {isBn
                  ? 'অডিও/ভিডিও কল ও পোল: ভবিষ্যৎ ইন্টিগ্রেশনের জন্য পেন্ডিং।'
                  : 'Audio/video calls & polls: Pending future integration.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs max-w-full">
              {(['batch', 'support', 'announcements'] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannel(ch)}
                  className={`px-3 py-1.5 rounded-md capitalize cursor-pointer ${
                    channel === ch
                      ? 'bg-white dark:bg-slate-900 font-semibold text-[#0B2447] dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {isBn
                    ? ch === 'batch'
                      ? 'ব্যাচ'
                      : ch === 'support'
                        ? 'সাপোর্ট'
                        : 'ঘোষণা'
                    : ch}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {messages.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                {isBn
                  ? 'এই চ্যানেলে এখনো কোনো বার্তা নেই। নিচে থেকে কথোপকথন শুরু করুন।'
                  : 'No messages in this channel yet. Start the conversation below.'}
              </p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="text-xs text-slate-500 mb-0.5">
                      <strong className="text-slate-900 dark:text-white">{m.sender_name}</strong> ·{' '}
                      {m.sender_role} · <span className="font-mono">{m.created_at}</span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-200">{m.message}</p>
                  </div>
                  {(user.role === 'super_admin' || m.sender_name === user.fullName) &&
                    !m.is_deleted && (
                      <button
                        type="button"
                        onClick={() => deleteMsg(m.id)}
                        aria-label="Delete message"
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                </div>
              ))
            )}
          </div>
        </div>

        <form onSubmit={sendMsg} className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
          {err && <p className="text-xs text-red-600">{err}</p>}
          <div className="flex gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={`Message #${channel}...`}
              className="flex-1 min-w-0 px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <button
              type="submit"
              className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{isBn ? 'পাঠান' : 'Send'}</span>
            </button>
          </div>
        </form>
      </div>

      <div className="lg:col-span-4 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-[#0B2447] dark:text-white">
            <Bell className="w-4 h-4 text-sky-600" />
            <h3>{isBn ? 'নোটিফিকেশন সেন্টার' : 'Notification Center'}</h3>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-sky-600 text-white">
                {unreadCount} {isBn ? 'নতুন' : 'new'}
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={async () => {
                await apiRequest('/api/notifications/read-all', { method: 'PUT', token });
                loadData();
              }}
              className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
            >
              {isBn ? 'সব পঠিত' : 'Mark All Read'}
            </button>
          )}
        </div>
        <div className="space-y-2.5 max-h-80 overflow-y-auto">
          {notifications.length === 0 ? (
            <p className="text-xs text-slate-500">
              {isBn ? 'কোনো নতুন নোটিফিকেশন নেই।' : 'No recent notifications.'}
            </p>
          ) : (
            notifications.map((n) => {
              const isUnread = !n.is_read;
              return (
                <div
                  key={n.id}
                  className={`p-3 rounded-lg border text-xs space-y-1 ${
                    isUnread
                      ? 'border-sky-300 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30'
                      : 'border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 opacity-80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-slate-900 dark:text-white">{n.title}</div>
                    {isUnread && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/notifications/${n.id}/read`, {
                            method: 'PUT',
                            token,
                          });
                          loadData();
                        }}
                        className="shrink-0 text-[10px] font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        Mark Read
                      </button>
                    )}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{n.body}</p>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export function AiAssistantPanel({ token, lang = 'en' }: { token: string; lang?: Language }) {
  const isBn = lang === 'bn';
  const [mode, setMode] = useState<'advisor' | 'tutor' | 'lesson_draft'>('advisor');
  const [prompt, setPrompt] = useState('');
  const [reply, setReply] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleAsk = async (e: FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);
    setReply(null);
    try {
      const res = await apiRequest<{ reply: string }>('/api/ai/assist', {
        method: 'POST',
        token,
        body: { prompt, mode },
      });
      setReply(res.reply);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Bot className="w-5 h-5 text-sky-600" />
          <div>
            <h2 className="text-lg font-bold text-[#0B2447] dark:text-white">
              {isBn ? 'অন্যরকম আইটি এআই অ্যাসিস্ট্যান্ট' : 'ONNOROKOM IT Grounded AI Assistant'}
            </h2>
            <p className="text-xs text-slate-500">
              {isBn
                ? 'যাচাইকৃত কোর্স, ফি, ব্যাচ ও শিক্ষামূলক নির্দেশনার ওপর ভিত্তি করে উত্তর।'
                : 'Grounded strictly on verified courses, fees, batches, and educational guidance.'}
            </p>
          </div>
        </div>

        <select
          value={mode}
          onChange={(e) => setMode(e.target.value as typeof mode)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        >
          <option value="advisor">{isBn ? 'কোর্স ও ক্যারিয়ার পরামর্শদাতা' : 'Course & Career Advisor'}</option>
          <option value="tutor">{isBn ? 'স্টাডি টিউটর (এক্সেল / কম্পিউটার / এআই)' : 'Study Tutor (Excel / Computer / AI)'}</option>
          <option value="lesson_draft">{isBn ? 'টিচার লেসন ড্রাফট হেল্পার' : 'Teacher Lesson Draft Helper'}</option>
        </select>
      </div>

      <form onSubmit={handleAsk} className="space-y-3">
        <textarea
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={
            isBn
              ? 'বাংলা বা ইংরেজিতে প্রশ্ন করুন (যেমন: এক্সেল মাস্টার ক্লাস কোর্সের ফি ও মেয়াদ কত? অথবা VLOOKUP কীভাবে কাজ করে?)'
              : 'Ask in Bengali or English (e.g., এক্সেল মাস্টার ক্লাস কোর্সের ফি ও মেয়াদ কত? অথবা VLOOKUP কীভাবে কাজ করে?)'
          }
          className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        />
        <button
          type="submit"
          disabled={loading}
          className="px-5 py-2.5 text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer disabled:opacity-50"
        >
          {loading ? (isBn ? 'উত্তর তৈরি হচ্ছে...' : 'Thinking...') : isBn ? 'এআই-কে জিজ্ঞাসা করুন' : 'Ask AI Assistant'}
        </button>
      </form>

      {error && (
        <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
          {error}
        </div>
      )}

      {reply && (
        <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-200">
          {reply}
        </div>
      )}
    </div>
  );
}

export function BrandedIdCard({
  fullName,
  idCode,
  role,
  courseLabel,
  batchCode = 'Main Batch',
  admissionDate,
  issueDate,
  validUntil,
  qrToken,
  photoUrl,
  token,
  status = 'VALID',
  showActions = true,
  overrideBranding,
}: {
  fullName: string;
  idCode: string;
  role: string;
  courseLabel: string;
  batchCode?: string;
  admissionDate?: string;
  issueDate?: string;
  validUntil?: string;
  qrToken?: string;
  photoUrl?: string | null;
  token?: string;
  status?: string;
  showActions?: boolean;
  overrideBranding?: OfficialBrandingConfig;
}) {
  const [liveBranding, setLiveBranding] = useState<OfficialBrandingConfig>(() => getEffectiveBranding());
  const [qrImg, setQrImg] = useState<string>('');
  const [socialQrImg, setSocialQrImg] = useState<string>('');
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [cardSide, setCardSide] = useState<'both' | 'front' | 'back'>('both');
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (overrideBranding) return;
    return subscribeBranding((cfg) => setLiveBranding(cfg));
  }, [overrideBranding]);

  const branding = overrideBranding || liveBranding;
  const layout = branding.idCardLayout;
  const docCtrl = getDocumentControl(branding, 'idCard');
  const websiteUrl = resolveWebsiteUrl(branding);
  const socialHubUrl = resolveCombinedSocialLandingUrl(branding);

  const effectiveQrToken = qrToken || idCode;
  const effectiveAdmission = admissionDate || issueDate || new Date().toISOString().slice(0, 10);
  const effectiveIssue = issueDate || new Date().toISOString().slice(0, 10);

  useEffect(() => {
    const verifyUrl = `${window.location.origin}/#verify-id/${encodeURIComponent(effectiveQrToken)}`;
    generateQrDataUrl(verifyUrl).then(setQrImg).catch(() => {});
  }, [effectiveQrToken]);

  useEffect(() => {
    generateQrDataUrl(socialHubUrl).then(setSocialQrImg).catch(() => {});
  }, [socialHubUrl]);

  const handleDownloadPdf = async () => {
    setDownloading(true);
    setPdfError(null);
    try {
      await downloadStudentIdCardPdf({
        fullName,
        studentIdCode: idCode,
        courseTitle: courseLabel,
        batchCode,
        admissionDate: effectiveAdmission,
        issueDate: effectiveIssue,
        validUntil,
        qrToken: effectiveQrToken,
        photoUrl,
        token,
        roleLabel: role,
        status,
        brandingOverride: branding,
      });
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Unable to generate ID card PDF');
    } finally {
      setDownloading(false);
    }
  };

  const headerThemeClass =
    layout.layoutStyle === 'modern-split'
      ? 'bg-gradient-to-r from-[#0B2447] via-sky-800 to-sky-700 text-white'
      : layout.layoutStyle === 'compact-minimal'
        ? 'bg-slate-900 text-white border-b-2 border-sky-500'
        : 'bg-[#0B2447] text-white';

  return (
    <div className="space-y-3 max-w-[360px] w-full">
      <div className="no-print flex items-center justify-between gap-2 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-lg text-[11px]">
        {(['both', 'front', 'back'] as const).map((side) => (
          <button
            key={side}
            type="button"
            onClick={() => setCardSide(side)}
            className={`flex-1 py-1.5 px-2 rounded-md font-semibold cursor-pointer capitalize ${
              cardSide === side
                ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {side === 'both' ? 'Front & Back' : `${side} Side`}
          </button>
        ))}
      </div>

      <div ref={cardRef} className="print-area space-y-4">
        {/* FRONT SIDE */}
        {(cardSide === 'both' || cardSide === 'front') && (
          <div className="relative bg-white dark:bg-slate-900 border-2 border-[#0B2447] dark:border-sky-600 rounded-xl overflow-hidden shadow-sm">
            <OfficialLogoWatermark docKey="idCard" sizeVariant="idCard" brandingOverride={branding} />
            <div className={`relative z-10 ${headerThemeClass} px-4 py-3 flex items-center gap-3`}>
              {layout.showLogo && (
                <img
                  src={ASSETS.logo}
                  alt="ONNOROKOM IT Logo"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-lg bg-white object-contain p-0.5 shrink-0"
                />
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold tracking-wide truncate">{branding.institutionNameEn}</div>
                <div className="text-[11px] text-sky-200 truncate">{branding.institutionNameBn}</div>
                <div className="text-[9px] uppercase tracking-widest text-sky-300 mt-0.5">
                  {role} Identity Card · Front
                </div>
              </div>
            </div>

            {/* Portrait Photo + Identity */}
            <div
              className={`relative z-10 p-4 border-b border-slate-100 dark:border-slate-800 ${
                layout.layoutStyle === 'modern-split'
                  ? 'flex items-center gap-3.5 text-left'
                  : 'flex flex-col items-center text-center'
              }`}
            >
              {layout.showPhoto && (
                <div
                  className={`${
                    layout.layoutStyle === 'compact-minimal' ? 'w-20 h-24' : 'w-24 h-30'
                  } rounded-lg border-2 border-sky-600 overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0`}
                >
                  <AuthorizedImage
                    src={photoUrl}
                    token={token}
                    alt={fullName}
                    className="w-full h-full object-cover"
                    fallback={<User className="w-10 h-10 text-slate-400" />}
                  />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-base font-bold text-[#0B2447] dark:text-white leading-tight break-words">
                  {fullName}
                </div>
                <div className="font-mono text-xs text-sky-700 dark:text-sky-400 font-bold mt-0.5">
                  {idCode}
                </div>
                <span
                  className={`inline-block mt-1.5 text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                    status === 'VALID'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-red-50 text-red-700 border border-red-200'
                  }`}
                >
                  {status}
                </span>
              </div>
            </div>

            {/* Course, Batch, Dates & Verification QR */}
            <div className="relative z-10 p-4 flex items-center justify-between gap-3 text-[11px]">
              <div className="space-y-1 text-slate-700 dark:text-slate-300 min-w-0">
                <div className="truncate">
                  Course: <strong className="text-slate-900 dark:text-white">{courseLabel}</strong>
                </div>
                <div>
                  Batch: <strong className="font-mono">{batchCode}</strong>
                </div>
                <div>
                  Admission: <span className="font-mono">{effectiveAdmission}</span>
                </div>
                <div>
                  Issued: <span className="font-mono">{effectiveIssue}</span>
                </div>
                {validUntil && (
                  <div>
                    Valid Till: <span className="font-mono">{validUntil}</span>
                  </div>
                )}
              </div>

              {layout.showVerificationQr && (
                <div className="shrink-0 text-center">
                  {qrImg ? (
                    <img
                      src={qrImg}
                      alt="Student ID QR Verification Code"
                      className="w-20 h-20 rounded border border-slate-200 bg-white p-0.5"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded border border-slate-200 bg-slate-50" />
                  )}
                  <div className="text-[9px] text-slate-400 mt-0.5">Verify ID</div>
                </div>
              )}
            </div>

            {/* Front Footer: Mobile & CEO Official Signature */}
            <div className="relative z-10 bg-slate-50/90 dark:bg-slate-950/90 px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 flex items-end justify-between gap-3">
              <div className="text-[10px] text-slate-600 dark:text-slate-400 space-y-0.5 min-w-0">
                <div className="font-semibold text-[#0B2447] dark:text-sky-400 font-mono">
                  {branding.mobile}
                </div>
                <div className="truncate text-[9px]">{branding.address}</div>
              </div>
              <CeoOfficialSignature
                documentKey="idCard"
                overrideConfig={branding}
                compact
                showSealOverride={false}
                alignOverride="right"
              />
            </div>
          </div>
        )}

        {/* BACK SIDE */}
        {(cardSide === 'both' || cardSide === 'back') && (
          <div className="relative bg-white dark:bg-slate-900 border-2 border-[#0B2447] dark:border-sky-600 rounded-xl overflow-hidden shadow-sm">
            <OfficialLogoWatermark docKey="idCard" sizeVariant="idCard" brandingOverride={branding} />
            <div className={`relative z-10 ${headerThemeClass} px-4 py-2.5 text-center`}>
              <div className="text-xs font-bold tracking-wide truncate">{branding.institutionNameEn}</div>
              <div className="text-[9px] uppercase tracking-widest text-sky-200">
                Back Side · Official Channels & Instructions
              </div>
            </div>

            <div className="relative z-10 p-4 space-y-3.5 text-[11px]">
              {layout.showSocialQrBack && branding.socialLinks.showSocialQrOnIdBack && docCtrl.socialQrEnabled && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center gap-3">
                  {socialQrImg ? (
                    <img
                      src={socialQrImg}
                      alt="Official Social Links & Website QR"
                      className="w-20 h-20 rounded border border-slate-200 bg-white p-0.5 shrink-0"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded border border-slate-200 bg-white shrink-0" />
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="font-bold text-[#0B2447] dark:text-white text-xs">
                      Official Social & Web QR
                    </div>
                    <p className="text-[10px] text-slate-600 dark:text-slate-300 leading-snug">
                      Scan for WhatsApp, Facebook, TikTok & Official Website
                    </p>
                    {websiteUrl && (
                      <div className="text-[9px] font-mono text-sky-700 dark:text-sky-400 truncate">
                        {websiteUrl}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <div className="font-bold text-[#0B2447] dark:text-white uppercase text-[10px] tracking-wider">
                  Student Instructions
                </div>
                <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                  {layout.backInstructions}
                </p>
              </div>

              <div className="p-3 rounded-lg bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800 space-y-1 text-[10px]">
                <div className="font-bold text-[#0B2447] dark:text-sky-300">
                  Campus Address & Emergency
                </div>
                <div className="text-slate-700 dark:text-slate-300">{branding.address}</div>
                <div className="font-mono text-slate-700 dark:text-slate-300">
                  Mobile: {branding.mobile} · {branding.email}
                </div>
                {websiteUrl && (
                  <div className="font-mono text-sky-700 dark:text-sky-400 break-all">
                    Web: {websiteUrl}
                  </div>
                )}
                <div className="font-semibold text-amber-800 dark:text-amber-300 pt-0.5">
                  {layout.emergencyNote}
                </div>
              </div>

              <div className="pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="text-[9px] font-mono text-slate-500">
                  ID: {idCode}
                </div>
                {branding.ceoSignature.showSeal && docCtrl.sealEnabled && (
                  <CeoOfficialSignature
                    documentKey="idCard"
                    overrideConfig={branding}
                    compact
                    showSealOverride
                    className="!gap-2"
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {pdfError && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-400">
          {pdfError}
        </p>
      )}

      {showActions && (
        <div className="no-print flex flex-wrap gap-2">
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadPdf}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{downloading ? 'Preparing PDF...' : 'Download Front & Back PDF'}</span>
          </button>
          <button
            type="button"
            onClick={() => printTargetElement(cardRef.current)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0B2447] dark:text-white border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function BrandedCertificateCard({
  serial,
  qrToken,
  studentName,
  studentId,
  courseTitle,
  duration,
  completionDate,
  issueDate,
  grade,
  status = 'Valid',
  photoUrl,
  token,
  ceoLine,
  sealText,
  showActions = true,
  overrideBranding,
}: {
  serial: string;
  qrToken?: string;
  studentName: string;
  studentId: string;
  courseTitle: string;
  duration: string;
  completionDate?: string;
  issueDate: string;
  grade: string;
  status?: string;
  photoUrl?: string | null;
  token?: string;
  ceoLine?: string;
  sealText?: string;
  showActions?: boolean;
  overrideBranding?: OfficialBrandingConfig;
}) {
  const [liveBranding, setLiveBranding] = useState<OfficialBrandingConfig>(() => getEffectiveBranding());
  const [qrImg, setQrImg] = useState<string>('');
  const [socialQrImg, setSocialQrImg] = useState<string>('');
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const certRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (overrideBranding) return;
    return subscribeBranding((cfg) => setLiveBranding(cfg));
  }, [overrideBranding]);

  const branding = overrideBranding || liveBranding;
  const docCtrl = getDocumentControl(branding, 'certificate');
  const websiteUrl = resolveWebsiteUrl(branding);
  const effectiveQr = qrToken || serial;

  useEffect(() => {
    const verifyUrl = `${window.location.origin}/#verify-cert/${encodeURIComponent(effectiveQr)}`;
    generateQrDataUrl(verifyUrl).then(setQrImg).catch(() => {});
  }, [effectiveQr]);

  useEffect(() => {
    if (branding.socialLinks.showSocialQrOnDocuments && docCtrl.socialQrEnabled) {
      generateQrDataUrl(resolveCombinedSocialLandingUrl(branding)).then(setSocialQrImg).catch(() => {});
    }
  }, [branding, docCtrl.socialQrEnabled]);

  const handleDownloadPdf = async () => {
    setDownloading(true);
    setPdfError(null);
    try {
      await downloadCertificatePdf({
        serial,
        qrToken: effectiveQr,
        studentName,
        studentId,
        courseTitle,
        duration,
        completionDate: completionDate || issueDate,
        issueDate,
        grade,
        photoUrl,
        token,
        ceoLine,
        sealText,
        brandingOverride: branding,
      });
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Unable to generate Certificate PDF');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-3">
      <div ref={certRef} className="print-area bg-white dark:bg-slate-900 border-4 border-[#0B2447] dark:border-sky-600 rounded-xl p-1.5 shadow-sm">
        <div className="relative overflow-hidden border border-sky-500/70 rounded-lg p-5 sm:p-8 space-y-6 bg-gradient-to-br from-white via-sky-50/30 to-white dark:from-slate-900 dark:via-slate-900 dark:to-slate-950">
          <OfficialLogoWatermark docKey="certificate" sizeVariant="certificate" brandingOverride={branding} />
          {/* Header Row: Official Logo, Institution Title, Student Photo */}
          <div className="relative z-10 flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
            <div className="flex items-center gap-3.5">
              <img
                src={ASSETS.logo}
                alt="ONNOROKOM IT Official Logo"
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-lg object-contain bg-white border border-slate-200 p-1 shrink-0"
              />
              <div>
                <div className="text-lg sm:text-xl font-extrabold text-[#0B2447] dark:text-white tracking-tight">
                  {branding.institutionNameEn}
                </div>
                <div className="text-sm font-semibold text-sky-700 dark:text-sky-400">
                  {branding.institutionNameBn}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {branding.address} · Mobile: {branding.mobile}
                  {websiteUrl ? ` · ${websiteUrl}` : ''}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-20 h-24 rounded-lg border-2 border-[#0B2447] dark:border-sky-500 overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                <AuthorizedImage
                  src={photoUrl}
                  token={token}
                  alt={studentName}
                  className="w-full h-full object-cover"
                  fallback={<User className="w-8 h-8 text-slate-400" />}
                />
              </div>
            </div>
          </div>

          {/* Certificate Title & Recipient */}
          <div className="relative z-10 text-center space-y-2.5 py-1">
            <span className="inline-block px-4 py-1 rounded bg-[#0B2447] text-white text-xs sm:text-sm font-bold tracking-widest uppercase">
              Certificate of Completion
            </span>
            <p className="text-xs text-slate-500 dark:text-slate-400 uppercase tracking-wider pt-1">
              This is to certify that
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B2447] dark:text-white border-b-2 border-sky-500/50 inline-block px-3 sm:px-6 pb-1 max-w-full break-words">
              {studentName}
            </h2>
            <div className="text-xs font-mono text-slate-600 dark:text-slate-300">
              Student ID: <strong>{studentId}</strong>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-xl mx-auto">
              has successfully completed all prescribed practical lab work and final assessment for the course
            </p>
            <div className="text-lg sm:text-xl font-bold text-sky-700 dark:text-sky-400">
              {courseTitle}
            </div>
          </div>

          {/* Academic & Serial Specs */}
          <div className="relative z-10 grid grid-cols-2 sm:grid-cols-5 gap-3 p-3.5 rounded-lg bg-slate-50/90 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 text-xs">
            <div>
              <span className="text-slate-500 block text-[10px] uppercase">Certificate Serial</span>
              <span className="font-mono font-bold text-[#0B2447] dark:text-white">{serial}</span>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px] uppercase">Duration</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{duration}</span>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px] uppercase">Completion Date</span>
              <span className="font-mono text-slate-800 dark:text-slate-200">
                {completionDate || issueDate}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px] uppercase">Issue Date</span>
              <span className="font-mono text-slate-800 dark:text-slate-200">{issueDate}</span>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px] uppercase">Grade / Status</span>
              <span className="font-bold text-emerald-700 dark:text-emerald-400">
                {grade} ({status})
              </span>
            </div>
          </div>

          {/* QR Verification, Optional Social QR, Official Seal & CEO Official Signature */}
          <div className="relative z-10 pt-2 flex flex-wrap items-end justify-between gap-6">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2.5">
                {qrImg ? (
                  <img
                    src={qrImg}
                    alt="Certificate Verification QR"
                    className="w-20 h-20 rounded border border-slate-200 bg-white p-0.5"
                  />
                ) : (
                  <div className="w-20 h-20 rounded border border-slate-200 bg-slate-50" />
                )}
                <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                  <div className="font-semibold text-[#0B2447] dark:text-white">Scan QR to Verify</div>
                  <div className="font-mono text-[10px]">{effectiveQr}</div>
                </div>
              </div>

              {branding.socialLinks.showSocialQrOnDocuments && docCtrl.socialQrEnabled && socialQrImg && (
                <div className="flex items-center gap-2 pl-3 border-l border-slate-200 dark:border-slate-700">
                  <img
                    src={socialQrImg}
                    alt="Official Channels QR"
                    className="w-16 h-16 rounded border border-slate-200 bg-white p-0.5"
                  />
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    <div className="font-semibold text-sky-700 dark:text-sky-400">Official Channels</div>
                    <div>WhatsApp · FB · Web</div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex-1 min-w-[240px]">
              <CeoOfficialSignature
                documentKey="certificate"
                overrideConfig={
                  sealText
                    ? {
                        ...branding,
                        ceoSignature: { ...branding.ceoSignature, sealText },
                      }
                    : branding
                }
              />
            </div>
          </div>
        </div>
      </div>

      {pdfError && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-400">
          {pdfError}
        </p>
      )}

      {showActions && (
        <div className="no-print flex flex-wrap gap-2">
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{downloading ? 'Preparing PDF...' : 'Download Certificate PDF'}</span>
          </button>
          <button
            type="button"
            onClick={() => printTargetElement(certRef.current)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B2447] dark:text-white border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Certificate</span>
          </button>
        </div>
      )}
    </div>
  );
}
