import React, { useEffect, useState } from 'react';
import { ASSETS } from '../data/onnorokomData';
import { getDocumentControl, getEffectiveBranding, subscribeBranding } from '../lib/brandingConfig';
import type { DocumentControlKey, OfficialBrandingConfig } from '../types/onnorokom';

interface OfficialLogoWatermarkProps {
  docKey: DocumentControlKey;
  brandingOverride?: OfficialBrandingConfig;
  sizeVariant?: 'certificate' | 'idCard' | 'document';
  className?: string;
}

export const OfficialLogoWatermark: React.FC<OfficialLogoWatermarkProps> = ({
  docKey,
  brandingOverride,
  sizeVariant = 'document',
  className = '',
}) => {
  const [liveBranding, setLiveBranding] = useState<OfficialBrandingConfig>(() =>
    getEffectiveBranding(),
  );

  useEffect(() => {
    return subscribeBranding((cfg) => setLiveBranding(cfg));
  }, []);

  const branding = brandingOverride || liveBranding;
  const wm = branding.watermark;
  const docToggle = getDocumentControl(branding, docKey);

  if (!wm?.enabled || docToggle.watermarkEnabled === false) {
    return null;
  }

  const logoSrc = wm.logoImageDataUrl || ASSETS.logo;
  const baseOpacity =
    sizeVariant === 'idCard' ? Math.max(0.03, wm.opacity * 0.78) : wm.opacity;
  const baseWidthPct =
    sizeVariant === 'idCard'
      ? 40 * wm.sizeScale
      : sizeVariant === 'certificate'
        ? 48 * wm.sizeScale
        : 44 * wm.sizeScale;
  const clampedPct = Math.max(18, Math.min(72, Math.round(baseWidthPct)));

  const justifyClass =
    wm.position === 'top-center'
      ? 'items-start pt-8'
      : wm.position === 'bottom-center'
        ? 'items-end pb-10'
        : 'items-center';

  const rotateStyle =
    wm.position === 'diagonal-center' ? 'rotate(-14deg)' : 'none';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none absolute inset-0 z-0 flex justify-center overflow-hidden ${justifyClass} ${className}`}
      style={{ printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}
    >
      <img
        src={logoSrc}
        alt=""
        referrerPolicy="no-referrer"
        className="object-contain max-h-[76%] h-auto mix-blend-multiply dark:mix-blend-screen"
        style={{
          width: `${clampedPct}%`,
          opacity: baseOpacity,
          transform: rotateStyle,
        }}
      />
    </div>
  );
};
