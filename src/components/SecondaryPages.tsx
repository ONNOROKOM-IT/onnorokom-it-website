import { FormEvent, useEffect, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ChevronDown,
  Download,
  ExternalLink,
  LifeBuoy,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import {
  ASSETS,
  CAREER_TRACKS,
  INSTITUTION_INFO,
} from '../data/onnorokomData';
import { apiRequest } from '../lib/api';
import {
  getEffectiveBranding,
  resolveSocialChannels,
  subscribeBranding,
} from '../lib/brandingConfig';
import { generateHighResQrPng, generateQrSvg } from '../lib/credentialPdf';
import {
  ClassroomMediaItem,
  FaqItem,
  GalleryLayoutConfig,
  Language,
  OfficialBrandingConfig,
  PublicContactInfo,
  PublicPageId,
  TeacherProfile,
  WorkshopEventItem,
} from '../types/onnorokom';
import { MediaGalleryLightbox } from './MediaGalleryLightbox';
import { ResilientImage } from './ResilientImage';

export function AboutAndContactPage({
  lang,
  teachers,
  classroomMedia = [],
  contactInfo,
  onNavigate,
}: {
  lang: Language;
  teachers: TeacherProfile[];
  classroomMedia?: ClassroomMediaItem[];
  contactInfo?: PublicContactInfo;
  onNavigate: (page: PublicPageId) => void;
}) {
  const [branding, setBranding] = useState<OfficialBrandingConfig>(() => getEffectiveBranding());
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [contactSent, setContactSent] = useState(false);
  const [contactTicketCode, setContactTicketCode] = useState('');
  const [contactError, setContactError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    return subscribeBranding((cfg) => setBranding(cfg));
  }, []);

  useEffect(() => {
    const channels = resolveSocialChannels(branding).filter((c) => c.enabled && c.url);
    let cancelled = false;
    Promise.all(
      channels.map(async (c) => [c.key, await generateHighResQrPng(c.url, 280)] as const),
    )
      .then((entries) => {
        if (!cancelled) setQrMap(Object.fromEntries(entries));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [branding]);

  const channels = resolveSocialChannels(branding).filter((c) => c.enabled && c.url);

  return (
    <section className="py-12 lg:py-16 bg-[#F8FAFC] dark:bg-slate-950 min-h-[75vh]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        {/* About + Authentic Lab */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-4">
            <p className="text-sm font-semibold text-sky-700 dark:text-sky-400">
              {lang === 'bn' ? 'প্রতিষ্ঠান পরিচিতি' : 'About Our Center'}
            </p>
            <h1 className="text-3xl font-bold text-[#0B2447] dark:text-white">
              {lang === 'bn' ? INSTITUTION_INFO.nameBn : INSTITUTION_INFO.nameEn}
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {lang === 'bn'
                ? 'বিশ্বনাথ, সিলেটের প্রাণকেন্দ্রে অবস্থিত একটি আধুনিক ও কর্মমুখী কম্পিউটার প্রশিক্ষণ প্রতিষ্ঠান। প্রতিটি শিক্ষার্থীর জন্য আলাদা কম্পিউটার, প্রজেক্টর-সজ্জিত ক্লাসরুম এবং নিয়মিত প্র্যাকটিক্যাল মূল্যায়নের মাধ্যমে আমরা দক্ষ জনশক্তি গড়ে তুলছি।'
                : 'Located in the heart of Bishwanath, Sylhet, ONNOROKOM IT delivers hands-on computer, Excel, video editing, digital marketing, and applied AI training in a dedicated workstation lab.'}
            </p>
            <div className="pt-2 space-y-2 text-sm text-slate-700 dark:text-slate-300">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-sky-600 shrink-0 mt-1" />
                <span>
                  {lang === 'bn'
                    ? contactInfo?.addressBn || INSTITUTION_INFO.addressBn
                    : contactInfo?.addressEn || INSTITUTION_INFO.addressEn}
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono">
                <Phone className="w-4 h-4 text-sky-600 shrink-0" />
                <span>{contactInfo?.publicPhone || INSTITUTION_INFO.publicPhone}</span>
              </div>
              <div className="flex items-center gap-2 font-mono">
                <Mail className="w-4 h-4 text-sky-600 shrink-0" />
                <span>{contactInfo?.email || INSTITUTION_INFO.email}</span>
              </div>
              {(contactInfo?.officeHoursBn || contactInfo?.officeHoursEn) && (
                <div className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                  {lang === 'bn' ? contactInfo.officeHoursBn : contactInfo.officeHoursEn}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <ResilientImage
                src={
                  classroomMedia.find(
                    (m) =>
                      m.isPublished &&
                      m.isEnabled !== false &&
                      !m.isArchived &&
                      m.mediaType === 'image' &&
                      m.category !== 'Promotional',
                  )?.fileUrl || ASSETS.classroom
                }
                alt="ONNOROKOM IT Classroom & Facilities"
                fallbackTitle="ONNOROKOM IT Campus"
                className="w-full aspect-[16/10] object-cover"
              />
            </div>
          </div>
        </div>

        {/* Targeted Campus, Facilities & About Media */}
        {(() => {
          const aboutFacilitiesMedia = classroomMedia.filter(
            (m) =>
              m.isPublished &&
              m.isEnabled !== false &&
              !m.isArchived &&
              m.targetSections &&
              (m.targetSections.includes('about') || m.targetSections.includes('facilities')),
          );
          if (aboutFacilitiesMedia.length === 0) return null;
          return (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold text-[#0B2447] dark:text-white">
                {lang === 'bn'
                  ? 'ক্যাম্পাস, ল্যাব ও প্রশিক্ষণ পরিবেশ'
                  : 'Campus, Computer Lab & Training Facilities'}
              </h2>
              <MediaGalleryLightbox
                items={aboutFacilitiesMedia}
                lang={lang}
                layoutConfig={{ layout: 'grid', showDates: true, showCaptions: true }}
                showFilterBar={false}
                maxItems={6}
              />
            </div>
          );
        })()}

        {/* CEO & Teachers */}
        <div className="space-y-6">
          <h2 className="text-2xl font-bold text-[#0B2447] dark:text-white">
            {lang === 'bn' ? 'সিইও ও প্রশিক্ষকমণ্ডলী' : 'CEO & Instructors'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {teachers.map((t) => (
              <div
                key={t.id}
                className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2"
              >
                <div className="text-xs font-semibold text-sky-700 dark:text-sky-400">
                  {lang === 'bn' ? t.role.bn : t.role.en}
                </div>
                <h3 className="text-lg font-bold text-[#0B2447] dark:text-white">{t.name}</h3>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'bn' ? t.specialization.bn : t.specialization.en}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'bn' ? t.experience.bn : t.experience.en}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Contact & Social Channels */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-6 border-t border-slate-200 dark:border-slate-800">
          <div className="lg:col-span-5 space-y-4">
            <h2 className="text-2xl font-bold text-[#0B2447] dark:text-white">
              {lang === 'bn' ? 'সরাসরি যোগাযোগ মাধ্যম' : 'Official Channels'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {lang === 'bn'
                ? 'কোর্স, ব্যাচের সময় কিংবা ভর্তির তথ্যের জন্য সরাসরি মেসেজ করুন।'
                : 'Reach us via WhatsApp, Facebook, or TikTok for instant course inquiries.'}
            </p>
            <div className="flex flex-col gap-2.5 text-sm">
              <a
                href={branding.socialLinks.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-between px-4 py-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-400"
              >
                <span className="flex items-center gap-2 font-medium">
                  <MessageCircle className="w-4 h-4 text-sky-600" />
                  WhatsApp ({branding.mobile})
                </span>
                <ExternalLink className="w-4 h-4 text-slate-400" />
              </a>
              <a
                href={branding.socialLinks.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-between px-4 py-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-400"
              >
                <span className="font-medium">Facebook Page — ONNOROKOM IT</span>
                <ExternalLink className="w-4 h-4 text-slate-400" />
              </a>
              <a
                href={branding.socialLinks.tiktokUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-between px-4 py-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-400"
              >
                <span className="font-medium">TikTok — @onnorokomit</span>
                <ExternalLink className="w-4 h-4 text-slate-400" />
              </a>
            </div>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('social-links')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'সব QR কোড ও ডাউনলোড' : 'All Social & Web QR Codes'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admission')}
                className="text-sm font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'অ্যাপয়েন্টমেন্ট বুক করতে চান? →' : 'Schedule an Appointment →'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            {contactSent ? (
              <div className="space-y-3 py-6">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>{lang === 'bn' ? 'বার্তা পাঠানো হয়েছে' : 'Message Sent'}</span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {lang === 'bn'
                    ? 'ধন্যবাদ! আমাদের টিম শীঘ্রই আপনার সাথে যোগাযোগ করবে।'
                    : 'Thank you! Our team will respond shortly.'}
                  {contactTicketCode && (
                    <span className="block font-mono text-xs text-sky-700 dark:text-sky-400 mt-1">
                      Ticket: {contactTicketCode}
                    </span>
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setContactSent(false);
                    setContactTicketCode('');
                    setContactError(null);
                    setName('');
                    setPhone('');
                    setMsg('');
                  }}
                  className="px-4 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
                >
                  {lang === 'bn' ? 'নতুন বার্তা লিখুন' : 'Send Another'}
                </button>
              </div>
            ) : (
              <form
                onSubmit={async (e: FormEvent) => {
                  e.preventDefault();
                  setContactError(null);
                  if (!name.trim() || !phone.trim() || !msg.trim()) return;
                  try {
                    const res = await apiRequest<{ ok: boolean; ticketCode: string }>('/api/public/support', {
                      method: 'POST',
                      body: {
                        name,
                        phone,
                        category: 'Website Inquiry',
                        subject: msg,
                      },
                    });
                    setContactTicketCode(res.ticketCode || '');
                    setContactSent(true);
                  } catch (err) {
                    setContactError(
                      err instanceof Error
                        ? err.message
                        : lang === 'bn'
                          ? 'বার্তা পাঠানো সম্ভব হয়নি। সঠিক মোবাইল নম্বর ও বিস্তারিত লিখুন।'
                          : 'Failed to send inquiry. Check mobile number and details.',
                    );
                  }
                }}
                className="space-y-4"
              >
                <h3 className="text-lg font-bold text-[#0B2447] dark:text-white">
                  {lang === 'bn' ? 'সরাসরি বার্তা পাঠান' : 'Send an Inquiry'}
                </h3>
                {contactError && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300"
                  >
                    {contactError}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    required
                    placeholder={lang === 'bn' ? 'আপনার নাম *' : 'Your Name *'}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <input
                    type="tel"
                    required
                    placeholder={lang === 'bn' ? 'মোবাইল নম্বর *' : 'Mobile Number *'}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <textarea
                  rows={3}
                  required
                  placeholder={lang === 'bn' ? 'আপনার প্রশ্ন বা বার্তা লিখুন *' : 'Your message *'}
                  value={msg}
                  onChange={(e) => setMsg(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
                >
                  {lang === 'bn' ? 'বার্তা পাঠান' : 'Send Message'}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Scannable Social Media & Website QR Codes */}
        <div className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-[#0B2447] dark:text-white">
                {lang === 'bn'
                  ? 'অফিসিয়াল সোশ্যাল মিডিয়া ও ওয়েবসাইট QR কোড'
                  : 'Scannable Official Social & Website QR Codes'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === 'bn'
                  ? 'মোবাইল ক্যামেরা দিয়ে স্ক্যান করে সরাসরি WhatsApp, Facebook, TikTok ও ওয়েবসাইটে যুক্ত হোন।'
                  : 'Scan with any mobile camera or download PNG/SVG to connect directly.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('social-links')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              <span>{lang === 'bn' ? 'সব QR হাব খুলুন' : 'Open QR Hub Page'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {channels.map((ch) => (
              <div
                key={ch.key}
                className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col items-center text-center space-y-2.5"
              >
                <div className="text-sm font-bold text-[#0B2447] dark:text-white">{ch.label}</div>
                {qrMap[ch.key] ? (
                  <img
                    src={qrMap[ch.key]}
                    alt={`${ch.label} QR Code`}
                    className="w-32 h-32 rounded border border-slate-200 bg-white p-1"
                  />
                ) : (
                  <div className="w-32 h-32 rounded border border-slate-200 bg-slate-50" />
                )}
                <div className="flex gap-1.5 w-full">
                  <button
                    type="button"
                    onClick={async () => {
                      const png = await generateHighResQrPng(ch.url, 600);
                      const a = document.createElement('a');
                      a.href = png;
                      a.download = `ONNOROKOM-QR-${ch.key}.png`;
                      a.click();
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold bg-[#0B2447] text-white rounded cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    PNG
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const svg = await generateQrSvg(ch.url);
                      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `ONNOROKOM-QR-${ch.key}.svg`;
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(url), 2500);
                    }}
                    className="flex-1 px-2 py-1.5 text-[11px] font-semibold border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                  >
                    SVG
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function GalleryPage({
  lang,
  classroomMedia = [],
  galleryConfig,
}: {
  lang: Language;
  classroomMedia?: ClassroomMediaItem[];
  galleryConfig?: GalleryLayoutConfig;
}) {
  const published = classroomMedia.filter(
    (m) =>
      m.isPublished &&
      m.isEnabled !== false &&
      !m.isArchived &&
      (!m.targetSections?.length || m.targetSections.includes('gallery')),
  );

  return (
    <section className="py-12 lg:py-16 bg-[#F8FAFC] dark:bg-slate-950 min-h-[70vh]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div>
          <p className="text-sm font-semibold text-sky-700 dark:text-sky-400 mb-1.5">
            {lang === 'bn' ? 'প্রামাণিক ক্যাম্পাস ও ল্যাব ছবি ও ভিডিও' : 'Authentic Campus & Lab Media'}
          </p>
          <h1 className="text-3xl font-bold text-[#0B2447] dark:text-white">
            {lang === 'bn' ? 'ক্লাসরুম ও ব্র্যান্ড গ্যালারি' : 'Classroom & Official Brand Gallery'}
          </h1>
        </div>

        <MediaGalleryLightbox
          items={published}
          lang={lang}
          layoutConfig={galleryConfig}
          showFilterBar
          emptyFallback="brand_pair"
        />
      </div>
    </section>
  );
}

export function CareerAndWorkshopsPage({
  lang,
  workshops,
  classroomMedia = [],
  onNavigate,
}: {
  lang: Language;
  workshops: WorkshopEventItem[];
  classroomMedia?: ClassroomMediaItem[];
  onNavigate: (page: PublicPageId) => void;
}) {
  const [tickets, setTickets] = useState<Record<string, string>>({});
  const [seatOffsets, setSeatOffsets] = useState<Record<string, number>>({});
  const [activeWsId, setActiveWsId] = useState<string | null>(null);
  const [wsName, setWsName] = useState('');
  const [wsPhone, setWsPhone] = useState('');
  const [wsError, setWsError] = useState('');

  return (
    <section className="py-12 lg:py-16 bg-[#F8FAFC] dark:bg-slate-950 min-h-[75vh]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div>
          <p className="text-sm font-semibold text-sky-700 dark:text-sky-400 mb-1.5">
            {lang === 'bn' ? 'ক্যারিয়ার ও ইভেন্ট' : 'Career & Workshops'}
          </p>
          <h1 className="text-3xl font-bold text-[#0B2447] dark:text-white">
            {lang === 'bn'
              ? 'ফ্রিল্যান্সিং, ক্যারিয়ার পথ ও আসন্ন ওয়ার্কশপ'
              : 'Freelancing Pathways & Live Workshops'}
          </h1>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {CAREER_TRACKS.map((track) => (
            <div
              key={track.id}
              className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3"
            >
              <Briefcase className="w-5 h-5 text-sky-600" />
              <h2 className="text-lg font-bold text-[#0B2447] dark:text-white">
                {lang === 'bn' ? track.title.bn : track.title.en}
              </h2>
              <div className="text-xs font-medium text-sky-700 dark:text-sky-400">
                {lang === 'bn' ? track.courses.bn : track.courses.en}
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {lang === 'bn' ? track.roles.bn : track.roles.en}
              </p>
            </div>
          ))}
        </div>

        <div className="space-y-4">
          <h2 className="text-2xl font-bold text-[#0B2447] dark:text-white">
            {lang === 'bn' ? 'আসন্ন ওয়ার্কশপ ও সেমিনার' : 'Upcoming Workshops'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {workshops.map((ws) => {
              const ticketCode = tickets[ws.id];
              const isFormOpen = activeWsId === ws.id;
              const remainingSeats = Math.max(0, ws.seats - (seatOffsets[ws.id] || 0));
              return (
                <div
                  key={ws.id}
                  className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono">
                    <span>
                      {ws.date} · {ws.time}
                    </span>
                    <span className="font-semibold text-sky-700 dark:text-sky-400">
                      {lang === 'bn' ? ws.feeLabel.bn : ws.feeLabel.en}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-[#0B2447] dark:text-white">
                    {lang === 'bn' ? ws.title.bn : ws.title.en}
                  </h3>
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'bn' ? ws.mode.bn : ws.mode.en} · {remainingSeats} seats
                    </span>
                    {ticketCode ? (
                      <span className="px-3 py-1.5 text-xs font-mono font-semibold rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900">
                        {lang === 'bn' ? `টিকেট: ${ticketCode}` : `Ticket: ${ticketCode}`}
                      </span>
                    ) : remainingSeats <= 0 ? (
                      <span className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500">
                        {lang === 'bn' ? 'আসন পূর্ণ' : 'Seats Full'}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setWsError('');
                          setActiveWsId(isFormOpen ? null : ws.id);
                        }}
                        className="px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-[#0B2447] hover:bg-sky-700 text-white cursor-pointer"
                      >
                        {lang === 'bn' ? 'ফ্রি সিট বুক করুন' : 'Reserve Seat'}
                      </button>
                    )}
                  </div>

                  {isFormOpen && !ticketCode && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setWsError('');
                        try {
                          const res = await apiRequest<{ ok: boolean; ticketCode: string }>(
                            '/api/public/workshops/register',
                            {
                              method: 'POST',
                              body: { workshopId: ws.id, name: wsName, phone: wsPhone },
                            },
                          );
                          setTickets((prev) => ({ ...prev, [ws.id]: res.ticketCode }));
                          setSeatOffsets((prev) => ({ ...prev, [ws.id]: (prev[ws.id] || 0) + 1 }));
                          setActiveWsId(null);
                          setWsName('');
                          setWsPhone('');
                        } catch (err) {
                          setWsError(err instanceof Error ? err.message : 'Booking failed.');
                        }
                      }}
                      className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
                    >
                      {wsError && <p className="text-xs text-rose-600">{wsError}</p>}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          required
                          placeholder={lang === 'bn' ? 'আপনার নাম *' : 'Full Name *'}
                          value={wsName}
                          onChange={(e) => setWsName(e.target.value)}
                          className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                        <input
                          required
                          type="tel"
                          placeholder={lang === 'bn' ? 'মোবাইল নম্বর *' : 'Mobile Number *'}
                          value={wsPhone}
                          onChange={(e) => setWsPhone(e.target.value)}
                          className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg cursor-pointer"
                      >
                        {lang === 'bn' ? 'কনফার্ম করুন' : 'Confirm Seat'}
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onNavigate('admission')}
              className="text-sm font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
            >
              {lang === 'bn' ? 'নিয়মিত কোর্সে ভর্তি হতে চান? →' : 'Enroll in a Full Course →'}
            </button>
          </div>
        </div>

        {(() => {
          const eventsMedia = classroomMedia.filter(
            (m) =>
              m.isPublished &&
              m.isEnabled !== false &&
              !m.isArchived &&
              m.targetSections?.includes('events'),
          );
          if (eventsMedia.length === 0) return null;
          return (
            <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              <h2 className="text-2xl font-bold text-[#0B2447] dark:text-white">
                {lang === 'bn'
                  ? 'ইভেন্ট, সেমিনার ও পুরস্কার বিতরণী গ্যালারি'
                  : 'Events, Seminars & Awards Media'}
              </h2>
              <MediaGalleryLightbox
                items={eventsMedia}
                lang={lang}
                layoutConfig={{ layout: 'grid', showDates: true, showCaptions: true }}
                showFilterBar={false}
                maxItems={6}
              />
            </div>
          );
        })()}
      </div>
    </section>
  );
}

export function SupportAndFaqPage({
  lang,
  faqs,
}: {
  lang: Language;
  faqs: FaqItem[];
}) {
  const [openId, setOpenId] = useState<string | null>(faqs[0]?.id || null);
  const [ticketSent, setTicketSent] = useState(false);
  const [ticketCode, setTicketCode] = useState('');
  const [ticketError, setTicketError] = useState<string | null>(null);
  const [ticketCat, setTicketCat] = useState('ভর্তি ও ফি');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketPhone, setTicketPhone] = useState('');

  return (
    <section className="py-12 lg:py-16 bg-[#F8FAFC] dark:bg-slate-950 min-h-[75vh]">
      <div className="max-w-[1000px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div>
          <p className="text-sm font-semibold text-sky-700 dark:text-sky-400 mb-1.5">
            {lang === 'bn' ? 'সহায়তা কেন্দ্র' : 'Help & Support'}
          </p>
          <h1 className="text-3xl font-bold text-[#0B2447] dark:text-white">
            {lang === 'bn' ? 'সাধারণ প্রশ্নোত্তর (FAQ) ও সাপোর্ট' : 'Frequently Asked Questions & Support'}
          </h1>
        </div>

        {/* FAQ Accordion */}
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
          {faqs.map((faq) => {
            const isOpen = openId === faq.id;
            return (
              <div key={faq.id}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenId(isOpen ? null : faq.id)}
                  className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                >
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {lang === 'bn' ? faq.question.bn : faq.question.en}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-6 pb-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {lang === 'bn' ? faq.answer.bn : faq.answer.en}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Support Ticket Form */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
          <div className="flex items-center gap-2 mb-4 text-[#0B2447] dark:text-white font-bold text-lg">
            <LifeBuoy className="w-5 h-5 text-sky-600" />
            <h2>{lang === 'bn' ? 'সাপোর্ট টিকেট জমা দিন' : 'Submit a Support Ticket'}</h2>
          </div>

          {ticketSent ? (
            <div className="space-y-3">
              <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 space-y-1">
                <p className="text-sm text-emerald-700 dark:text-emerald-400 font-semibold">
                  {lang === 'bn'
                    ? 'আপনার সাপোর্ট টিকেট গ্রহণ করা হয়েছে। আমাদের অফিস থেকে শীঘ্রই যোগাযোগ করা হবে।'
                    : 'Your support ticket has been recorded.'}
                </p>
                {ticketCode && (
                  <p className="font-mono text-xs font-bold text-[#0B2447] dark:text-sky-300">
                    Ticket Code: {ticketCode}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setTicketSent(false);
                  setTicketCode('');
                  setTicketError(null);
                  setTicketSubject('');
                  setTicketPhone('');
                }}
                className="px-4 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
              >
                {lang === 'bn' ? 'নতুন টিকেট' : 'New Ticket'}
              </button>
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setTicketError(null);
                if (!ticketSubject.trim() || !ticketPhone.trim()) return;
                try {
                  const res = await apiRequest<{ ok: boolean; ticketCode: string }>('/api/public/support', {
                    method: 'POST',
                    body: {
                      phone: ticketPhone,
                      category: ticketCat,
                      subject: ticketSubject,
                    },
                  });
                  setTicketCode(res.ticketCode || '');
                  setTicketSent(true);
                } catch (err) {
                  setTicketError(
                    err instanceof Error
                      ? err.message
                      : lang === 'bn'
                        ? 'টিকেট জমা দেওয়া যায়নি। সঠিক মোবাইল নম্বর (কমপক্ষে ১০ সংখ্যা) এবং সমস্যার বিস্তারিত লিখুন।'
                        : 'Could not submit ticket. Enter valid mobile number and issue details.',
                  );
                }
              }}
              className="space-y-4 max-w-xl"
            >
              {ticketError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300"
                >
                  {ticketError}
                </div>
              )}
              <select
                value={ticketCat}
                onChange={(e) => setTicketCat(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="ভর্তি ও ফি">ভর্তি ও ফি সংক্রান্ত</option>
                <option value="ব্যাচ ও রুটিন">ব্যাচ ও রুটিন সংক্রান্ত</option>
                <option value="সনদ যাচাই">সনদ যাচাই সংক্রান্ত</option>
                <option value="কারিগরি সহায়তা">কারিগরি সহায়তা</option>
              </select>
              <input
                type="tel"
                required
                placeholder={lang === 'bn' ? 'মোবাইল নম্বর *' : 'Mobile Number *'}
                value={ticketPhone}
                onChange={(e) => setTicketPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <textarea
                rows={3}
                required
                placeholder={lang === 'bn' ? 'সমস্যার বিস্তারিত লিখুন *' : 'Describe your issue *'}
                value={ticketSubject}
                onChange={(e) => setTicketSubject(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
              >
                {lang === 'bn' ? 'টিকেট পাঠান' : 'Submit Ticket'}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

export function LegalPage({ lang }: { lang: Language }) {
  return (
    <section className="py-12 lg:py-16 bg-[#F8FAFC] dark:bg-slate-950 min-h-[70vh]">
      <div className="max-w-[900px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex items-center gap-2 text-[#0B2447] dark:text-white">
          <ShieldCheck className="w-6 h-6 text-sky-600" />
          <h1 className="text-3xl font-bold">
            {lang === 'bn' ? 'গোপনীয়তা নীতি ও শর্তাবলী' : 'Privacy Policy & Terms of Service'}
          </h1>
        </div>

        <div className="p-6 sm:p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-6 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-[#0B2447] dark:text-white">
              {lang === 'bn' ? '১. তথ্য সুরক্ষা ও গোপনীয়তা' : '1. Student Data Privacy'}
            </h2>
            <p>
              {lang === 'bn'
                ? 'অন্যরকম আইটি কম্পিউটার ট্রেনিং সেন্টারে ভর্তি বা যোগাযোগের সময় প্রদত্ত শিক্ষার্থীর নাম, মোবাইল নম্বর, ঠিকানা ও একাডেমিক তথ্য কেবল প্রতিষ্ঠানিক ভর্তি, ক্লাস পরিচালনা ও সনদ যাচাইয়ের কাজে ব্যবহৃত হয়। অনুমোদন ছাড়া কোনো ব্যক্তিগত তথ্য তৃতীয় পক্ষের সাথে বিনিময় করা হয় না।'
                : 'Personal details submitted during admission or inquiries are strictly used for academic enrollment, attendance, and certificate verification. Phone numbers are kept private by default.'}
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="text-lg font-bold text-[#0B2447] dark:text-white">
              {lang === 'bn' ? '২. ভর্তি ও শৃঙ্খলা বিধি' : '2. Enrollment & Campus Conduct'}
            </h2>
            <p>
              {lang === 'bn'
                ? 'কোর্স ফি ও ব্যাচের সময়সূচি কর্তৃপক্ষের অনুমোদনের ওপর নির্ভরশীল। সনদ প্রাপ্তির জন্য ন্যূনতম উপস্থিতি, ব্যবহারিক কাজ ও মূল্যায়ন পরীক্ষায় উত্তীর্ণ হওয়া আবশ্যক। চূড়ান্ত সনদ অনলাইনে ইউনিক সিরিয়ালের মাধ্যমে যাচাইযোগ্য।'
                : 'Course schedules and offer fees are managed by ONNOROKOM IT administration. Certificate issuance requires completion of attendance and final practical/written assessments.'}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
