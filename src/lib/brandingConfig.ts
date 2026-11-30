import { DEFAULT_OFFICIAL_BRANDING } from '../data/onnorokomData';
import type {
  DocumentBrandingToggle,
  DocumentControlKey,
  OfficialBrandingConfig,
  SocialChannelItem,
} from '../types/onnorokom';

let runtimeBranding: OfficialBrandingConfig = cloneDefault();
const listeners = new Set<(cfg: OfficialBrandingConfig) => void>();

function cloneDefault(): OfficialBrandingConfig {
  return JSON.parse(JSON.stringify(DEFAULT_OFFICIAL_BRANDING)) as OfficialBrandingConfig;
}

export function mergeOfficialBranding(
  raw?: Partial<OfficialBrandingConfig> | null,
): OfficialBrandingConfig {
  const base = cloneDefault();
  if (!raw || typeof raw !== 'object') return base;

  return {
    institutionNameBn: raw.institutionNameBn?.trim() || base.institutionNameBn,
    institutionNameEn: raw.institutionNameEn?.trim() || base.institutionNameEn,
    address: raw.address?.trim() || base.address,
    mobile: raw.mobile?.trim() || base.mobile,
    email: raw.email?.trim() || base.email,
    websiteUrl: typeof raw.websiteUrl === 'string' ? raw.websiteUrl.trim() : base.websiteUrl,
    headerSubtext:
      typeof raw.headerSubtext === 'string' ? raw.headerSubtext : base.headerSubtext,
    footerNote: typeof raw.footerNote === 'string' ? raw.footerNote : base.footerNote,
    ceoSignature: {
      ...base.ceoSignature,
      ...(raw.ceoSignature || {}),
      fontSize:
        typeof raw.ceoSignature?.fontSize === 'number' &&
        raw.ceoSignature.fontSize >= 14 &&
        raw.ceoSignature.fontSize <= 40
          ? raw.ceoSignature.fontSize
          : base.ceoSignature.fontSize,
    },
    socialLinks: {
      ...base.socialLinks,
      ...(raw.socialLinks || {}),
    },
    idCardLayout: {
      ...base.idCardLayout,
      ...(raw.idCardLayout || {}),
    },
    watermark: {
      enabled:
        typeof raw.watermark?.enabled === 'boolean' ? raw.watermark.enabled : base.watermark.enabled,
      logoImageDataUrl:
        typeof raw.watermark?.logoImageDataUrl === 'string'
          ? raw.watermark.logoImageDataUrl
          : base.watermark.logoImageDataUrl,
      opacity:
        typeof raw.watermark?.opacity === 'number' &&
        raw.watermark.opacity >= 0.03 &&
        raw.watermark.opacity <= 0.25
          ? Math.round(raw.watermark.opacity * 100) / 100
          : base.watermark.opacity,
      sizeScale:
        typeof raw.watermark?.sizeScale === 'number' &&
        raw.watermark.sizeScale >= 0.3 &&
        raw.watermark.sizeScale <= 1.5
          ? Math.round(raw.watermark.sizeScale * 100) / 100
          : base.watermark.sizeScale,
      position: ['center', 'top-center', 'bottom-center', 'diagonal-center'].includes(
        String(raw.watermark?.position),
      )
        ? (raw.watermark!.position as OfficialBrandingConfig['watermark']['position'])
        : base.watermark.position,
    },
    documentControls: {
      certificate: { ...base.documentControls.certificate, ...(raw.documentControls?.certificate || {}) },
      idCard: { ...base.documentControls.idCard, ...(raw.documentControls?.idCard || {}) },
      admissionForm: {
        ...base.documentControls.admissionForm,
        ...(raw.documentControls?.admissionForm || {}),
      },
      admissionAgreement: {
        ...base.documentControls.admissionAgreement,
        ...(raw.documentControls?.admissionAgreement || {}),
      },
      paymentReceipt: {
        ...base.documentControls.paymentReceipt,
        ...(raw.documentControls?.paymentReceipt || {}),
      },
      examResult: { ...base.documentControls.examResult, ...(raw.documentControls?.examResult || {}) },
      attendanceReport: {
        ...base.documentControls.attendanceReport,
        ...(raw.documentControls?.attendanceReport || {}),
      },
      classRoutine: { ...base.documentControls.classRoutine, ...(raw.documentControls?.classRoutine || {}) },
      studentDocument: {
        ...base.documentControls.studentDocument,
        ...(raw.documentControls?.studentDocument || {}),
      },
      assignmentReport: {
        ...base.documentControls.assignmentReport,
        ...(raw.documentControls?.assignmentReport || {}),
      },
    },
  };
}

export function getEffectiveBranding(): OfficialBrandingConfig {
  return runtimeBranding;
}

export function setRuntimeBranding(raw?: Partial<OfficialBrandingConfig> | null): OfficialBrandingConfig {
  runtimeBranding = mergeOfficialBranding(raw);
  listeners.forEach((fn) => fn(runtimeBranding));
  return runtimeBranding;
}

export function subscribeBranding(listener: (cfg: OfficialBrandingConfig) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resolveWebsiteUrl(branding?: OfficialBrandingConfig | null): string {
  const cfg = branding || runtimeBranding;
  const configured = (cfg.socialLinks?.websiteUrl || cfg.websiteUrl || '').trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return '';
}

export function resolveCombinedSocialLandingUrl(branding?: OfficialBrandingConfig | null): string {
  const base = resolveWebsiteUrl(branding);
  return base ? `${base}/#social-links` : '#social-links';
}

export function resolveSocialChannels(branding?: OfficialBrandingConfig | null): SocialChannelItem[] {
  const cfg = branding || runtimeBranding;
  return [
    {
      key: 'whatsapp',
      label: 'WhatsApp',
      url: cfg.socialLinks.whatsappUrl || DEFAULT_OFFICIAL_BRANDING.socialLinks.whatsappUrl,
      enabled: cfg.socialLinks.enableWhatsappQr !== false,
    },
    {
      key: 'facebook',
      label: 'Facebook',
      url: cfg.socialLinks.facebookUrl || DEFAULT_OFFICIAL_BRANDING.socialLinks.facebookUrl,
      enabled: cfg.socialLinks.enableFacebookQr !== false,
    },
    {
      key: 'tiktok',
      label: 'TikTok',
      url: cfg.socialLinks.tiktokUrl || DEFAULT_OFFICIAL_BRANDING.socialLinks.tiktokUrl,
      enabled: cfg.socialLinks.enableTiktokQr !== false,
    },
    {
      key: 'website',
      label: 'Official Website',
      url: resolveWebsiteUrl(cfg),
      enabled: cfg.socialLinks.enableWebsiteQr !== false,
    },
  ];
}

export function getDocumentControl(
  branding: OfficialBrandingConfig,
  docKey: DocumentControlKey,
): DocumentBrandingToggle {
  return (
    branding.documentControls?.[docKey] || {
      signatureEnabled: true,
      sealEnabled: true,
      socialQrEnabled: false,
      watermarkEnabled: true,
    }
  );
}
