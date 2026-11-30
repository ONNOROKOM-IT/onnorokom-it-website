import { ChangeEvent, useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  IdCard,
  Image as ImageIcon,
  PenTool,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { ASSETS, DEFAULT_OFFICIAL_BRANDING } from '../data/onnorokomData';
import { apiRequest } from '../lib/api';
import {
  mergeOfficialBranding,
  resolveCombinedSocialLandingUrl,
  resolveSocialChannels,
  resolveWebsiteUrl,
  setRuntimeBranding,
} from '../lib/brandingConfig';
import { generateHighResQrPng, generateQrSvg } from '../lib/credentialPdf';
import type {
  DocumentControlKey,
  Language,
  OfficialBrandingConfig,
} from '../types/onnorokom';
import { CeoOfficialSignature } from './CeoOfficialSignature';
import { OfficialLogoWatermark } from './OfficialLogoWatermark';
import { BrandedIdCard } from './PortalWorkspaceExtras';

interface AdminBrandingQrManagerProps {
  lang: Language;
  token: string;
  onSaved?: () => void;
  onNotify?: (msg: string) => void;
  onError?: (err: unknown) => void;
}

type StudioTab = 'signature' | 'documents' | 'watermark' | 'qr_codes' | 'id_card';

const DOC_CONTROL_LABELS: { key: DocumentControlKey; en: string; bn: string }[] = [
  { key: 'certificate', en: 'Student Certificates', bn: 'শিক্ষার্থীর সার্টিফিকেট' },
  { key: 'idCard', en: 'Student ID Cards', bn: 'শিক্ষার্থীর আইডি কার্ড' },
  { key: 'admissionForm', en: 'Admission Forms', bn: 'ভর্তি ফরম' },
  { key: 'admissionAgreement', en: 'Admission Rules & Agreements', bn: 'ভর্তির নিয়ম ও সম্মতিপত্র' },
  { key: 'paymentReceipt', en: 'Payment Receipts', bn: 'পেমেন্ট মানি রিসিট' },
  { key: 'examResult', en: 'Exam Result Sheets', bn: 'পরীক্ষার ফলাফল শীট' },
  { key: 'attendanceReport', en: 'Attendance Reports', bn: 'উপস্থিতি প্রতিবেদন' },
  { key: 'studentDocument', en: 'Student Record Dossiers', bn: 'শিক্ষার্থীর ডকুমেন্ট' },
  { key: 'classRoutine', en: 'Class Routine PDFs', bn: 'ক্লাস রুটিন পিডিএফ' },
  { key: 'assignmentReport', en: 'Homework & Assignment Reports', bn: 'হোমওয়ার্ক ও অ্যাসাইনমেন্ট রিপোর্ট' },
];

const SIGNATURE_FONTS = [
  { label: 'Mistral (Default Signature)', value: 'Mistral, "Dancing Script", "Great Vibes", cursive' },
  { label: 'Dancing Script (Elegant Cursive)', value: '"Dancing Script", "Great Vibes", cursive' },
  { label: 'Great Vibes (Formal Script)', value: '"Great Vibes", "Dancing Script", cursive' },
  { label: 'Alex Brush (Calligraphy)', value: '"Alex Brush", "Dancing Script", cursive' },
  { label: 'Brush Script MT (Classic)', value: '"Brush Script MT", "Dancing Script", cursive' },
];

export function AdminBrandingQrManager({
  lang,
  token,
  onSaved,
  onNotify,
  onError,
}: AdminBrandingQrManagerProps) {
  const isBn = lang === 'bn';
  const [studioTab, setStudioTab] = useState<StudioTab>('signature');
  const [draft, setDraft] = useState<OfficialBrandingConfig>(() =>
    mergeOfficialBranding(DEFAULT_OFFICIAL_BRANDING),
  );
  const [auditLogs, setAuditLogs] = useState<
    { id: number; actor_name: string; action: string; details: string; created_at: string }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [qrPreviews, setQrPreviews] = useState<Record<string, string>>({});
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const loadBranding = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        officialBranding: OfficialBrandingConfig;
        auditLogs?: { id: number; actor_name: string; action: string; details: string; created_at: string }[];
      }>('/api/admin/branding', { token });
      const merged = mergeOfficialBranding(res.officialBranding);
      setDraft(merged);
      setRuntimeBranding(merged);
      setAuditLogs(Array.isArray(res.auditLogs) ? res.auditLogs : []);
    } catch (err) {
      onError?.(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBranding();
  }, [token]);

  useEffect(() => {
    const channels = resolveSocialChannels(draft);
    const hubUrl = resolveCombinedSocialLandingUrl(draft);
    const targets: Record<string, string> = { hub: hubUrl };
    for (const ch of channels) {
      if (ch.url) targets[ch.key] = ch.url;
    }

    let cancelled = false;
    Promise.all(
      Object.entries(targets).map(async ([k, url]) => {
        const png = await generateHighResQrPng(url, 320);
        return [k, png] as const;
      }),
    )
      .then((entries) => {
        if (!cancelled) setQrPreviews(Object.fromEntries(entries));
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [draft]);

  const handleImageUpload = (
    e: ChangeEvent<HTMLInputElement>,
    field: 'signatureImageDataUrl' | 'sealImageDataUrl' | 'watermarkLogo',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 900 * 1024) {
      onError?.(new Error('Image must be smaller than 900 KB (PNG/WebP/SVG recommended).'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result.startsWith('data:image/')) {
        onError?.(new Error('Invalid image file selected.'));
        return;
      }
      if (field === 'watermarkLogo') {
        setDraft((prev) => ({
          ...prev,
          watermark: {
            ...prev.watermark,
            logoImageDataUrl: result,
          },
        }));
      } else {
        setDraft((prev) => ({
          ...prev,
          ceoSignature: {
            ...prev.ceoSignature,
            [field]: result,
          },
        }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedNotice(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        officialBranding: OfficialBrandingConfig;
        auditLogs?: { id: number; actor_name: string; action: string; details: string; created_at: string }[];
      }>('/api/admin/branding', {
        method: 'PUT',
        token,
        body: draft,
      });
      const updated = mergeOfficialBranding(res.officialBranding);
      setDraft(updated);
      setRuntimeBranding(updated);
      if (Array.isArray(res.auditLogs)) setAuditLogs(res.auditLogs);
      setSavedNotice(
        isBn
          ? 'অফিসিয়াল ব্র্যান্ডিং, CEO স্বাক্ষর ও QR কোড ডাটাবেজে সংরক্ষিত হয়েছে!'
          : 'Official branding, CEO signature, ID Card layout & QR settings saved!',
      );
      onNotify?.(
        isBn
          ? 'অফিসিয়াল ব্র্যান্ডিং, স্বাক্ষর ও QR সেটিংস সফলভাবে আপডেট হয়েছে।'
          : 'Official branding, CEO signature & QR settings saved.',
      );
      onSaved?.();
      await loadBranding();
    } catch (err) {
      onError?.(err);
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setDraft(mergeOfficialBranding(DEFAULT_OFFICIAL_BRANDING));
    setSavedNotice(
      isBn
        ? 'ডিফল্ট সেটিংস প্রিভিউতে লোড হয়েছে। সংরক্ষণ করতে "Save Changes" বাটনে ক্লিক করুন।'
        : 'Default settings loaded in preview. Click Save Changes to persist.',
    );
  };

  const downloadQrAsset = async (url: string, name: string, format: 'png' | 'svg') => {
    if (!url) return;
    if (format === 'png') {
      const dataUrl = await generateHighResQrPng(url, 800);
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `ONNOROKOM-QR-${name}.png`;
      a.click();
    } else {
      const svg = await generateQrSvg(url);
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `ONNOROKOM-QR-${name}.svg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
    }
  };

  const activeWebsite = resolveWebsiteUrl(draft);
  const hubUrl = resolveCombinedSocialLandingUrl(draft);
  const channels = resolveSocialChannels(draft);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-400">
            <ShieldCheck className="w-4 h-4" />
            <span>{isBn ? 'সুপার অ্যাডমিন নিয়ন্ত্রিত ব্র্যান্ডিং ও সনদ স্টুডিও' : 'Super Admin Official Branding, Signature & QR Studio'}</span>
          </div>
          <h3 className="text-xl font-bold text-[#0B2447] dark:text-white mt-1">
            {isBn
              ? 'CEO স্বাক্ষর, অফিসিয়াল ডকুমেন্ট ব্র্যান্ডিং, ID কার্ড ও QR কোড ম্যানেজার'
              : 'CEO Signature, Official Branding, ID Card Layout & QR Manager'}
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            {isBn
              ? 'সব PDF, সার্টিফিকেট, আইডি কার্ড, ভর্তি ফরম ও রসিদে স্বাক্ষর ও QR পরিবর্তন সেভ করার আগে লাইভ প্রিভিউ দেখুন।'
              : 'Configure signature, seal, headers, document toggles, social QR codes, and ID card layout with live preview before saving.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isBn ? 'ডিফল্ট রিসেট' : 'Reset Defaults'}</span>
          </button>
          <button
            type="button"
            disabled={saving || loading}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer disabled:opacity-50"
          >
            {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{saving ? (isBn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : isBn ? 'সব পরিবর্তন সংরক্ষণ করুন' : 'Save Changes'}</span>
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'signature', label: isBn ? 'CEO স্বাক্ষর ও সিল' : 'CEO Signature & Seal', icon: PenTool },
            { id: 'documents', label: isBn ? 'হেডার, ফুটার ও ডকুমেন্ট টগল' : 'Header & Document Toggles', icon: FileCheck2 },
            { id: 'watermark', label: isBn ? 'ডকুমেন্ট লোগো ওয়াটারমার্ক' : 'Document Watermark', icon: ImageIcon },
            { id: 'qr_codes', label: isBn ? 'সোশ্যাল ও ওয়েবসাইট QR কোড' : 'Social & Website QR Codes', icon: QrCode },
            { id: 'id_card', label: isBn ? 'স্টুডেন্ট ID কার্ড (সামনে ও পেছনে)' : 'Student ID Card Front & Back', icon: IdCard },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = studioTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setStudioTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                active
                  ? 'bg-[#0B2447] text-white border-[#0B2447]'
                  : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-sky-400'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: CEO SIGNATURE & SEAL */}
      {studioTab === 'signature' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">CEO Name Line</label>
                <input
                  value={draft.ceoSignature.nameText}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      ceoSignature: { ...p.ceoSignature, nameText: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Title Line</label>
                <input
                  value={draft.ceoSignature.titleText}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      ceoSignature: { ...p.ceoSignature, titleText: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold mb-1">Cursive / Signature Font</label>
                <select
                  value={draft.ceoSignature.fontFamily}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      ceoSignature: { ...p.ceoSignature, fontFamily: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {SIGNATURE_FONTS.map((f) => (
                    <option key={f.label} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Font Size ({draft.ceoSignature.fontSize}px)
                </label>
                <input
                  type="range"
                  min={18}
                  max={38}
                  value={draft.ceoSignature.fontSize}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      ceoSignature: { ...p.ceoSignature, fontSize: Number(e.target.value) },
                    }))
                  }
                  className="w-full mt-2"
                />
              </div>
              <div className="flex items-end gap-3">
                <div className="flex-1">
                  <label className="block font-semibold mb-1">Ink Color</label>
                  <input
                    type="color"
                    value={draft.ceoSignature.color || '#0B2447'}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        ceoSignature: { ...p.ceoSignature, color: e.target.value },
                      }))
                    }
                    className="w-full h-9 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                  />
                </div>
                <div className="flex-1">
                  <label className="block font-semibold mb-1">Alignment</label>
                  <select
                    value={draft.ceoSignature.position}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        ceoSignature: {
                          ...p.ceoSignature,
                          position: e.target.value as 'left' | 'center' | 'right',
                        },
                      }))
                    }
                    className="w-full px-2 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="right">Right</option>
                    <option value="center">Center</option>
                    <option value="left">Left</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold flex items-center justify-between">
                  <span>Handwritten Signature Image (Optional)</span>
                  {draft.ceoSignature.signatureImageDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          ceoSignature: { ...p.ceoSignature, signatureImageDataUrl: '' },
                        }))
                      }
                      className="text-red-600 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 cursor-pointer font-medium">
                  <Upload className="w-3.5 h-3.5 text-sky-600" />
                  <span>Upload Signature PNG/JPG/SVG</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={(e) => handleImageUpload(e, 'signatureImageDataUrl')}
                    className="hidden"
                  />
                </label>
                <p className="text-[11px] text-slate-500">
                  Leave empty to render the crisp cursive typography signature automatically.
                </p>
              </div>

              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold flex items-center justify-between">
                  <span>Official Digital Seal / Stamp</span>
                  {draft.ceoSignature.sealImageDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          ceoSignature: { ...p.ceoSignature, sealImageDataUrl: '' },
                        }))
                      }
                      className="text-red-600 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <input
                  value={draft.ceoSignature.sealText}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      ceoSignature: { ...p.ceoSignature, sealText: e.target.value },
                    }))
                  }
                  placeholder="Seal badge text"
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 cursor-pointer font-medium">
                  <Award className="w-3.5 h-3.5 text-sky-600" />
                  <span>Upload Stamp Image (Optional)</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={(e) => handleImageUpload(e, 'sealImageDataUrl')}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap gap-6 pt-1">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.ceoSignature.visible}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      ceoSignature: { ...p.ceoSignature, visible: e.target.checked },
                    }))
                  }
                />
                <span>Show CEO Signature Globally</span>
              </label>
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.ceoSignature.showSeal}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      ceoSignature: { ...p.ceoSignature, showSeal: e.target.checked },
                    }))
                  }
                />
                <span>Show Digital Seal / Stamp Globally</span>
              </label>
            </div>
          </div>

          {/* Live Preview before saving */}
          <div className="lg:col-span-5 p-5 rounded-xl border-2 border-dashed border-sky-300 dark:border-sky-800 bg-slate-50/70 dark:bg-slate-950 space-y-4">
            <div className="flex items-center justify-between text-xs font-bold text-[#0B2447] dark:text-sky-300">
              <span className="flex items-center gap-1.5">
                <Eye className="w-4 h-4" />
                Live Preview Before Saving
              </span>
              <span className="font-mono text-[10px] text-slate-400">Official Block</span>
            </div>
            <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <CeoOfficialSignature overrideConfig={draft} />
            </div>
            <p className="text-[11px] text-slate-500">
              Exact text format: <strong>{draft.ceoSignature.nameText}</strong> /{' '}
              <strong>{draft.ceoSignature.titleText}</strong>. Automatically switches cleanly in PDFs and cards with zero overlap.
            </p>
          </div>
        </div>
      )}

      {/* TAB 2: OFFICIAL HEADER, FOOTER & DOCUMENT TOGGLES */}
      {studioTab === 'documents' && (
        <div className="space-y-6 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold mb-1">Institution Name (Bengali)</label>
              <input
                value={draft.institutionNameBn}
                onChange={(e) => setDraft((p) => ({ ...p, institutionNameBn: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Institution Name (English)</label>
              <input
                value={draft.institutionNameEn}
                onChange={(e) => setDraft((p) => ({ ...p, institutionNameEn: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-semibold mb-1">Official Address</label>
              <input
                value={draft.address}
                onChange={(e) => setDraft((p) => ({ ...p, address: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Official Mobile</label>
              <input
                value={draft.mobile}
                onChange={(e) => setDraft((p) => ({ ...p, mobile: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Official Email</label>
              <input
                value={draft.email}
                onChange={(e) => setDraft((p) => ({ ...p, email: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Header Subtext</label>
              <input
                value={draft.headerSubtext}
                onChange={(e) => setDraft((p) => ({ ...p, headerSubtext: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Document Footer Note</label>
              <input
                value={draft.footerNote}
                onChange={(e) => setDraft((p) => ({ ...p, footerNote: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="font-bold text-sm text-[#0B2447] dark:text-white">
              Per-Document Signature, Digital Seal & Social QR Controls
            </h4>
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="py-2.5 px-3">Official Document Type</th>
                    <th className="py-2.5 px-3 text-center">CEO Signature</th>
                    <th className="py-2.5 px-3 text-center">Digital Seal</th>
                    <th className="py-2.5 px-3 text-center">Social Hub QR</th>
                    <th className="py-2.5 px-3 text-center">Logo Watermark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {DOC_CONTROL_LABELS.map((item) => {
                    const ctrl = draft.documentControls[item.key];
                    const updateToggle = (
                      field: 'signatureEnabled' | 'sealEnabled' | 'socialQrEnabled' | 'watermarkEnabled',
                      val: boolean,
                    ) => {
                      setDraft((p) => ({
                        ...p,
                        documentControls: {
                          ...p.documentControls,
                          [item.key]: {
                            ...p.documentControls[item.key],
                            [field]: val,
                          },
                        },
                      }));
                    };
                    return (
                      <tr key={item.key}>
                        <td className="py-2.5 px-3 font-medium">
                          {isBn ? item.bn : item.en}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={ctrl.signatureEnabled}
                            onChange={(e) => updateToggle('signatureEnabled', e.target.checked)}
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={ctrl.sealEnabled}
                            onChange={(e) => updateToggle('sealEnabled', e.target.checked)}
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={ctrl.socialQrEnabled}
                            onChange={(e) => updateToggle('socialQrEnabled', e.target.checked)}
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={ctrl.watermarkEnabled !== false}
                            onChange={(e) => updateToggle('watermarkEnabled', e.target.checked)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3 (NEW): OFFICIAL LOGO DOCUMENT WATERMARK */}
      {studioTab === 'watermark' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start text-xs">
          <div className="lg:col-span-6 space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 font-bold text-[#0B2447] dark:text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.watermark.enabled}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        watermark: { ...p.watermark, enabled: e.target.checked },
                      }))
                    }
                  />
                  <span>
                    {isBn
                      ? 'সব অফিসিয়াল ডকুমেন্টে লোগো ওয়াটারমার্ক চালু করুন'
                      : 'Enable Official Logo Watermark on All Documents'}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      watermark: { ...DEFAULT_OFFICIAL_BRANDING.watermark },
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-900 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Restore Watermark Defaults</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Uses the authentic ONNOROKOM IT institution logo with preserved aspect ratio behind foreground text, tables, QR codes, student photos, and the CEO signature. Individual document types can be toggled under Header & Document Toggles.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between font-semibold">
                  <span>Watermark Opacity</span>
                  <span className="font-mono text-sky-700 dark:text-sky-400">
                    {Math.round(draft.watermark.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.03}
                  max={0.25}
                  step={0.01}
                  value={draft.watermark.opacity}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      watermark: { ...p.watermark, opacity: Number(e.target.value) },
                    }))
                  }
                  className="w-full"
                />
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>3% Subtle</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    5%–12% Recommended
                  </span>
                  <span>25% Bold</span>
                </div>
              </div>

              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between font-semibold">
                  <span>Watermark Size Scale</span>
                  <span className="font-mono text-sky-700 dark:text-sky-400">
                    {Math.round(draft.watermark.sizeScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={1.4}
                  step={0.05}
                  value={draft.watermark.sizeScale}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      watermark: { ...p.watermark, sizeScale: Number(e.target.value) },
                    }))
                  }
                  className="w-full"
                />
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>40% Compact</span>
                  <span>100% Standard</span>
                  <span>140% Large</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold mb-1">Watermark Placement</label>
                <select
                  value={draft.watermark.position}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      watermark: {
                        ...p.watermark,
                        position: e.target.value as OfficialBrandingConfig['watermark']['position'],
                      },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="center">Center (Standard Security Seal)</option>
                  <option value="diagonal-center">Center Diagonal (-16° Security Angle)</option>
                  <option value="top-center">Upper Center Body</option>
                  <option value="bottom-center">Lower Center Body</option>
                </select>
              </div>

              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between font-semibold">
                  <span>Logo Source</span>
                  {draft.watermark.logoImageDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          watermark: { ...p.watermark, logoImageDataUrl: '' },
                        }))
                      }
                      className="text-red-600 hover:underline cursor-pointer"
                    >
                      Use Default Official Logo
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2.5">
                  <img
                    src={draft.watermark.logoImageDataUrl || ASSETS.logo}
                    alt="Active Watermark Logo"
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded border border-slate-200 bg-white object-contain p-0.5 shrink-0"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 cursor-pointer font-medium">
                    <Upload className="w-3.5 h-3.5 text-sky-600" />
                    <span>Replace Logo (Optional)</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={(e) => handleImageUpload(e, 'watermarkLogo')}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Live Document Watermark Preview */}
          <div className="lg:col-span-6 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-[#0B2447] dark:text-sky-300">
              <span className="flex items-center gap-1.5">
                <Eye className="w-4 h-4" />
                <span>Live Official Document Watermark Preview</span>
              </span>
              <span className="font-mono text-[10px] text-slate-400">
                {draft.watermark.enabled
                  ? `${Math.round(draft.watermark.opacity * 100)}% · ${draft.watermark.position}`
                  : 'Watermark Disabled'}
              </span>
            </div>
            <div className="relative overflow-hidden rounded-xl border-2 border-[#0B2447] bg-white text-slate-900 p-5 shadow-sm space-y-4">
              <OfficialLogoWatermark
                docKey="certificate"
                sizeVariant="document"
                brandingOverride={draft}
              />
              <div className="relative z-10 border-b-2 border-[#0B2447] pb-3 flex items-center gap-3">
                <img
                  src={ASSETS.logo}
                  alt="ONNOROKOM IT"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded border border-slate-200 bg-white object-contain p-0.5 shrink-0"
                />
                <div>
                  <div className="font-extrabold text-sm text-[#0B2447]">{draft.institutionNameEn}</div>
                  <div className="text-xs font-semibold text-sky-700">{draft.institutionNameBn}</div>
                  <div className="text-[10px] text-slate-500">{draft.address}</div>
                </div>
              </div>

              <div className="relative z-10 space-y-2">
                <div className="text-center font-bold uppercase tracking-wider text-xs text-[#0B2447]">
                  Official Academic Transcript / Sample Document Body
                </div>
                <div className="grid grid-cols-2 gap-2 p-3 rounded border border-slate-200 bg-slate-50/75 text-[11px]">
                  <div>
                    <span className="text-slate-500 block text-[10px]">Trainee Name</span>
                    <strong>Sample Trainee</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Student ID</span>
                    <strong className="font-mono">OIT-STU-2026-001</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Course</span>
                    <strong>Professional Computer & AI</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Result Status</span>
                    <strong className="text-emerald-700">PASSED (Grade A+)</strong>
                  </div>
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed">
                  অন্যরকম আইটি-র সকল অফিসিয়াল সার্টিফিকেট, আইডি কার্ড, ভর্তি ফরম, অঙ্গীকারনামা, পরীক্ষার ফলাফল ও রসিদে এই ওয়াটারমার্ক স্বচ্ছভাবে প্রদর্শিত হবে।
                </p>
              </div>

              <div className="relative z-10 pt-2 border-t border-slate-200 flex items-end justify-between gap-4">
                <div className="text-[10px] text-slate-500">
                  {draft.footerNote}
                </div>
                <CeoOfficialSignature overrideConfig={draft} compact />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SOCIAL & WEBSITE QR CODES */}
      {studioTab === 'qr_codes' && (
        <div className="space-y-6 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold mb-1">WhatsApp Official URL</label>
              <input
                value={draft.socialLinks.whatsappUrl}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    socialLinks: { ...p.socialLinks, whatsappUrl: e.target.value },
                  }))
                }
                placeholder="https://wa.me/8801861298104"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Facebook Page URL</label>
              <input
                value={draft.socialLinks.facebookUrl}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    socialLinks: { ...p.socialLinks, facebookUrl: e.target.value },
                  }))
                }
                placeholder="https://www.facebook.com/share/1F4GRGmEpo/"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">TikTok Official URL</label>
              <input
                value={draft.socialLinks.tiktokUrl}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    socialLinks: { ...p.socialLinks, tiktokUrl: e.target.value },
                  }))
                }
                placeholder="https://www.tiktok.com/@onnorokomit..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">
                Official Website URL (Leave blank to auto-use active URL)
              </label>
              <input
                value={draft.socialLinks.websiteUrl}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    websiteUrl: e.target.value,
                    socialLinks: { ...p.socialLinks, websiteUrl: e.target.value },
                  }))
                }
                placeholder={activeWebsite || 'Uses currently active URL'}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <span className="text-[10px] text-slate-500 mt-0.5 block">
                Active Website URL resolved: <strong>{activeWebsite}</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-6 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={draft.socialLinks.showSocialQrOnIdBack}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    socialLinks: { ...p.socialLinks, showSocialQrOnIdBack: e.target.checked },
                  }))
                }
              />
              <span>Show Combined Social QR on Student ID Back</span>
            </label>
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={draft.socialLinks.showSocialQrOnDocuments}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    socialLinks: { ...p.socialLinks, showSocialQrOnDocuments: e.target.checked },
                  }))
                }
              />
              <span>Allow Social Hub QR on Enabled Documents</span>
            </label>
          </div>

          {/* Combined Hub QR + 4 Individual QR Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="p-3.5 rounded-xl border-2 border-[#0B2447] dark:border-sky-600 bg-sky-50/40 dark:bg-sky-950/20 flex flex-col items-center text-center space-y-2">
              <div className="font-bold text-[#0B2447] dark:text-white">All-in-One Hub QR</div>
              {qrPreviews.hub && (
                <img src={qrPreviews.hub} alt="All-in-One Hub QR" className="w-32 h-32 rounded bg-white p-1 border" />
              )}
              <a
                href="#social-links"
                className="text-[10px] font-mono text-sky-700 dark:text-sky-400 underline break-all"
              >
                /#social-links
              </a>
              <div className="flex gap-1.5 w-full pt-1">
                <button
                  type="button"
                  onClick={() => downloadQrAsset(hubUrl, 'All-Channels-Hub', 'png')}
                  className="flex-1 px-2 py-1.5 rounded bg-[#0B2447] text-white font-semibold cursor-pointer"
                >
                  PNG
                </button>
                <button
                  type="button"
                  onClick={() => downloadQrAsset(hubUrl, 'All-Channels-Hub', 'svg')}
                  className="flex-1 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  SVG
                </button>
              </div>
            </div>

            {channels.map((ch) => (
              <div
                key={ch.key}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-col items-center text-center space-y-2"
              >
                <div className="font-bold text-[#0B2447] dark:text-white">{ch.label}</div>
                {qrPreviews[ch.key] ? (
                  <img
                    src={qrPreviews[ch.key]}
                    alt={`${ch.label} QR`}
                    className="w-32 h-32 rounded bg-white p-1 border"
                  />
                ) : (
                  <div className="w-32 h-32 rounded bg-slate-100 border" />
                )}
                <a
                  href={ch.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] text-sky-700 dark:text-sky-400 hover:underline"
                >
                  <span>Test Link</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <div className="flex gap-1.5 w-full pt-1">
                  <button
                    type="button"
                    onClick={() => downloadQrAsset(ch.url, ch.key, 'png')}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-[#0B2447] text-white font-semibold cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadQrAsset(ch.url, ch.key, 'svg')}
                    className="flex-1 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                  >
                    SVG
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: STUDENT ID CARD LAYOUT */}
      {studioTab === 'id_card' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start text-xs">
          <div className="lg:col-span-6 space-y-4">
            <div>
              <label className="block font-semibold mb-1">ID Card Front Layout Style</label>
              <select
                value={draft.idCardLayout.layoutStyle}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    idCardLayout: {
                      ...p.idCardLayout,
                      layoutStyle: e.target.value as OfficialBrandingConfig['idCardLayout']['layoutStyle'],
                    },
                  }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="classic-navy">Classic Navy (Portrait Center + Header Banner)</option>
                <option value="modern-split">Modern Split (Gradient Header + Side Photo)</option>
                <option value="compact-minimal">Compact Minimal (Slate Accent Bar)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.idCardLayout.showLogo}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      idCardLayout: { ...p.idCardLayout, showLogo: e.target.checked },
                    }))
                  }
                />
                <span>Front: Institution Logo</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.idCardLayout.showPhoto}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      idCardLayout: { ...p.idCardLayout, showPhoto: e.target.checked },
                    }))
                  }
                />
                <span>Front: Student Photo</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.idCardLayout.showVerificationQr}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      idCardLayout: { ...p.idCardLayout, showVerificationQr: e.target.checked },
                    }))
                  }
                />
                <span>Front: Verification QR</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.idCardLayout.showSocialQrBack}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      idCardLayout: { ...p.idCardLayout, showSocialQrBack: e.target.checked },
                    }))
                  }
                />
                <span>Back: Official Social QR</span>
              </label>
            </div>

            <div>
              <label className="block font-semibold mb-1">Back Side: Student Instructions</label>
              <textarea
                rows={4}
                value={draft.idCardLayout.backInstructions}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    idCardLayout: { ...p.idCardLayout, backInstructions: e.target.value },
                  }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Back Side: Emergency / Lost Card Line</label>
              <input
                value={draft.idCardLayout.emergencyNote}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    idCardLayout: { ...p.idCardLayout, emergencyNote: e.target.value },
                  }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col items-center space-y-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="text-xs font-bold text-[#0B2447] dark:text-sky-300 flex items-center gap-1.5">
              <Eye className="w-4 h-4" />
              <span>Live Front & Back ID Card Preview</span>
            </div>
            <BrandedIdCard
              fullName="Sample Trainee (Preview)"
              idCode="OIT-STU-2026-001"
              role="Trainee"
              courseLabel="Professional Computer & AI"
              batchCode="BC-2605"
              admissionDate="2026-11-01"
              issueDate="2026-11-02"
              validUntil="2027-11-02"
              status="VALID"
              showActions={false}
              overrideBranding={draft}
            />
          </div>
        </div>
      )}

      {/* Recent Branding Audit History */}
      {auditLogs.length > 0 && (
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="text-xs font-bold text-[#0B2447] dark:text-white">
            Recent Official Branding & Signature Audit History
          </div>
          <div className="max-h-32 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-[11px] font-mono">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-1.5 flex flex-wrap justify-between gap-2 text-slate-600 dark:text-slate-400">
                <span>
                  [{log.created_at}] <strong>{log.actor_name}</strong> · {log.details}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
