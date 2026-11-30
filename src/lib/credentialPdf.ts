import QRCode from 'qrcode';
import { ASSETS } from '../data/onnorokomData';
import type {
  AdmissionRuleItem,
  DocumentControlKey,
  OfficialBrandingConfig,
} from '../types/onnorokom';
import {
  getDocumentControl,
  getEffectiveBranding,
  resolveCombinedSocialLandingUrl,
  resolveWebsiteUrl,
} from './brandingConfig';

export async function generateQrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    width: 260,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0B2447',
      light: '#FFFFFF',
    },
  });
}

export async function generateHighResQrPng(text: string, width = 600): Promise<string> {
  return QRCode.toDataURL(text, {
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0B2447',
      light: '#FFFFFF',
    },
  });
}

export async function generateQrSvg(text: string): Promise<string> {
  return QRCode.toString(text, {
    type: 'svg',
    width: 400,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0B2447',
      light: '#FFFFFF',
    },
  });
}

async function fetchImageAsPngDataUrl(url?: string | null, token?: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:image/png;base64,')) return url;
  try {
    const headers: Record<string, string> = {};
    if (token && url.startsWith('/api/')) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = url.startsWith('data:')
      ? await fetch(url)
      : await fetch(url, {
          credentials: 'include',
          headers: Object.keys(headers).length > 0 ? headers : undefined,
        });
    if (!res.ok) return null;
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = objUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 450;
      canvas.height = img.naturalHeight || 600;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      return canvas.toDataURL('image/png');
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    return null;
  }
}

async function fetchTransparentOverlayPng(dataUrl?: string | null): Promise<string | null> {
  if (!dataUrl) return null;
  if (dataUrl.startsWith('data:image/png;base64,')) return dataUrl;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Overlay decode failed'));
      el.src = dataUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 420;
    canvas.height = img.naturalHeight || 160;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

async function ensureFontsLoaded(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts) {
    try {
      const loaders: Promise<unknown>[] = [document.fonts.ready];
      if (typeof document.fonts.load === 'function') {
        loaders.push(
          document.fonts.load('400 24px "Hind Siliguri"').catch(() => []),
          document.fonts.load('700 28px "Hind Siliguri"').catch(() => []),
          document.fonts.load('700 32px "Dancing Script"').catch(() => []),
          document.fonts.load('400 34px "Great Vibes"').catch(() => []),
          document.fonts.load('400 34px "Alex Brush"').catch(() => []),
        );
      }
      await Promise.race([
        Promise.all(loaders),
        new Promise((resolve) => setTimeout(resolve, 1800)),
      ]);
    } catch {
      // Proceed gracefully if document.fonts rejects
    }
  }
}

function hasBengali(text?: string | null): boolean {
  return Boolean(text && /[\u0980-\u09FF]/.test(text));
}

