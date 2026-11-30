import { Award } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getEffectiveBranding, subscribeBranding } from '../lib/brandingConfig';
import type { DocumentControlKey, OfficialBrandingConfig } from '../types/onnorokom';

interface CeoOfficialSignatureProps {
  documentKey?: DocumentControlKey;
  overrideConfig?: OfficialBrandingConfig;
  compact?: boolean;
  alignOverride?: 'left' | 'center' | 'right';
  showSealOverride?: boolean;
  className?: string;
}

export function CeoOfficialSignature({
  documentKey,
  overrideConfig,
  compact = false,
  alignOverride,
  showSealOverride,
  className = '',
}: CeoOfficialSignatureProps) {
  const [liveBranding, setLiveBranding] = useState<OfficialBrandingConfig>(() => getEffectiveBranding());

  useEffect(() => {
    if (overrideConfig) return;
    return subscribeBranding((cfg) => setLiveBranding(cfg));
  }, [overrideConfig]);

  const branding = overrideConfig || liveBranding;
  const sig = branding.ceoSignature;
  const docCtrl = documentKey ? branding.documentControls?.[documentKey] : undefined;

  const isVisible = sig.visible && (docCtrl ? docCtrl.signatureEnabled : true);
  const isSealVisible =
    showSealOverride !== undefined
      ? showSealOverride
      : sig.showSeal && (docCtrl ? docCtrl.sealEnabled : true);

  if (!isVisible && !isSealVisible) return null;

  const position = alignOverride || sig.position || 'right';
  const alignClass =
    position === 'left'
      ? 'items-start text-left'
      : position === 'center'
        ? 'items-center text-center'
        : 'items-end text-right';

  const sigFontSize = compact ? Math.max(14, Math.min(20, Math.round(sig.fontSize * 0.72))) : sig.fontSize;

  return (
    <div
      className={`flex flex-wrap items-end justify-between gap-4 ${className}`}
      data-testid="ceo-official-signature"
    >
      {isSealVisible && (
        <div
          className={`inline-flex items-center gap-2 ${
            compact ? 'px-2 py-1 text-[8px]' : 'px-3 py-1.5 text-[10px]'
          } rounded-full border-2 border-dashed border-sky-600/60 bg-sky-50/70 dark:bg-sky-950/40 font-bold text-[#0B2447] dark:text-sky-300 max-w-full`}
        >
          {sig.sealImageDataUrl ? (
            <img
              src={sig.sealImageDataUrl}
              alt="Official Institution Seal"
              className={`${compact ? 'w-6 h-6' : 'w-9 h-9'} rounded-full object-contain shrink-0 bg-white`}
            />
          ) : (
            <Award className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-sky-600 shrink-0`} />
          )}
          <span className="break-words leading-tight">{sig.sealText}</span>
        </div>
      )}

      {isVisible && (
        <div className={`flex flex-col ${alignClass} ${position === 'right' ? 'ml-auto' : ''}`}>
          {sig.signatureImageDataUrl ? (
            <img
              src={sig.signatureImageDataUrl}
              alt={`${sig.nameText} Signature`}
              className={`${compact ? 'h-7' : 'h-11'} max-w-[170px] object-contain mb-0.5`}
            />
          ) : (
            <div
              style={{
                fontFamily: sig.fontFamily,
                fontSize: `${sigFontSize}px`,
                color: sig.color || '#0B2447',
                lineHeight: 1.05,
              }}
              className="font-semibold tracking-wide select-none dark:!text-sky-200 pb-0.5"
            >
              {sig.nameText || 'MUHAMMAD HIRA'}
            </div>
          )}

          <div
            className={`${
              compact ? 'w-36 pt-0.5' : 'w-48 pt-1'
            } border-t border-[#0B2447] dark:border-sky-400`}
          >
            <div
              className={`${
                compact ? 'text-[9px]' : 'text-xs'
              } font-extrabold tracking-wide text-[#0B2447] dark:text-white leading-tight`}
            >
              {sig.nameText || 'MUHAMMAD HIRA'}
            </div>
            <div
              className={`${
                compact ? 'text-[8px]' : 'text-[10px]'
              } font-semibold text-sky-700 dark:text-sky-400 leading-tight`}
            >
              {sig.titleText || 'CEO – ONNOROKOM IT'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