function renderBannerTextPng(
  text: string,
  options: {
    width: number;
    height: number;
    fontSize: number;
    color: string;
    bg?: string;
    align?: CanvasTextAlign;
    bold?: boolean;
  },
): string {
  const canvas = document.createElement('canvas');
  canvas.width = options.width;
  canvas.height = options.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  if (options.bg) {
    ctx.fillStyle = options.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.fillStyle = options.color;
  let fontSize = options.fontSize;
  const fontFamily = '"Hind Siliguri", "Plus Jakarta Sans", sans-serif';
  ctx.font = `${options.bold ? 'bold ' : ''}${fontSize}px ${fontFamily}`;
  const maxAllowed = canvas.width - 10;
  let measured = ctx.measureText(text).width;
  while (measured > maxAllowed && fontSize > Math.max(12, Math.floor(options.fontSize * 0.65))) {
    fontSize -= 2;
    ctx.font = `${options.bold ? 'bold ' : ''}${fontSize}px ${fontFamily}`;
    measured = ctx.measureText(text).width;
  }
  ctx.textBaseline = 'middle';
  ctx.textAlign = options.align || 'left';
  const x = options.align === 'center' ? canvas.width / 2 : 4;
  ctx.fillText(text, x, canvas.height / 2, maxAllowed);
  return canvas.toDataURL('image/png');
}

function renderWrappedBannerTextPng(
  text: string,
  options: {
    width: number;
    fontSize: number;
    lineHeight: number;
    maxLines: number;
    color: string;
    bg?: string;
    bold?: boolean;
  },
): { dataUrl: string; lineCount: number; height: number } {
  const canvas = document.createElement('canvas');
  canvas.width = options.width;
  const fontFamily = '"Hind Siliguri", "Plus Jakarta Sans", sans-serif';
  const measureCtx = canvas.getContext('2d');
  if (!measureCtx) {
    return { dataUrl: '', lineCount: 1, height: options.lineHeight };
  }
  measureCtx.font = `${options.bold ? 'bold ' : ''}${options.fontSize}px ${fontFamily}`;
  const maxWidth = options.width - 12;
  const words = (text || '-').split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  const pushWrappedToken = (token: string) => {
    for (const ch of Array.from(token)) {
      const next = current + ch;
      if (measureCtx.measureText(next).width > maxWidth && current) {
        lines.push(current);
        current = ch;
      } else {
        current = next;
      }
    }
  };

  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (measureCtx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (current) {
      lines.push(current);
      current = '';
      if (measureCtx.measureText(w).width > maxWidth) {
        pushWrappedToken(w);
      } else {
        current = w;
      }
    } else {
      pushWrappedToken(w);
    }
    if (lines.length >= options.maxLines) break;
  }
  if (current && lines.length < options.maxLines) {
    lines.push(current);
  }
  if (lines.length === 0) lines.push('-');

  const finalLines = lines.slice(0, options.maxLines);
  const canvasHeight = Math.max(options.lineHeight + 8, finalLines.length * options.lineHeight + 8);
  canvas.height = canvasHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: '', lineCount: finalLines.length, height: canvasHeight };
  }
  if (options.bg) {
    ctx.fillStyle = options.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.fillStyle = options.color;
  ctx.font = `${options.bold ? 'bold ' : ''}${options.fontSize}px ${fontFamily}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  finalLines.forEach((line, idx) => {
    const y = 4 + idx * options.lineHeight + options.lineHeight / 2;
    ctx.fillText(line, 4, y, maxWidth);
  });

  return {
    dataUrl: canvas.toDataURL('image/png'),
    lineCount: finalLines.length,
    height: canvasHeight,
  };
}

function renderCursiveSignatureTextPng(
  nameText: string,
  fontFamily: string,
  color: string,
  bg?: string,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = 560;
  canvas.height = 110;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.fillStyle = color || '#0B2447';
  const safeFont = fontFamily || 'Mistral, "Dancing Script", "Great Vibes", cursive';
  let size = 60;
  ctx.font = `italic 600 ${size}px ${safeFont}`;
  while (ctx.measureText(nameText).width > canvas.width - 28 && size > 28) {
    size -= 4;
    ctx.font = `italic 600 ${size}px ${safeFont}`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(nameText, canvas.width / 2, canvas.height / 2 + 4, canvas.width - 20);
  return canvas.toDataURL('image/png');
}

// Draws clean Official Seal without overlapping signature or QR
async function drawOfficialSealGraphic(
  doc: any,
  cx: number,
  cy: number,
  radius: number,
  branding: OfficialBrandingConfig,
  sealTextOverride?: string,
): Promise<void> {
  const sealImg = await fetchTransparentOverlayPng(branding.ceoSignature.sealImageDataUrl);
  if (sealImg) {
    doc.addImage(sealImg, 'PNG', cx - radius, cy - radius, radius * 2, radius * 2);
    return;
  }

  doc.setDrawColor(2, 132, 199);
  doc.setLineWidth(0.75);
  doc.circle(cx, cy, radius);
  doc.setLineWidth(0.3);
  doc.circle(cx, cy, radius * 0.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(Math.max(4.6, radius * 0.44));
  doc.setTextColor(11, 36, 71);
  doc.text(branding.institutionNameEn.slice(0, 18).toUpperCase(), cx, cy - radius * 0.16, {
    align: 'center',
  });
  doc.setTextColor(2, 132, 199);
  doc.text('OFFICIAL SEAL', cx, cy + radius * 0.12, { align: 'center' });
  doc.setFontSize(Math.max(4, radius * 0.36));
  doc.setTextColor(71, 85, 105);
  const shortLoc = (sealTextOverride || branding.ceoSignature.sealText || 'BISHWANATH, SYLHET')
    .split('·')
    .pop()
    ?.trim()
    .slice(0, 20) || 'BISHWANATH, SYLHET';
  doc.text(shortLoc, cx, cy + radius * 0.4, { align: 'center' });
}

// Draws standardized CEO signature block cleanly at exact coordinates without overlapping adjacent text
async function drawCeoSignatureGraphic(
  doc: any,
  opts: {
    xCenter: number;
    baselineY: number;
    lineWidth?: number;
    branding: OfficialBrandingConfig;
    ceoLineOverride?: string;
    compact?: boolean;
    bgHex?: string;
  },
): Promise<void> {
  const sig = opts.branding.ceoSignature;
  const lineW = opts.lineWidth || (opts.compact ? 32 : 56);
  const nameText = sig.nameText || 'MUHAMMAD HIRA';
  const titleText = sig.titleText || 'CEO – ONNOROKOM IT';

  const uploadedImg = await fetchTransparentOverlayPng(sig.signatureImageDataUrl);
  const sigImgW = opts.compact ? 28 : 42;
  const sigImgH = opts.compact ? 6.5 : 10;

  if (uploadedImg) {
    doc.addImage(
      uploadedImg,
      'PNG',
      opts.xCenter - sigImgW / 2,
      opts.baselineY - sigImgH - 1.2,
      sigImgW,
      sigImgH,
    );
  } else {
    const cursivePng = renderCursiveSignatureTextPng(
      nameText,
      sig.fontFamily,
      sig.color || '#0B2447',
    );
    if (cursivePng) {
      doc.addImage(
        cursivePng,
        'PNG',
        opts.xCenter - sigImgW / 2,
        opts.baselineY - sigImgH - 0.8,
        sigImgW,
        sigImgH,
      );
    }
  }

  doc.setDrawColor(11, 36, 71);
  doc.setLineWidth(opts.compact ? 0.35 : 0.45);
  doc.line(opts.xCenter - lineW / 2, opts.baselineY, opts.xCenter + lineW / 2, opts.baselineY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(opts.compact ? 6.3 : 8.4);
  doc.setTextColor(11, 36, 71);

  if (opts.ceoLineOverride && opts.ceoLineOverride !== `${nameText} · ${titleText}` && opts.ceoLineOverride !== nameText) {
    doc.text(opts.ceoLineOverride, opts.xCenter, opts.baselineY + (opts.compact ? 3 : 4.2), {
      align: 'center',
      maxWidth: lineW + 6,
    });
  } else {
    doc.text(nameText, opts.xCenter, opts.baselineY + (opts.compact ? 2.8 : 4), {
      align: 'center',
    });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(opts.compact ? 5.3 : 7.2);
    doc.setTextColor(2, 132, 199);
    doc.text(titleText, opts.xCenter, opts.baselineY + (opts.compact ? 5.2 : 7.6), {
      align: 'center',
    });
  }
}

// Standardized A4 Portrait/Landscape Institution Header
async function drawStandardOfficialHeader(
  doc: any,
  opts: {
    pageW: number;
    margin: number;
    headerH?: number;
    branding: OfficialBrandingConfig;
    rightBadgeTitle?: string;
    rightBadgeSub?: string;
  },
): Promise<void> {
  const h = opts.headerH || 34;
  const m = opts.margin;
  const contentW = opts.pageW - m * 2;
  const b = opts.branding;
  const websiteUrl = resolveWebsiteUrl(b);

  doc.setFillColor(11, 36, 71);
  doc.rect(m, m, contentW, h, 'F');

  const logoPng = await fetchImageAsPngDataUrl(ASSETS.logo);
  if (logoPng) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(m + 5, m + 4.5, 22, 22, 2, 2, 'F');
    doc.addImage(logoPng, 'PNG', m + 6, m + 5.5, 20, 20);
  }

  const textStartX = m + 33;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.text(b.institutionNameEn, textStartX, m + 9.5);

  const bnBanner = renderBannerTextPng(b.institutionNameBn, {
    width: 980,
    height: 46,
    fontSize: 27,
    color: '#BAE6FD',
    bg: '#0B2447',
    bold: true,
  });
  if (bnBanner) {
    doc.addImage(bnBanner, 'PNG', textStartX - 0.5, m + 11.5, 110, 5.5);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(226, 232, 240);
  doc.text(b.address, textStartX, m + 21.5, { maxWidth: opts.rightBadgeTitle ? contentW - 102 : contentW - 38 });
  const contactLine = `Mobile: ${b.mobile}  |  Email: ${b.email}${websiteUrl ? `  |  ${websiteUrl}` : ''}`;
  doc.text(contactLine, textStartX, m + 26.8, { maxWidth: opts.rightBadgeTitle ? contentW - 102 : contentW - 38 });

  if (opts.rightBadgeTitle) {
    const badgeW = 64;
    const badgeX = m + contentW - badgeW - 4;
    doc.setFillColor(2, 132, 199);
    doc.roundedRect(badgeX, m + 5.5, badgeW, 18, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.text(opts.rightBadgeTitle, badgeX + badgeW / 2, m + 12.5, { align: 'center', maxWidth: badgeW - 4 });
    if (opts.rightBadgeSub) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.text(opts.rightBadgeSub, badgeX + badgeW / 2, m + 18.5, { align: 'center', maxWidth: badgeW - 4 });
    }
  }
}

// Standardized Footer Block (Signature + Seal + Optional Social QR, strictly non-overlapping)
async function drawStandardDocumentFooter(
  doc: any,
  opts: {
    pageW: number;
    margin: number;
    baselineY: number;
    docKey: DocumentControlKey;
    branding: OfficialBrandingConfig;
    leftLabel?: string;
    includeApplicantSig?: boolean;
  },
): Promise<void> {
  const b = opts.branding;
  const ctrl = getDocumentControl(b, opts.docKey);
  const showSig = b.ceoSignature.visible && ctrl.signatureEnabled;
  const showSeal = b.ceoSignature.showSeal && ctrl.sealEnabled;
  const showSocialQr = b.socialLinks.showSocialQrOnDocuments && ctrl.socialQrEnabled;

  // Position zones safely on page
  const leftEdge = opts.margin + 6;
  const rightEdge = opts.pageW - opts.margin - 6;

  if (opts.includeApplicantSig) {
    doc.setDrawColor(100, 116, 139);
    doc.line(leftEdge, opts.baselineY, leftEdge + 52, opts.baselineY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(11, 36, 71);
    doc.text(opts.leftLabel || 'Applicant / Trainee Signature', leftEdge + 26, opts.baselineY + 4.5, {
      align: 'center',
    });
  } else if (showSocialQr) {
    const hubQr = await generateQrDataUrl(resolveCombinedSocialLandingUrl(b));
    doc.addImage(hubQr, 'PNG', leftEdge, opts.baselineY - 14, 17, 17);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.setTextColor(11, 36, 71);
    doc.text('Official Links', leftEdge + 8.5, opts.baselineY + 5.2, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.4);
    doc.setTextColor(100, 116, 139);
    doc.text('Scan QR to Connect', leftEdge + 8.5, opts.baselineY + 8, { align: 'center' });
  }

  if (showSeal) {
    const sealX = opts.includeApplicantSig ? opts.pageW / 2 - 4 : opts.pageW / 2;
    await drawOfficialSealGraphic(doc, sealX, opts.baselineY - 4, 10.5, b);
  }

  if (showSig) {
    const sigPos = b.ceoSignature.position || 'right';
    const sigX =
      sigPos === 'left' && !opts.includeApplicantSig && !showSocialQr
        ? leftEdge + 28
        : sigPos === 'center' && !showSeal
          ? opts.pageW / 2
          : rightEdge - 28;
    await drawCeoSignatureGraphic(doc, {
      xCenter: sigX,
      baselineY: opts.baselineY,
      lineWidth: 54,
      branding: b,
    });
  }
}

async function renderWatermarkPng(
  logoUrl: string,
  opacity: number,
  diagonal: boolean,
): Promise<{ pngDataUrl: string; aspectRatio: number } | null> {
  try {
    const res = logoUrl.startsWith('data:')
      ? await fetch(logoUrl)
      : await fetch(logoUrl, { credentials: 'include' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Watermark logo load failed'));
        el.src = objUrl;
      });

      const natW = Math.max(64, img.naturalWidth || 400);
      const natH = Math.max(64, img.naturalHeight || 400);
      const maxDim = 640;
      const scale = Math.min(1, maxDim / Math.max(natW, natH));
      const drawW = Math.max(40, Math.round(natW * scale));
      const drawH = Math.max(40, Math.round(natH * scale));

      const rawCanvas = document.createElement('canvas');
      rawCanvas.width = drawW;
      rawCanvas.height = drawH;
      const rawCtx = rawCanvas.getContext('2d');
      if (!rawCtx) return null;
      rawCtx.drawImage(img, 0, 0, drawW, drawH);

      const imgData = rawCtx.getImageData(0, 0, drawW, drawH);
      const px = imgData.data;
      const clampedOpacity = Math.max(0.03, Math.min(0.25, opacity));

      for (let i = 0; i < px.length; i += 4) {
        const r = px[i];
        const g = px[i + 1];
        const b = px[i + 2];
        const a = px[i + 3];
        // Strip solid white rectangular paper background so watermark stays cleanly transparent
        if (a === 0 || (r > 244 && g > 244 && b > 244)) {
          px[i + 3] = 0;
        } else {
          px[i + 3] = Math.max(1, Math.round(a * clampedOpacity));
        }
      }
      rawCtx.putImageData(imgData, 0, 0);

      if (!diagonal) {
        return {
          pngDataUrl: rawCanvas.toDataURL('image/png'),
          aspectRatio: drawW / drawH,
        };
      }

      const angle = (-16 * Math.PI) / 180;
      const cos = Math.abs(Math.cos(angle));
      const sin = Math.abs(Math.sin(angle));
      const rotW = Math.ceil(drawW * cos + drawH * sin);
      const rotH = Math.ceil(drawW * sin + drawH * cos);
      const rotCanvas = document.createElement('canvas');
      rotCanvas.width = rotW;
      rotCanvas.height = rotH;
      const rotCtx = rotCanvas.getContext('2d');
      if (!rotCtx) {
        return { pngDataUrl: rawCanvas.toDataURL('image/png'), aspectRatio: drawW / drawH };
      }
      rotCtx.translate(rotW / 2, rotH / 2);
      rotCtx.rotate(angle);
      rotCtx.drawImage(rawCanvas, -drawW / 2, -drawH / 2);
      return {
        pngDataUrl: rotCanvas.toDataURL('image/png'),
        aspectRatio: rotW / rotH,
      };
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    return null;
  }
}

export async function drawDocumentWatermark(
  doc: import('jspdf').jsPDF,
  opts: {
    pageW: number;
    pageH: number;
    docKey: DocumentControlKey;
    branding?: OfficialBrandingConfig;
    centerY?: number;
    maxW?: number;
    maxH?: number;
    opacityMultiplier?: number;
  },
): Promise<void> {
  const b = opts.branding || getEffectiveBranding();
  const wm = b.watermark;
  const ctrl = getDocumentControl(b, opts.docKey);
  if (!wm?.enabled || ctrl.watermarkEnabled === false) return;

  const logoSrc = wm.logoImageDataUrl || ASSETS.logo;
  const effectiveOpacity = Math.max(
    0.03,
    Math.min(0.25, wm.opacity * (opts.opacityMultiplier ?? 1)),
  );
  const rendered = await renderWatermarkPng(
    logoSrc,
    effectiveOpacity,
    wm.position === 'diagonal-center',
  );
  if (!rendered) return;

  const sizeScale = Math.max(0.3, Math.min(1.5, wm.sizeScale || 1));
  const availW = (opts.maxW ?? opts.pageW * 0.42) * sizeScale;
  const availH = (opts.maxH ?? opts.pageH * 0.34) * sizeScale;

  let drawW = availW;
  let drawH = drawW / rendered.aspectRatio;
  if (drawH > availH) {
    drawH = availH;
    drawW = drawH * rendered.aspectRatio;
  }

  const x = (opts.pageW - drawW) / 2;
  const baseCenterY = opts.centerY ?? opts.pageH * 0.52;
  let y = baseCenterY - drawH / 2;
  if (wm.position === 'top-center') {
    y = Math.max(14, baseCenterY - drawH * 0.78);
  } else if (wm.position === 'bottom-center') {
    y = Math.min(opts.pageH - drawH - 16, baseCenterY - drawH * 0.22);
  }

  doc.addImage(rendered.pngDataUrl, 'PNG', x, y, drawW, drawH);
}

export interface PrintableIdCardData {
  fullName: string;
  studentIdCode: string;
  courseTitle: string;
  batchCode: string;
  admissionDate: string;
  issueDate: string;
  validUntil?: string;
  qrToken: string;
  photoUrl?: string | null;
  token?: string;
  roleLabel?: string;
  status?: string;
  brandingOverride?: OfficialBrandingConfig;
}

export async function downloadStudentIdCardPdf(card: PrintableIdCardData): Promise<void> {
  await ensureFontsLoaded();
  const { jsPDF } = await import('jspdf');
  const branding = card.brandingOverride || getEffectiveBranding();
  const layout = branding.idCardLayout;
  const ctrl = getDocumentControl(branding, 'idCard');

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [90, 140],
  });

  const websiteUrl = resolveWebsiteUrl(branding);
  const logoPng = layout.showLogo ? await fetchImageAsPngDataUrl(ASSETS.logo) : null;
  const headerAccent = layout.layoutStyle === 'modern-split' ? [2, 132, 199] : [11, 36, 71];

  // ================= PAGE 1: FRONT SIDE =================
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, 90, 140, 'F');
  doc.setDrawColor(11, 36, 71);
  doc.setLineWidth(0.8);
  doc.rect(2.5, 2.5, 85, 135);

  // Header band
  doc.setFillColor(headerAccent[0], headerAccent[1], headerAccent[2]);
  doc.rect(2.5, 2.5, 85, 22, 'F');

  await drawDocumentWatermark(doc, {
    pageW: 90,
    pageH: 140,
    docKey: 'idCard',
    branding,
    centerY: 84,
    maxW: 38,
    maxH: 38,
    opacityMultiplier: 0.78,
  });

  if (logoPng) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(5.2, 5, 13.5, 13.5, 1.5, 1.5, 'F');
    doc.addImage(logoPng, 'PNG', 5.7, 5.5, 12.5, 12.5);
  }

  const headX = logoPng ? 21 : 6;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(branding.institutionNameEn, headX, 9.8);

  const bnHeader = renderBannerTextPng(branding.institutionNameBn, {
    width: 620,
    height: 44,
    fontSize: 25,
    color: '#BAE6FD',
    bg: layout.layoutStyle === 'modern-split' ? '#0284C7' : '#0B2447',
    bold: true,
  });
  if (bnHeader) {
    doc.addImage(bnHeader, 'PNG', headX - 0.5, 11.4, 62, 4.6);
  }

  doc.setFontSize(6.2);
  doc.setTextColor(224, 242, 254);
  doc.text(card.roleLabel ? `${card.roleLabel.toUpperCase()} IDENTITY CARD` : 'STUDENT IDENTITY CARD', headX, 20.5, {
    maxWidth: 64,
  });

  // Portrait Photo
  const photoPng = layout.showPhoto ? await fetchImageAsPngDataUrl(card.photoUrl, card.token) : null;
  if (layout.showPhoto) {
    doc.setDrawColor(14, 165, 233);
    doc.setLineWidth(0.5);
    doc.rect(32.5, 26.5, 25, 32);
    if (photoPng) {
      doc.addImage(photoPng, 'PNG', 33, 27, 24, 31);
    } else {
      doc.setTextColor(148, 163, 184);
      doc.setFontSize(7);
      doc.text('NO PHOTO', 45, 42.5, { align: 'center' });
    }
  }

  const infoTopY = layout.showPhoto ? 60.5 : 30;
  const nameBanner = renderBannerTextPng(card.fullName, {
    width: 760,
    height: 50,
    fontSize: 32,
    color: '#0B2447',
    align: 'center',
    bold: true,
  });
  if (nameBanner) {
    doc.addImage(nameBanner, 'PNG', 7, infoTopY, 76, 5.4);
  }

  doc.setTextColor(2, 132, 199);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(card.studentIdCode, 45, infoTopY + 8.5, { align: 'center' });

  doc.setFontSize(6.4);
  const isValid = (card.status || 'VALID').toUpperCase() === 'VALID';
  doc.setTextColor(isValid ? 4 : 185, isValid ? 120 : 28, isValid ? 87 : 28);
  doc.text(`STATUS: ${(card.status || 'VALID').toUpperCase()}`, 45, infoTopY + 12.2, { align: 'center' });

  const lineY = infoTopY + 14.5;
  doc.setDrawColor(226, 232, 240);
  doc.line(7, lineY, 83, lineY);

  // Course, Batch, Dates + Verification QR
  const courseBanner = renderBannerTextPng(`Course: ${card.courseTitle}`, {
    width: 740,
    height: 40,
    fontSize: 23,
    color: '#1E293B',
  });
  if (courseBanner) {
    doc.addImage(courseBanner, 'PNG', 6.5, lineY + 1.8, 77, 4.4);
  }

  const metaY = lineY + 9.2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(51, 65, 85);
  const textMaxW = layout.showVerificationQr ? 50 : 76;
  const batchLabel = `Batch: ${card.batchCode || 'Main Batch'}`;
  if (hasBengali(batchLabel)) {
    const batchBanner = renderBannerTextPng(batchLabel, {
      width: 500,
      height: 32,
      fontSize: 20,
      color: '#334155',
    });
    if (batchBanner) doc.addImage(batchBanner, 'PNG', 6.5, metaY - 2.8, textMaxW, 3.8);
  } else {
    doc.text(batchLabel, 7, metaY, { maxWidth: textMaxW });
  }
  doc.text(`Admission: ${card.admissionDate}`, 7, metaY + 4.3, { maxWidth: textMaxW });
  doc.text(`Issued: ${card.issueDate}`, 7, metaY + 8.6, { maxWidth: textMaxW });
  if (card.validUntil) {
    doc.text(`Valid Till: ${card.validUntil}`, 7, metaY + 12.9, { maxWidth: textMaxW });
  }

  if (layout.showVerificationQr) {
    const verifyUrl = `${window.location.origin}/#verify-id/${encodeURIComponent(card.qrToken)}`;
    const qrDataUrl = await generateQrDataUrl(verifyUrl);
    doc.addImage(qrDataUrl, 'PNG', 61, metaY - 1.5, 21.5, 21.5);
    doc.setFontSize(5.2);
    doc.setTextColor(100, 116, 139);
    doc.text('Verify ID QR', 71.7, metaY + 22, { align: 'center' });
  }

  // Front Footer: Institution Mobile + CEO Signature (no overlap!)
  doc.setFillColor(241, 245, 249);
  doc.rect(3, 111, 84, 26, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(11, 36, 71);
  doc.text(`Mobile: ${branding.mobile}`, 6, 118.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.6);
  doc.setTextColor(71, 85, 105);
  doc.text(branding.email, 6, 123);
  doc.text('Bishwanath, Sylhet', 6, 127.5);

  if (branding.ceoSignature.visible && ctrl.signatureEnabled) {
    await drawCeoSignatureGraphic(doc, {
      xCenter: 65,
      baselineY: 127.5,
      lineWidth: 34,
      branding,
      compact: true,
    });
  }

  // ================= PAGE 2: BACK SIDE =================
  doc.addPage([90, 140], 'portrait');
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, 90, 140, 'F');
  doc.setDrawColor(11, 36, 71);
  doc.setLineWidth(0.8);
  doc.rect(2.5, 2.5, 85, 135);

  doc.setFillColor(headerAccent[0], headerAccent[1], headerAccent[2]);
  doc.rect(2.5, 2.5, 85, 14, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(`${branding.institutionNameEn} · BACK CARD`, 45, 8.8, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.8);
  doc.setTextColor(186, 230, 253);
  doc.text('OFFICIAL IDENTITY & VERIFICATION INFORMATION', 45, 13.4, { align: 'center' });

  // Pre-compute back card box Y positions so subtle light fills sit behind the watermark
  const showBackSocialQr = Boolean(
    layout.showSocialQrBack && branding.socialLinks.showSocialQrOnIdBack && ctrl.socialQrEnabled,
  );
  const socialBoxY = 20;
  let backY = showBackSocialQr ? 64 : 20;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  const instLines = doc.splitTextToSize(layout.backInstructions || '', 76);
  const addrBoxY = backY + 5.5 + Math.min(instLines.length, 7) * 3.1 + 3;

  if (showBackSocialQr) {
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(7, socialBoxY, 76, 40, 2, 2, 'F');
  }
  doc.setFillColor(240, 249, 255);
  doc.roundedRect(7, addrBoxY, 76, 30, 1.5, 1.5, 'F');

  await drawDocumentWatermark(doc, {
    pageW: 90,
    pageH: 140,
    docKey: 'idCard',
    branding,
    centerY: 78,
    maxW: 36,
    maxH: 36,
    opacityMultiplier: 0.75,
  });

  // Social Links Hub QR Code
  if (showBackSocialQr) {
    const socialHubUrl = resolveCombinedSocialLandingUrl(branding);
    const socialQrPng = await generateHighResQrPng(socialHubUrl, 400);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(7, socialBoxY, 76, 40, 2, 2, 'D');

    doc.addImage(socialQrPng, 'PNG', 10, socialBoxY + 3.5, 32, 32);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(11, 36, 71);
    doc.text('OFFICIAL SOCIAL & WEB QR', 45, socialBoxY + 8.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(51, 65, 85);
    doc.text('Scan to access:', 45, socialBoxY + 13.5);
    doc.text('• WhatsApp Helpline', 45, socialBoxY + 18);
    doc.text('• Official Facebook Page', 45, socialBoxY + 22);
    doc.text('• TikTok (@onnorokomit)', 45, socialBoxY + 26);
    doc.text('• Official Website', 45, socialBoxY + 30);
    doc.setFontSize(5.2);
    doc.setTextColor(2, 132, 199);
    doc.text(websiteUrl ? websiteUrl.slice(0, 34) : 'Verified Campus Portal', 45, socialBoxY + 35.5);
  }

  // Student Instructions
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(11, 36, 71);
  doc.text('STUDENT INSTRUCTIONS', 7, backY);
  doc.setDrawColor(2, 132, 199);
  doc.line(7, backY + 1.4, 83, backY + 1.4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(51, 65, 85);
  doc.text(instLines.slice(0, 7), 7, backY + 5.5);

  // Address, Website & Emergency Box
  doc.setDrawColor(186, 230, 253);
  doc.roundedRect(7, addrBoxY, 76, 30, 1.5, 1.5, 'D');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(11, 36, 71);
  doc.text('CAMPUS ADDRESS & EMERGENCY', 10, addrBoxY + 4.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.8);
  doc.setTextColor(30, 41, 59);
  const addrLines = doc.splitTextToSize(branding.address, 70);
  doc.text(addrLines.slice(0, 2), 10, addrBoxY + 9);
  doc.text(`Mobile: ${branding.mobile}  |  ${branding.email}`, 10, addrBoxY + 16.5, { maxWidth: 70 });
  if (websiteUrl) {
    doc.setTextColor(2, 132, 199);
    doc.text(`Web: ${websiteUrl}`, 10, addrBoxY + 21, { maxWidth: 70 });
  }
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(180, 83, 9);
  const emLines = doc.splitTextToSize(layout.emergencyNote || `Emergency: ${branding.mobile}`, 70);
  doc.text(emLines.slice(0, 2), 10, addrBoxY + 25.2);

  if (branding.ceoSignature.showSeal && ctrl.sealEnabled) {
    await drawOfficialSealGraphic(doc, 73, 126, 8.5, branding);
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`ID: ${card.studentIdCode}`, 7, 131.5);
  doc.text(branding.footerNote.slice(0, 52), 7, 135);

  doc.save(`ONNOROKOM-ID-${card.studentIdCode}.pdf`);
}

export interface PrintableCertificateData {
  serial: string;
  qrToken?: string;
  studentName: string;
  studentId: string;
  courseTitle: string;
  duration: string;
  completionDate?: string;
  issueDate: string;
  grade: string;
  photoUrl?: string | null;
  token?: string;
  ceoLine?: string;
  sealText?: string;
  brandingOverride?: OfficialBrandingConfig;
}

export async function downloadCertificatePdf(cert: PrintableCertificateData): Promise<void> {
  await ensureFontsLoaded();
  const { jsPDF } = await import('jspdf');
  const branding = cert.brandingOverride || getEffectiveBranding();
  const ctrl = getDocumentControl(branding, 'certificate');
  const websiteUrl = resolveWebsiteUrl(branding);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  // Borders + subtle metadata box tint BEFORE watermark so watermark renders over tint & behind text
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, 297, 210, 'F');
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(32, 124, 233, 18, 2, 2, 'F');
  doc.setDrawColor(11, 36, 71);
  doc.setLineWidth(2.4);
  doc.rect(9, 9, 279, 192);
  doc.setDrawColor(2, 132, 199);
  doc.setLineWidth(0.7);
  doc.rect(13, 13, 271, 184);

  await drawDocumentWatermark(doc, {
    pageW: 297,
    pageH: 210,
    docKey: 'certificate',
    branding,
    centerY: 112,
    maxW: 94,
    maxH: 76,
    opacityMultiplier: 1.05,
  });

  // Header Logo & Institution Info
  const logoPng = await fetchImageAsPngDataUrl(ASSETS.logo);
  if (logoPng) {
    doc.addImage(logoPng, 'PNG', 22, 19, 23, 23);
  }

  doc.setTextColor(11, 36, 71);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(21);
  doc.text(branding.institutionNameEn, 148.5, 27, { align: 'center' });

  const bnTitlePng = renderBannerTextPng(branding.institutionNameBn, {
    width: 1100,
    height: 58,
    fontSize: 33,
    color: '#0284C7',
    align: 'center',
    bold: true,
  });
  if (bnTitlePng) {
    doc.addImage(bnTitlePng, 'PNG', 68, 30.2, 161, 8.2);
  }

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${branding.address}  |  Mobile: ${branding.mobile}${websiteUrl ? `  |  ${websiteUrl}` : ''}`,
    148.5,
    42.2,
    { align: 'center', maxWidth: 185 },
  );

  // Portrait on top-right
  const photoPng = await fetchImageAsPngDataUrl(cert.photoUrl, cert.token);
  doc.setDrawColor(11, 36, 71);
  doc.setLineWidth(0.6);
  doc.rect(243, 19, 32, 41);
  if (photoPng) {
    doc.addImage(photoPng, 'PNG', 243.5, 19.5, 31, 40);
  } else {
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text('PHOTO', 259, 40, { align: 'center' });
  }

  // Heading Banner
  doc.setFillColor(11, 36, 71);
  doc.roundedRect(88, 49.5, 121, 11.5, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text('CERTIFICATE OF COMPLETION', 148.5, 57, { align: 'center' });

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text('THIS IS TO PROUDLY CERTIFY THAT', 148.5, 70, { align: 'center' });

  // Student Name
  const namePng = renderBannerTextPng(cert.studentName, {
    width: 1200,
    height: 82,
    fontSize: 50,
    color: '#0B2447',
    align: 'center',
    bold: true,
  });
  if (namePng) {
    doc.addImage(namePng, 'PNG', 48.5, 73.5, 200, 13.5);
  }
  doc.setDrawColor(2, 132, 199);
  doc.line(78, 89, 219, 89);

  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(`Student ID: ${cert.studentId}`, 148.5, 95.5, { align: 'center' });

  doc.setFontSize(10.5);
  doc.text(
    'has successfully completed all practical lab sessions, assignments, and final evaluations for',
    148.5,
    104,
    { align: 'center' },
  );

  // Course Title
  const coursePng = renderBannerTextPng(cert.courseTitle, {
    width: 1200,
    height: 66,
    fontSize: 38,
    color: '#0284C7',
    align: 'center',
    bold: true,
  });
  if (coursePng) {
    doc.addImage(coursePng, 'PNG', 48.5, 107.5, 200, 11);
  }

  // Metadata Box border + text over watermark
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(32, 124, 233, 18, 2, 2, 'D');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(11, 36, 71);
  doc.text(`Serial: ${cert.serial}`, 40, 131.8, { maxWidth: 70 });
  doc.text(`Duration: ${cert.duration}`, 115, 131.8, { maxWidth: 65 });
  doc.text(`Grade: ${cert.grade}`, 185, 131.8, { maxWidth: 36 });
  doc.text(`Issue Date: ${cert.issueDate}`, 225, 131.8, { maxWidth: 38 });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Completion Date: ${cert.completionDate || cert.issueDate}  ·  Mobile: ${branding.mobile}  ·  ${branding.email}`,
    40,
    138.2,
    { maxWidth: 218 },
  );

  // Bottom Row: Verify QR (+ Optional Social QR) + Official Seal + CEO Signature
  const verifyToken = cert.qrToken || cert.serial;
  const verifyUrl = `${window.location.origin}/#verify-cert/${encodeURIComponent(verifyToken)}`;
  const qrDataUrl = await generateQrDataUrl(verifyUrl);
  doc.addImage(qrDataUrl, 'PNG', 24, 154, 26, 26);
  doc.setFontSize(6.8);
  doc.setTextColor(71, 85, 105);
  doc.text('Verify Certificate', 37, 183.5, { align: 'center' });

  if (branding.socialLinks.showSocialQrOnDocuments && ctrl.socialQrEnabled) {
    const socialQr = await generateQrDataUrl(resolveCombinedSocialLandingUrl(branding));
    doc.addImage(socialQr, 'PNG', 56, 157, 20, 20);
    doc.setFontSize(6);
    doc.setTextColor(2, 132, 199);
    doc.text('Official Channels', 66, 181, { align: 'center' });
  }

  if (branding.ceoSignature.showSeal && ctrl.sealEnabled) {
    await drawOfficialSealGraphic(doc, 148.5, 170, 14, branding, cert.sealText);
  }

  if (branding.ceoSignature.visible && ctrl.signatureEnabled) {
    await drawCeoSignatureGraphic(doc, {
      xCenter: 242,
      baselineY: 175,
      lineWidth: 62,
      branding,
      ceoLineOverride: cert.ceoLine,
    });
  }

  doc.save(`ONNOROKOM-CERT-${cert.serial}.pdf`);
}

export interface PrintableAdmissionFormData {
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
  submittedAt: string;
  photoUrl?: string | null;
  photoDataUrl?: string | null;
  token?: string;
  agreementCode?: string;
  rulesVersion?: string;
  rulesAcceptedAt?: string;
  digitalSignature?: string;
  brandingOverride?: OfficialBrandingConfig;
}

export async function downloadAdmissionFormPdf(data: PrintableAdmissionFormData): Promise<void> {
  await ensureFontsLoaded();
  const { jsPDF } = await import('jspdf');
  const branding = data.brandingOverride || getEffectiveBranding();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, 210, 297, 'F');
  doc.setDrawColor(11, 36, 71);
  doc.setLineWidth(0.9);
  doc.rect(8, 8, 194, 281);

  await drawStandardOfficialHeader(doc, {
    pageW: 210,
    margin: 8,
    headerH: 33,
    branding,
  });

  // Title ribbon
  doc.setFillColor(2, 132, 199);
  doc.rect(14, 46, 138, 10, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.2);
  doc.text('ONLINE ADMISSION APPLICATION FORM', 83, 52.6, { align: 'center' });

  const rows: { label: string; value: string }[] = [
    { label: 'Student Full Name', value: data.studentName || '-' },
    { label: 'Father / Guardian Name', value: data.guardianName || '-' },
    { label: 'Mobile Number', value: data.phone || '-' },
    { label: 'WhatsApp Number', value: data.whatsapp || '-' },
    { label: 'Date of Birth', value: data.dob || '-' },
    { label: 'Education', value: data.education || '-' },
    { label: 'Emergency Contact', value: data.emergencyContact || '-' },
    { label: 'Current Address', value: data.address || '-' },
  ];

  // Pre-render wrapped value banners transparently and lay down subtle light background fills BEFORE watermark
  const renderedRows = rows.map((row) => {
    const wrappedVal = renderWrappedBannerTextPng(row.value, {
      width: 920,
      fontSize: 24,
      lineHeight: 34,
      maxLines: 2,
      color: '#0F172A',
      bold: false,
    });
    const rowH = wrappedVal.lineCount > 1 ? 15 : 11.8;
    return { row, wrappedVal, rowH };
  });

  // Subtle fills BEFORE watermark
  doc.setFillColor(248, 250, 252);
  doc.rect(14, 60, 138, 34, 'F');
  let preY = 110.5;
  for (const item of renderedRows) {
    doc.setFillColor(248, 250, 252);
    doc.rect(14, preY, 182, item.rowH, 'F');
    preY += item.rowH + 1.6;
  }

  // Watermark sits behind all text, borders, photo, seal & signature
  await drawDocumentWatermark(doc, {
    pageW: 210,
    pageH: 297,
    docKey: 'admissionForm',
    branding,
    centerY: 168,
    maxW: 80,
    maxH: 80,
  });

  // Student Portrait 3:4
  const photoPng = data.photoDataUrl
    ? data.photoDataUrl
    : await fetchImageAsPngDataUrl(data.photoUrl, data.token);
  doc.setDrawColor(11, 36, 71);
  doc.setLineWidth(0.6);
  doc.rect(160, 46, 36, 48);
  if (photoPng) {
    doc.addImage(photoPng, 'PNG', 160.6, 46.6, 34.8, 46.8);
  } else {
    doc.setTextColor(148, 163, 184);
    doc.setFontSize(8);
    doc.text('STUDENT PHOTO', 178, 70, { align: 'center' });
  }

  // Summary Block border & text
  doc.setDrawColor(203, 213, 225);
  doc.rect(14, 60, 138, 34, 'D');
  doc.setTextColor(11, 36, 71);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`Application ID: ${data.applicationId}`, 18, 67);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(51, 65, 85);
  doc.text(`Admission Status: ${data.status}`, 18, 73.5);
  doc.text(`Submitted At: ${data.submittedAt}`, 18, 79.5);
  doc.text('Preferred Batch:', 18, 85.5);
  const batchText = data.preferredBatch || 'Next Available Batch';
  if (hasBengali(batchText)) {
    const batchPng = renderBannerTextPng(batchText, {
      width: 720,
      height: 36,
      fontSize: 21,
      color: '#334155',
    });
    if (batchPng) doc.addImage(batchPng, 'PNG', 43, 81.6, 104, 4.8);
  } else {
    doc.text(batchText, 44, 85.5);
  }
  doc.text('Course:', 18, 91.2);
  const coursePng = renderBannerTextPng(data.courseTitle || '-', {
    width: 820,
    height: 40,
    fontSize: 23,
    color: '#0284C7',
    bold: true,
  });
  if (coursePng) {
    doc.addImage(coursePng, 'PNG', 32, 87.2, 116, 5.2);
  }

  let y = 104;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(11, 36, 71);
  doc.text('APPLICANT PARTICULARS', 14, y);
  doc.setDrawColor(2, 132, 199);
  doc.line(14, y + 2, 196, y + 2);
  y += 6.5;

  for (const { row, wrappedVal, rowH } of renderedRows) {
    doc.setDrawColor(226, 232, 240);
    doc.rect(14, y, 182, rowH, 'D');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(row.label, 18, y + 7.2);

    if (wrappedVal.dataUrl) {
      const imgH = wrappedVal.lineCount > 1 ? 11 : 6.2;
      doc.addImage(wrappedVal.dataUrl, 'PNG', 74, y + (rowH - imgH) / 2, 118, imgH);
    }
    y += rowH + 1.6;
  }

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  const declText = data.agreementCode
    ? `Declaration: I affirm that the details & portrait submitted are accurate. Accepted Admission Rules ${data.rulesVersion || 'v1.0'} (Agreement: ${data.agreementCode} · Date: ${data.rulesAcceptedAt || data.submittedAt} · Signed: ${data.digitalSignature || data.studentName}).`
    : 'Declaration: I affirm that the information and photograph submitted above are accurate and abide by ONNOROKOM IT rules.';
  const declLines = doc.splitTextToSize(declText, 182);
  doc.text(declLines, 14, Math.max(y + 4, 232));

  await drawStandardDocumentFooter(doc, {
    pageW: 210,
    margin: 10,
    baselineY: 268,
    docKey: 'admissionForm',
    branding,
    includeApplicantSig: true,
    leftLabel: 'Applicant Signature',
  });

  const safeId = data.applicationId.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`ONNOROKOM-ADMISSION-${safeId}.pdf`);
}

export interface PrintableExamResultData {
  examId: string | number;
  examTitle: string;
  examType?: string;
  courseTitle?: string;
  batchCode?: string;
  studentName: string;
  marksObtained: number;
  totalMarks: number;
  passMarks?: number;
  grade: string;
  passed: boolean;
  approvedByAdmin: boolean;
  submittedAt: string;
  breakdownSummary?: {
    correctCount: number;
    incorrectCount: number;
    unansweredCount: number;
    teacherFeedback?: string;
  };
  brandingOverride?: OfficialBrandingConfig;
}

export async function downloadExamResultPdf(data: PrintableExamResultData): Promise<void> {
  await ensureFontsLoaded();
  const { jsPDF } = await import('jspdf');
  const branding = data.brandingOverride || getEffectiveBranding();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, 210, 297, 'F');
  doc.setDrawColor(11, 36, 71);
  doc.setLineWidth(1);
  doc.rect(10, 10, 190, 277);

  await drawStandardOfficialHeader(doc, {
    pageW: 210,
    margin: 10,
    headerH: 34,
    branding,
  });

  doc.setFillColor(2, 132, 199);
  doc.roundedRect(45, 52, 120, 11, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('ACADEMIC EXAM RESULT / MARKSHEET', 105, 59.3, { align: 'center' });

  // Subtle panel tints BEFORE watermark
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(18, 72, 174, 52, 2, 2, 'F');
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(18, 170, 174, 22, 2, 2, 'F');
  if (data.breakdownSummary) {
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(18, 197, 174, data.breakdownSummary.teacherFeedback ? 25 : 14, 2, 2, 'F');
  }

  await drawDocumentWatermark(doc, {
    pageW: 210,
    pageH: 297,
    docKey: 'examResult',
    branding,
    centerY: 162,
    maxW: 88,
    maxH: 88,
    opacityMultiplier: 1.05,
  });

  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(18, 72, 174, 52, 2, 2, 'D');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Student Name:', 24, 82);
  doc.text('Examination:', 24, 93);
  doc.text('Exam Type:', 24, 104);
  doc.text('Course / Batch:', 24, 115);

  const studentPng = renderBannerTextPng(data.studentName, {
    width: 820,
    height: 44,
    fontSize: 26,
    color: '#0B2447',
    bold: true,
  });
  if (studentPng) doc.addImage(studentPng, 'PNG', 60, 76.5, 124, 6.5);

  const examPng = renderBannerTextPng(data.examTitle, {
    width: 820,
    height: 44,
    fontSize: 24,
    color: '#0F172A',
    bold: true,
  });
  if (examPng) doc.addImage(examPng, 'PNG', 60, 87.5, 124, 6.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(data.examType || 'Assessment', 60, 104);

  const courseBatchPng = renderBannerTextPng(
    `${data.courseTitle || 'IT Training'} · Batch ${data.batchCode || 'Main'}`,
    { width: 820, height: 42, fontSize: 23, color: '#0284C7', bold: true },
  );
  if (courseBatchPng) doc.addImage(courseBatchPng, 'PNG', 60, 109.5, 124, 6.2);

  // Marks Table
  doc.setFillColor(11, 36, 71);
  doc.rect(18, 134, 174, 10, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Total Marks', 38, 140.5, { align: 'center' });
  doc.text('Pass Marks', 72, 140.5, { align: 'center' });
  doc.text('Obtained', 106, 140.5, { align: 'center' });
  doc.text('Grade', 140, 140.5, { align: 'center' });
  doc.text('Verdict', 174, 140.5, { align: 'center' });

  doc.setDrawColor(203, 213, 225);
  doc.rect(18, 144, 174, 16, 'D');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.text(String(data.totalMarks), 38, 154, { align: 'center' });
  doc.text(data.passMarks !== undefined ? String(data.passMarks) : '-', 72, 154, { align: 'center' });
  doc.text(String(data.marksObtained), 106, 154, { align: 'center' });
  doc.setTextColor(2, 132, 199);
  doc.text(data.grade, 140, 154, { align: 'center' });
  if (data.passed) {
    doc.setTextColor(5, 150, 105);
  } else {
    doc.setTextColor(220, 38, 38);
  }
  doc.text(data.passed ? 'PASSED' : 'FAILED', 174, 154, { align: 'center' });

  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    `Result Status: ${data.approvedByAdmin ? 'Approved & Officially Published' : 'Pending Admin Approval'}`,
    24,
    179,
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text(`Evaluation Date: ${data.submittedAt}  |  Mobile: ${branding.mobile}`, 24, 186.5);

  if (data.breakdownSummary) {
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(18, 197, 174, data.breakdownSummary.teacherFeedback ? 25 : 14, 2, 2, 'D');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(11, 36, 71);
    doc.text(
      `Answer Summary — Correct: ${data.breakdownSummary.correctCount}   |   Incorrect: ${data.breakdownSummary.incorrectCount}   |   Unanswered: ${data.breakdownSummary.unansweredCount}`,
      24,
      205.5,
    );
    if (data.breakdownSummary.teacherFeedback) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(51, 65, 85);
      const fbLines = doc.splitTextToSize(`Examiner Feedback: ${data.breakdownSummary.teacherFeedback}`, 162);
      doc.text(fbLines.slice(0, 2), 24, 213);
    }
  }

  await drawStandardDocumentFooter(doc, {
    pageW: 210,
    margin: 12,
    baselineY: 256,
    docKey: 'examResult',
    branding,
  });

  const safeStu = data.studentName.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`ONNOROKOM-RESULT-${data.examId}-${safeStu}.pdf`);
}

export interface PrintablePaymentReceiptData {
  receiptNo: string;
  studentName: string;
  studentIdCode?: string;
  courseTitle?: string;
  batchCode?: string;
  amount: number;
  method: string;
  txRef?: string;
  status: string;
  paidAt: string;
  totalFee?: number;
  discountAmount?: number;
  totalPaid?: number;
  remainingDue?: number;
  note?: string;
  brandingOverride?: OfficialBrandingConfig;
}

export async function downloadPaymentReceiptPdf(data: PrintablePaymentReceiptData): Promise<void> {
  await ensureFontsLoaded();
  const { jsPDF } = await import('jspdf');
  const branding = data.brandingOverride || getEffectiveBranding();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, 210, 297, 'F');
  doc.setDrawColor(11, 36, 71);
  doc.setLineWidth(0.9);
  doc.rect(10, 10, 190, 224);

  await drawStandardOfficialHeader(doc, {
    pageW: 210,
    margin: 10,
    headerH: 32,
    branding,
  });

  doc.setFillColor(2, 132, 199);
  doc.roundedRect(55, 48, 100, 10, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('OFFICIAL MONEY RECEIPT', 105, 54.6, { align: 'center' });

  // Subtle background fills BEFORE watermark
  doc.setFillColor(248, 250, 252);
  doc.rect(18, 77, 174, 56, 'F');
  if (data.totalFee !== undefined) {
    doc.setFillColor(241, 245, 249);
    doc.rect(18, 160, 174, 14, 'F');
  }

  await drawDocumentWatermark(doc, {
    pageW: 210,
    pageH: 234,
    docKey: 'paymentReceipt',
    branding,
    centerY: 132,
    maxW: 62,
    maxH: 62,
    opacityMultiplier: 0.85,
  });

  doc.setTextColor(11, 36, 71);
  doc.setFontSize(10);
  doc.text(`Receipt No: ${data.receiptNo}`, 18, 69);
  doc.text(`Date: ${data.paidAt}`, 192, 69, { align: 'right' });

  doc.setDrawColor(203, 213, 225);
  doc.line(18, 72, 192, 72);
  doc.rect(18, 77, 174, 56, 'D');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('Received From:', 24, 86);
  doc.text('Student ID:', 24, 95);
  doc.text('Course & Batch:', 24, 104);
  doc.text('Payment Method:', 24, 113);
  doc.text('TrxID / Reference:', 24, 122);

  const stuPng = renderBannerTextPng(data.studentName, {
    width: 820,
    height: 42,
    fontSize: 25,
    color: '#0B2447',
    bold: true,
  });
  if (stuPng) doc.addImage(stuPng, 'PNG', 62, 81, 122, 6.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(data.studentIdCode || 'Registered Trainee', 62, 95);

  const coursePng = renderBannerTextPng(
    `${data.courseTitle || 'Course Fee'}${data.batchCode ? ` (Batch ${data.batchCode})` : ''}`,
    { width: 820, height: 42, fontSize: 23, color: '#0284C7', bold: true },
  );
  if (coursePng) doc.addImage(coursePng, 'PNG', 62, 99, 122, 6);

  doc.text(`${data.method}  (${data.status.toUpperCase()})`, 62, 113);
  doc.text(data.txRef || 'N/A', 62, 122);

  doc.setFillColor(11, 36, 71);
  doc.roundedRect(18, 139, 174, 16, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`AMOUNT PAID: BDT ${data.amount.toLocaleString()}`, 24, 149);
  doc.setFontSize(9.5);
  doc.text(`Status: ${data.status.toUpperCase()}`, 186, 149, { align: 'right' });

  if (data.totalFee !== undefined) {
    doc.setTextColor(51, 65, 85);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.text(
      `Course Fee: BDT ${data.totalFee}  |  Discount: BDT ${data.discountAmount ?? 0}  |  Total Paid: BDT ${data.totalPaid ?? data.amount}  |  Remaining Due: BDT ${data.remainingDue ?? 0}`,
      105,
      168.5,
      { align: 'center' },
    );
  }

  if (data.note) {
    if (hasBengali(data.note)) {
      const noteWrapped = renderWrappedBannerTextPng(`Note: ${data.note}`, {
        width: 1120,
        fontSize: 22,
        lineHeight: 30,
        maxLines: 2,
        color: '#475569',
      });
      if (noteWrapped.dataUrl) {
        doc.addImage(noteWrapped.dataUrl, 'PNG', 18, 176.5, 174, noteWrapped.lineCount > 1 ? 9.5 : 5.2);
      }
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(100, 116, 139);
      const noteLines = doc.splitTextToSize(`Note: ${data.note}`, 174);
      doc.text(noteLines.slice(0, 2), 18, 180.5);
    }
  }

  await drawStandardDocumentFooter(doc, {
    pageW: 210,
    margin: 12,
    baselineY: 214,
    docKey: 'paymentReceipt',
    branding,
  });

  const safeReceipt = data.receiptNo.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`ONNOROKOM-RECEIPT-${safeReceipt}.pdf`);
}

export interface RoutinePdfRow {
  dayOfWeek: string;
  scheduleDate?: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  courseTitle: string;
  batchCode: string;
  teacherName: string;
  classroom: string;
  classType: string;
  status: string;
  note?: string;
}

export interface RoutinePdfHolidayRow {
  holidayDate: string;
  title: string;
  kind: string;
}

export interface PrintableRoutineData {
  mode: 'weekly' | 'batch' | 'teacher' | 'student';
  scopeLabel: string;
  rows: RoutinePdfRow[];
  holidays?: RoutinePdfHolidayRow[];
  operatingHoursLabel?: string;
  generatedBy?: string;
  brandingOverride?: OfficialBrandingConfig;
}

export async function downloadClassRoutinePdf(data: PrintableRoutineData): Promise<void> {
  await ensureFontsLoaded();
  const { jsPDF } = await import('jspdf');
  const branding = data.brandingOverride || getEffectiveBranding();
  const ctrl = getDocumentControl(branding, 'classRoutine');
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 297;
  const pageH = 210;

  const modeHeading =
    data.mode === 'batch'
      ? 'BATCH CLASS ROUTINE'
      : data.mode === 'teacher'
        ? 'TEACHER CLASS SCHEDULE'
        : data.mode === 'student'
          ? 'STUDENT CLASS ROUTINE'
          : 'OFFICIAL WEEKLY CLASS ROUTINE';

  const drawHeader = async (pageNo: number) => {
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageW, pageH, 'F');
    doc.setDrawColor(11, 36, 71);
    doc.setLineWidth(0.7);
    doc.rect(8, 8, pageW - 16, pageH - 16);

    await drawStandardOfficialHeader(doc, {
      pageW,
      margin: 8,
      headerH: 29,
      branding,
      rightBadgeTitle: modeHeading,
      rightBadgeSub: `Generated: ${new Date().toISOString().slice(0, 10)} · Page ${pageNo}`,
    });

    doc.setFillColor(241, 245, 249);
    doc.rect(12, 39.5, pageW - 24, 8.5, 'F');
    const scopePng = renderBannerTextPng(
      `Scope: ${data.scopeLabel}${data.operatingHoursLabel ? `   |   Hours: ${data.operatingHoursLabel}` : ''}`,
      { width: 1300, height: 36, fontSize: 20, color: '#0B2447', bold: true },
    );
    if (scopePng) {
      doc.addImage(scopePng, 'PNG', 14, 41, 220, 5.2);
    }

    const cols = [
      { label: 'Day / Date', x: 12, w: 34 },
      { label: 'Time & Duration', x: 46, w: 38 },
      { label: 'Course Name', x: 84, w: 58 },
      { label: 'Batch', x: 142, w: 26 },
      { label: 'Teacher / Instructor', x: 168, w: 46 },
      { label: 'Room', x: 214, w: 22 },
      { label: 'Type', x: 236, w: 22 },
      { label: 'Status', x: 258, w: 27 },
    ];
    doc.setFillColor(11, 36, 71);
    doc.rect(12, 50, pageW - 24, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    for (const c of cols) {
      doc.text(c.label, c.x + 2, 55.2);
    }

    // Draw watermark on every page BEFORE table rows so text always sits cleanly on top
    await drawDocumentWatermark(doc, {
      pageW,
      pageH,
      docKey: 'classRoutine',
      branding,
      centerY: 118,
      maxW: 82,
      maxH: 72,
      opacityMultiplier: 0.9,
    });
    return cols;
  };

  const drawFooter = async () => {
    doc.setDrawColor(203, 213, 225);
    doc.line(12, pageH - 25, pageW - 12, pageH - 25);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Official Class Routine · ${branding.institutionNameEn}${data.generatedBy ? ` · Printed by ${data.generatedBy}` : ''}`,
      ctrl.socialQrEnabled && branding.socialLinks.showSocialQrOnDocuments ? 34 : 14,
      pageH - 13,
    );
    if (ctrl.socialQrEnabled && branding.socialLinks.showSocialQrOnDocuments) {
      const qr = await generateQrDataUrl(resolveCombinedSocialLandingUrl(branding));
      doc.addImage(qr, 'PNG', 14, pageH - 23, 14, 14);
    }
    if (branding.ceoSignature.showSeal && ctrl.sealEnabled) {
      await drawOfficialSealGraphic(doc, pageW / 2, pageH - 16, 7.5, branding);
    }
    if (branding.ceoSignature.visible && ctrl.signatureEnabled) {
      await drawCeoSignatureGraphic(doc, {
        xCenter: 256,
        baselineY: pageH - 15.5,
        lineWidth: 46,
        branding,
        compact: true,
      });
    }
  };

  let pageNo = 1;
  const cols = await drawHeader(pageNo);
  let y = 59;
  const rowH = 11.5;

  if (data.rows.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text('No class schedules match the selected filter.', pageW / 2, 85, { align: 'center' });
  } else {
    for (let idx = 0; idx < data.rows.length; idx++) {
      const row = data.rows[idx];
      const hasNote = Boolean(row.note && row.note.trim().length > 0);
      const itemH = hasNote ? rowH + 5 : rowH;
      if (y + itemH > pageH - 28) {
        await drawFooter();
        doc.addPage();
        pageNo += 1;
        await drawHeader(pageNo);
        y = 59;
      }

      doc.setDrawColor(226, 232, 240);
      doc.line(12, y + itemH, pageW - 12, y + itemH);

      if (hasBengali(row.dayOfWeek)) {
        const dayPng = renderBannerTextPng(row.dayOfWeek, {
          width: 240,
          height: 32,
          fontSize: 20,
          color: '#0F172A',
          bold: true,
        });
        if (dayPng) doc.addImage(dayPng, 'PNG', cols[0].x + 1.5, y + 1.4, 30, 4.5);
      } else {
        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text(row.dayOfWeek, cols[0].x + 2, y + 4.8);
      }
      if (row.scheduleDate) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(100, 116, 139);
        doc.text(row.scheduleDate, cols[0].x + 2, y + 9);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(11, 36, 71);
      doc.text(`${row.startTime} - ${row.endTime}`, cols[1].x + 2, y + 4.8);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(`${row.durationMinutes} min`, cols[1].x + 2, y + 9);

      if (hasBengali(row.courseTitle) || row.courseTitle.length > 28) {
        const coursePng = renderBannerTextPng(row.courseTitle, {
          width: 440,
          height: 36,
          fontSize: 20,
          color: '#0F172A',
          bold: true,
        });
        if (coursePng) doc.addImage(coursePng, 'PNG', cols[2].x + 1.5, y + 2, cols[2].w - 3, 4.8);
      } else {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(15, 23, 42);
        doc.text(row.courseTitle, cols[2].x + 2, y + 5.5);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(2, 132, 199);
      doc.text(row.batchCode, cols[3].x + 2, y + 5.5);

      if (hasBengali(row.teacherName) || row.teacherName.length > 22) {
        const teacherPng = renderBannerTextPng(row.teacherName, {
          width: 340,
          height: 34,
          fontSize: 19,
          color: '#0F172A',
        });
        if (teacherPng) doc.addImage(teacherPng, 'PNG', cols[4].x + 1.5, y + 2, cols[4].w - 3, 4.6);
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.8);
        doc.setTextColor(15, 23, 42);
        doc.text(row.teacherName, cols[4].x + 2, y + 5.5);
      }

      if (hasBengali(row.classroom) || row.classroom.length > 13) {
        const roomPng = renderBannerTextPng(row.classroom, {
          width: 190,
          height: 32,
          fontSize: 18,
          color: '#0F172A',
        });
        if (roomPng) doc.addImage(roomPng, 'PNG', cols[5].x + 1.2, y + 2.2, cols[5].w - 2.4, 4.4);
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.8);
        doc.setTextColor(15, 23, 42);
        doc.text(row.classroom, cols[5].x + 2, y + 5.5);
      }
      doc.text(row.classType, cols[6].x + 2, y + 5.5);

      const statusUpper = row.status.toUpperCase();
      if (statusUpper === 'CANCELLED') {
        doc.setTextColor(185, 28, 28);
      } else if (statusUpper === 'RESCHEDULED') {
        doc.setTextColor(180, 83, 9);
      } else if (statusUpper === 'COMPLETED') {
        doc.setTextColor(4, 120, 87);
      } else {
        doc.setTextColor(11, 36, 71);
      }
      doc.setFont('helvetica', 'bold');
      doc.text(row.status, cols[7].x + 2, y + 5.5);

      if (hasNote && row.note) {
        if (hasBengali(row.note)) {
          const notePng = renderBannerTextPng(`Note: ${row.note}`, {
            width: 1400,
            height: 32,
            fontSize: 18,
            color: '#64748B',
          });
          if (notePng) doc.addImage(notePng, 'PNG', cols[0].x + 1.5, y + 10.6, pageW - 28, 4.2);
        } else {
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(6.8);
          doc.setTextColor(100, 116, 139);
          doc.text(`Note: ${row.note.slice(0, 125)}`, cols[0].x + 2, y + 13.5);
        }
      }

      y += itemH;
    }
  }

  if (data.holidays && data.holidays.length > 0 && y + 16 < pageH - 28) {
    y += 5;
    const holidaySummary = `Upcoming Holidays / Special Dates: ${data.holidays
      .slice(0, 4)
      .map((h) => `${h.holidayDate} (${h.title})`)
      .join('  |  ')}`;
    if (hasBengali(holidaySummary)) {
      const holPng = renderBannerTextPng(holidaySummary, {
        width: 1450,
        height: 36,
        fontSize: 20,
        color: '#0B2447',
        bold: true,
      });
      if (holPng) doc.addImage(holPng, 'PNG', 14, y - 3.5, pageW - 28, 5);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(11, 36, 71);
      doc.text(holidaySummary, 14, y);
    }
  }

  await drawFooter();
  const safeScope = data.scopeLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32) || 'weekly';
  doc.save(`ONNOROKOM-ROUTINE-${data.mode.toUpperCase()}-${safeScope}.pdf`);
}

export interface PrintableAdmissionAgreementData {
  agreementCode: string;
  studentName: string;
  applicationId?: string;
  studentIdCode?: string;
  phone?: string;
  courseTitle?: string;
  batchCode?: string;
  rulesVersion: string;
  acceptedAt: string;
  digitalSignature: string;
  recordedBy?: string;
  rules: AdmissionRuleItem[];
  undertakingText: string;
  brandingOverride?: OfficialBrandingConfig;
}

export async function downloadAdmissionAgreementPdf(
  data: PrintableAdmissionAgreementData,
): Promise<void> {
  await ensureFontsLoaded();
  const { jsPDF } = await import('jspdf');
  const branding = data.brandingOverride || getEffectiveBranding();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 210;
  const pageH = 297;

  const drawPageChrome = async (pageNo: number, isFirst: boolean) => {
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageW, pageH, 'F');
    doc.setDrawColor(11, 36, 71);
    doc.setLineWidth(0.8);
    doc.rect(8, 8, pageW - 16, pageH - 16);

    if (isFirst) {
      await drawStandardOfficialHeader(doc, {
        pageW,
        margin: 8,
        headerH: 31,
        branding,
      });

      doc.setFillColor(2, 132, 199);
      doc.rect(14, 42, pageW - 28, 9, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.text('ADMISSION RULES & UNDERTAKING AGREEMENT', pageW / 2, 48, { align: 'center' });
    } else {
      doc.setFillColor(11, 36, 71);
      doc.rect(8, 8, pageW - 16, 13, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(
        `${branding.institutionNameEn} — Admission Agreement (${data.agreementCode}) · Page ${pageNo}`,
        pageW / 2,
        16,
        { align: 'center' },
      );
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Agreement Ref: ${data.agreementCode} · Rules ${data.rulesVersion} · Mobile: ${branding.mobile} · Page ${pageNo}`,
      14,
      pageH - 11,
    );

    await drawDocumentWatermark(doc, {
      pageW,
      pageH,
      docKey: 'admissionAgreement',
      branding,
      centerY: isFirst ? 168 : 150,
      maxW: 78,
      maxH: 78,
    });
  };

  let pageNo = 1;
  await drawPageChrome(pageNo, true);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.rect(14, 54, pageW - 28, 30, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 36, 71);
  doc.text(`Agreement Code: ${data.agreementCode}`, 18, 60.5);
  doc.text(`Rules Version: ${data.rulesVersion}`, 128, 60.5);

  const idDisplay = data.studentIdCode || data.applicationId || 'Enrolled Trainee';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(51, 65, 85);
  doc.text(`Student / Applicant ID: ${idDisplay}`, 18, 66.5);
  doc.text(`Accepted At: ${data.acceptedAt}`, 128, 66.5);
  doc.text(`Phone: ${data.phone || 'N/A'}`, 18, 72.5);
  doc.text(`Recorded By: ${data.recordedBy || 'Applicant'}`, 128, 72.5);

  const studentPng = renderBannerTextPng(`Trainee Name: ${data.studentName}`, {
    width: 680,
    height: 36,
    fontSize: 21,
    color: '#0B2447',
    bold: true,
  });
  if (studentPng) doc.addImage(studentPng, 'PNG', 17.5, 74.8, 92, 4.8);

  const coursePng = renderBannerTextPng(
    `Course: ${data.courseTitle || '-'}${data.batchCode ? ` (${data.batchCode})` : ''}`,
    {
      width: 680,
      height: 36,
      fontSize: 20,
      color: '#0284C7',
      bold: true,
    },
  );
  if (coursePng) doc.addImage(coursePng, 'PNG', 112, 74.8, 80, 4.8);

  let y = 90;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(11, 36, 71);
  doc.text('10 OFFICIAL ADMISSION RULES & REGULATIONS', 14, y);
  doc.setDrawColor(2, 132, 199);
  doc.line(14, y + 1.8, pageW - 14, y + 1.8);
  y += 6;

  for (const rule of data.rules) {
    const lineText = `${rule.ruleNo}. ${rule.titleBn} (${rule.titleEn}): ${rule.textBn}`;
    const wrapped = renderWrappedBannerTextPng(lineText, {
      width: 1180,
      fontSize: 21,
      lineHeight: 28,
      maxLines: 4,
      color: '#1E293B',
      bold: false,
    });
    const boxH = Math.max(9.5, wrapped.lineCount * 4.4 + 3.2);
    if (y + boxH > pageH - 42) {
      doc.addPage();
      pageNo += 1;
      await drawPageChrome(pageNo, false);
      y = 28;
    }

    doc.setDrawColor(226, 232, 240);
    doc.rect(14, y, pageW - 28, boxH);
    if (wrapped.dataUrl) {
      doc.addImage(wrapped.dataUrl, 'PNG', 16, y + 1.4, pageW - 32, boxH - 2.8);
    }
    y += boxH + 1.8;
  }

  if (y + 52 > pageH - 18) {
    doc.addPage();
    pageNo += 1;
    await drawPageChrome(pageNo, false);
    y = 28;
  } else {
    y += 3;
  }

  const undertakingPng = renderWrappedBannerTextPng(
    `অঙ্গীকারনামা (Undertaking): ${data.undertakingText}`,
    {
      width: 1180,
      fontSize: 21,
      lineHeight: 28,
      maxLines: 5,
      color: '#0B2447',
      bold: true,
    },
  );
  const uH = Math.max(14, undertakingPng.lineCount * 4.6 + 4);
  doc.setDrawColor(14, 165, 233);
  doc.rect(14, y, pageW - 28, uH, 'D');
  if (undertakingPng.dataUrl) {
    doc.addImage(undertakingPng.dataUrl, 'PNG', 16, y + 2, pageW - 32, uH - 4);
  }
  y += uH + 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(4, 120, 87);
  doc.text(`STATUS: LEGALLY ACCEPTED & RECORDED (${data.acceptedAt})`, 14, y);
  y += 16;

  const sigPng = renderBannerTextPng(data.digitalSignature || data.studentName, {
    width: 480,
    height: 36,
    fontSize: 22,
    color: '#0B2447',
    align: 'center',
    bold: true,
  });
  if (sigPng) doc.addImage(sigPng, 'PNG', 18, y - 6.5, 56, 5);

  await drawStandardDocumentFooter(doc, {
    pageW,
    margin: 12,
    baselineY: y,
    docKey: 'admissionAgreement',
    branding,
    includeApplicantSig: true,
    leftLabel: 'Trainee Digital Signature',
  });

  const safeAgr = data.agreementCode.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`ONNOROKOM-AGREEMENT-${safeAgr}.pdf`);
}

export interface PrintableAttendanceRow {
  studentName: string;
  batchCode: string;
  attDate: string;
  status: string;
  markedBy?: string;
}

export interface PrintableAttendanceReportData {
  scopeLabel: string;
  rows: PrintableAttendanceRow[];
  generatedBy?: string;
  brandingOverride?: OfficialBrandingConfig;
}

export async function downloadAttendanceReportPdf(data: PrintableAttendanceReportData): Promise<void> {
  await ensureFontsLoaded();
  const { jsPDF } = await import('jspdf');
  const branding = data.brandingOverride || getEffectiveBranding();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 210;
  const pageH = 297;

  const drawFrame = async (pageNo: number, isFirst: boolean) => {
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageW, pageH, 'F');
    doc.setDrawColor(11, 36, 71);
    doc.setLineWidth(0.8);
    doc.rect(8, 8, pageW - 16, pageH - 16);

    if (isFirst) {
      await drawStandardOfficialHeader(doc, {
        pageW,
        margin: 8,
        headerH: 32,
        branding,
      });

      doc.setFillColor(2, 132, 199);
      doc.rect(14, 43, pageW - 28, 9, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('OFFICIAL ATTENDANCE REPORT', pageW / 2, 49, { align: 'center' });

      doc.setFillColor(248, 250, 252);
      doc.rect(14, 55, pageW - 28, 16, 'F');
    } else {
      doc.setFillColor(11, 36, 71);
      doc.rect(8, 8, pageW - 16, 12, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(`${branding.institutionNameEn} — Attendance Report · Page ${pageNo}`, pageW / 2, 15.5, {
        align: 'center',
      });
    }

    await drawDocumentWatermark(doc, {
      pageW,
      pageH,
      docKey: 'attendanceReport',
      branding,
      centerY: 158,
      maxW: 78,
      maxH: 78,
    });
  };

  let pageNo = 1;
  await drawFrame(pageNo, true);

  const present = data.rows.filter((r) => r.status === 'Present').length;
  const late = data.rows.filter((r) => r.status === 'Late').length;
  const absent = data.rows.filter((r) => r.status === 'Absent').length;
  const total = data.rows.length;
  const pct = total > 0 ? Math.round(((present + late) / total) * 100) : 0;

  doc.setDrawColor(203, 213, 225);
  doc.rect(14, 55, pageW - 28, 16, 'D');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 36, 71);
  doc.text(`Scope: ${data.scopeLabel}`, 18, 61.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Records: ${total}  |  Present: ${present}  |  Late: ${late}  |  Absent: ${absent}  |  Attendance Rate: ${pct}%`,
    18,
    67.5,
  );

  const drawTableHead = (topY: number) => {
    doc.setFillColor(11, 36, 71);
    doc.rect(14, topY, pageW - 28, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('Student Name', 17, topY + 5.3);
    doc.text('Batch', 88, topY + 5.3);
    doc.text('Date', 120, topY + 5.3);
    doc.text('Status', 148, topY + 5.3);
    doc.text('Marked By', 170, topY + 5.3);
    return topY + 8;
  };

  let y = drawTableHead(75);
  for (let i = 0; i < data.rows.length; i++) {
    const r = data.rows[i];
    if (y + 9 > pageH - 42) {
      doc.addPage();
      pageNo += 1;
      await drawFrame(pageNo, false);
      y = drawTableHead(24);
    }

    doc.setDrawColor(226, 232, 240);
    doc.line(14, y + 8.5, pageW - 14, y + 8.5);

    if (hasBengali(r.studentName)) {
      const nPng = renderBannerTextPng(r.studentName, {
        width: 460,
        height: 30,
        fontSize: 18,
        color: '#0F172A',
        bold: true,
      });
      if (nPng) doc.addImage(nPng, 'PNG', 16, y + 1.8, 68, 4.5);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(15, 23, 42);
      doc.text(r.studentName.slice(0, 32), 17, y + 5.5);
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(51, 65, 85);
    doc.text(r.batchCode || '-', 88, y + 5.5);
    doc.text(r.attDate || '-', 120, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(
      r.status === 'Absent' ? 185 : r.status === 'Present' ? 4 : 180,
      r.status === 'Absent' ? 28 : r.status === 'Present' ? 120 : 83,
      r.status === 'Absent' ? 28 : r.status === 'Present' ? 87 : 9,
    );
    doc.text(r.status, 148, y + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text((r.markedBy || 'Faculty').slice(0, 18), 170, y + 5.5);

    y += 8.5;
  }

  await drawStandardDocumentFooter(doc, {
    pageW,
    margin: 12,
    baselineY: pageH - 25,
    docKey: 'attendanceReport',
    branding,
  });

  const safeScope = data.scopeLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 28) || 'report';
  doc.save(`ONNOROKOM-ATTENDANCE-${safeScope}.pdf`);
}

export interface PrintableStudentDocumentData {
  studentName: string;
  studentIdCode: string;
  mobile: string;
  courseTitle: string;
  batchCode: string;
  enrollmentStatus: string;
  admissionDate?: string;
  attendancePct?: number;
  totalFee?: number;
  discountAmount?: number;
  paidAmount?: number;
  dueAmount?: number;
  agreementCode?: string;
  photoUrl?: string | null;
  token?: string;
  brandingOverride?: OfficialBrandingConfig;
}

export async function downloadStudentDocumentPdf(data: PrintableStudentDocumentData): Promise<void> {
  await ensureFontsLoaded();
  const { jsPDF } = await import('jspdf');
  const branding = data.brandingOverride || getEffectiveBranding();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, 210, 297, 'F');
  doc.setDrawColor(11, 36, 71);
  doc.setLineWidth(0.9);
  doc.rect(8, 8, 194, 281);

  await drawStandardOfficialHeader(doc, {
    pageW: 210,
    margin: 8,
    headerH: 33,
    branding,
  });

  doc.setFillColor(2, 132, 199);
  doc.rect(14, 46, 138, 10, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('OFFICIAL TRAINEE ACADEMIC & RECORD DOSSIER', 83, 52.6, { align: 'center' });

  const infoRows = [
    { label: 'Full Name', value: data.studentName },
    { label: 'Enrolled Course', value: data.courseTitle },
    { label: 'Batch Code', value: data.batchCode },
    { label: 'Admission / Enrollment Date', value: data.admissionDate || '-' },
    { label: 'Attendance Summary', value: data.attendancePct !== undefined ? `${data.attendancePct}%` : 'Active' },
    {
      label: 'Fee Ledger Summary',
      value: `Total: BDT ${data.totalFee ?? 0} | Discount: BDT ${data.discountAmount ?? 0} | Paid: BDT ${data.paidAmount ?? 0} | Due: BDT ${data.dueAmount ?? 0}`,
    },
  ];

  const renderedInfoRows = infoRows.map((row) => {
    const valPng = renderWrappedBannerTextPng(row.value, {
      width: 900,
      fontSize: 23,
      lineHeight: 32,
      maxLines: 2,
      color: '#0F172A',
    });
    const h = valPng.lineCount > 1 ? 15 : 12;
    return { row, valPng, h };
  });

  // Subtle background fills BEFORE watermark
  doc.setFillColor(248, 250, 252);
  doc.rect(14, 60, 138, 34, 'F');
  let preY = 108;
  for (const item of renderedInfoRows) {
    doc.setFillColor(248, 250, 252);
    doc.rect(14, preY, 182, item.h, 'F');
    preY += item.h + 2;
  }

  await drawDocumentWatermark(doc, {
    pageW: 210,
    pageH: 297,
    docKey: 'studentDocument',
    branding,
    centerY: 170,
    maxW: 78,
    maxH: 78,
  });

  const photoPng = await fetchImageAsPngDataUrl(data.photoUrl, data.token);
  doc.setDrawColor(11, 36, 71);
  doc.setLineWidth(0.6);
  doc.rect(160, 46, 36, 48);
  if (photoPng) {
    doc.addImage(photoPng, 'PNG', 160.6, 46.6, 34.8, 46.8);
  } else {
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text('STUDENT PHOTO', 178, 70, { align: 'center' });
  }

  doc.setDrawColor(203, 213, 225);
  doc.rect(14, 60, 138, 34, 'D');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(11, 36, 71);
  doc.text(`Student ID: ${data.studentIdCode}`, 18, 67);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(51, 65, 85);
  doc.text(`Batch: ${data.batchCode}`, 18, 73.5);
  doc.text(`Mobile: ${data.mobile}`, 18, 79.5);
  doc.text(`Status: ${data.enrollmentStatus.toUpperCase()}`, 18, 85.5);
  doc.text(`Agreement Ref: ${data.agreementCode || 'Recorded'}`, 18, 91.5);

  let y = 108;
  for (const { row, valPng, h } of renderedInfoRows) {
    doc.setDrawColor(226, 232, 240);
    doc.rect(14, y, 182, h, 'D');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(row.label, 18, y + 7.2);
    if (valPng.dataUrl) {
      doc.addImage(valPng.dataUrl, 'PNG', 74, y + (h - (valPng.lineCount > 1 ? 10.5 : 6)) / 2, 118, valPng.lineCount > 1 ? 10.5 : 6);
    }
    y += h + 2;
  }

  await drawStandardDocumentFooter(doc, {
    pageW: 210,
    margin: 12,
    baselineY: 266,
    docKey: 'studentDocument',
    branding,
  });

  const safeId = data.studentIdCode.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`ONNOROKOM-DOCUMENT-${safeId}.pdf`);
}

export interface PrintableAssignmentReportRow {
  assignmentTitle: string;
  studentName: string;
  batchCode: string;
  dueDate: string;
  status: string;
  marks: string | number;
}

export interface PrintableAssignmentReportData {
  scopeLabel: string;
  rows: PrintableAssignmentReportRow[];
  brandingOverride?: OfficialBrandingConfig;
}

export async function downloadAssignmentReportPdf(data: PrintableAssignmentReportData): Promise<void> {
  await ensureFontsLoaded();
  const { jsPDF } = await import('jspdf');
  const branding = data.brandingOverride || getEffectiveBranding();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 210;
  const pageH = 297;

  const drawFrame = async (pageNo: number, isFirst: boolean) => {
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageW, pageH, 'F');
    doc.setDrawColor(11, 36, 71);
    doc.setLineWidth(0.8);
    doc.rect(8, 8, pageW - 16, pageH - 16);

    if (isFirst) {
      await drawStandardOfficialHeader(doc, {
        pageW,
        margin: 8,
        headerH: 32,
        branding,
      });

      doc.setFillColor(2, 132, 199);
      doc.rect(14, 43, pageW - 28, 9, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('HOMEWORK & ASSIGNMENT EVALUATION REPORT', pageW / 2, 49, { align: 'center' });

      doc.setFillColor(248, 250, 252);
      doc.rect(14, 55, pageW - 28, 12, 'F');
    } else {
      doc.setFillColor(11, 36, 71);
      doc.rect(8, 8, pageW - 16, 12, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(`${branding.institutionNameEn} — Assignment Report · Page ${pageNo}`, pageW / 2, 15.5, {
        align: 'center',
      });
    }

    await drawDocumentWatermark(doc, {
      pageW,
      pageH,
      docKey: 'assignmentReport',
      branding,
      centerY: 162,
      maxW: 78,
      maxH: 78,
    });
  };

  let pageNo = 1;
  await drawFrame(pageNo, true);

  doc.setDrawColor(203, 213, 225);
  doc.rect(14, 55, pageW - 28, 12, 'D');
  if (hasBengali(data.scopeLabel)) {
    const scopePng = renderBannerTextPng(`Scope: ${data.scopeLabel}   |   Submissions: ${data.rows.length}`, {
      width: 1120,
      height: 36,
      fontSize: 20,
      color: '#0B2447',
      bold: true,
    });
    if (scopePng) doc.addImage(scopePng, 'PNG', 16, 58.2, pageW - 34, 5);
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(11, 36, 71);
    doc.text(`Scope: ${data.scopeLabel}   |   Submissions: ${data.rows.length}`, 18, 62.5);
  }

  const drawTableHead = (topY: number) => {
    doc.setFillColor(11, 36, 71);
    doc.rect(14, topY, pageW - 28, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('Assignment', 17, topY + 5.2);
    doc.text('Trainee', 82, topY + 5.2);
    doc.text('Batch', 124, topY + 5.2);
    doc.text('Status', 152, topY + 5.2);
    doc.text('Marks', 178, topY + 5.2);
    return topY + 8;
  };

  let y = drawTableHead(71);
  for (let i = 0; i < data.rows.length; i += 1) {
    const r = data.rows[i];
    if (y + 9.5 > pageH - 42) {
      doc.addPage();
      pageNo += 1;
      await drawFrame(pageNo, false);
      y = drawTableHead(24);
    }

    doc.setDrawColor(226, 232, 240);
    doc.line(14, y + 9, pageW - 14, y + 9);

    const titleStr = String(r.assignmentTitle || '-');
    if (hasBengali(titleStr)) {
      const tPng = renderBannerTextPng(titleStr, {
        width: 440,
        height: 30,
        fontSize: 18,
        color: '#0F172A',
        bold: true,
      });
      if (tPng) doc.addImage(tPng, 'PNG', 16, y + 2, 62, 4.5);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(15, 23, 42);
      doc.text(titleStr.slice(0, 34), 17, y + 5.8);
    }

    const stuStr = String(r.studentName || '-');
    if (hasBengali(stuStr)) {
      const sPng = renderBannerTextPng(stuStr, {
        width: 300,
        height: 30,
        fontSize: 18,
        color: '#0F172A',
      });
      if (sPng) doc.addImage(sPng, 'PNG', 81, y + 2, 40, 4.5);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(15, 23, 42);
      doc.text(stuStr.slice(0, 22), 82, y + 5.8);
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(51, 65, 85);
    doc.text(String(r.batchCode || '-'), 124, y + 5.8);
    doc.text(String(r.status || '-'), 152, y + 5.8);
    doc.text(String(r.marks ?? '-'), 178, y + 5.8);
    y += 9;
  }

  await drawStandardDocumentFooter(doc, {
    pageW,
    margin: 12,
    baselineY: pageH - 25,
    docKey: 'assignmentReport',
    branding,
  });

  const safeScope = data.scopeLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 28) || 'assignments';
  doc.save(`ONNOROKOM-ASSIGNMENTS-${safeScope}.pdf`);
}
