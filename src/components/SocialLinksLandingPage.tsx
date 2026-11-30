import { ArrowLeft, Download, ExternalLink, Globe, MapPin, MessageCircle, Phone, QrCode } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ASSETS } from '../data/onnorokomData';
import {
  getEffectiveBranding,
  resolveCombinedSocialLandingUrl,
  resolveSocialChannels,
  resolveWebsiteUrl,
  subscribeBranding,
} from '../lib/brandingConfig';
import { generateHighResQrPng, generateQrSvg } from '../lib/credentialPdf';
import type { Language, OfficialBrandingConfig, PublicPageId } from '../types/onnorokom';

function downloadDataFile(contentOrUrl: string, filename: string, mimeType?: string) {
  const link = document.createElement('a');
  if (mimeType) {
    const blob = new Blob([contentOrUrl], { type: mimeType });
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } else {
    link.href = contentOrUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}

export function SocialLinksLandingPage({
  lang,
  onNavigate,
}: {
  lang: Language;
  onNavigate: (page: PublicPageId) => void;
}) {
  const isBn = lang === 'bn';
  const [branding, setBranding] = useState<OfficialBrandingConfig>(() => getEffectiveBranding());
  const [qrMap, setQrMap] = useState<Record<string, { png: string; svg: string }>>({});

  useEffect(() => subscribeBranding((cfg) => setBranding(cfg)), []);

  const channels = resolveSocialChannels(branding).filter((c) => c.enabled && c.url);
  const websiteUrl = resolveWebsiteUrl(branding);
  const hubUrl = resolveCombinedSocialLandingUrl(branding);

  useEffect(() => {
    let cancelled = false;
    const loadQrs = async () => {
      const entries: Record<string, { png: string; svg: string }> = {};
      for (const ch of channels) {
        try {
          const [png, svg] = await Promise.all([
            generateHighResQrPng(ch.url, 600),
            generateQrSvg(ch.url),
          ]);
          entries[ch.key] = { png, svg };
        } catch {
          // skip failed generation
        }
      }
      if (hubUrl) {
        try {
          const [png, svg] = await Promise.all([
            generateHighResQrPng(hubUrl, 600),
            generateQrSvg(hubUrl),
          ]);
          entries.hub = { png, svg };
        } catch {
          // ignore
        }
      }
      if (!cancelled) setQrMap(entries);
    };
    loadQrs();
    return () => {
      cancelled = true;
    };
  }, [
    branding.socialLinks.whatsappUrl,
    branding.socialLinks.facebookUrl,
    branding.socialLinks.tiktokUrl,
    branding.socialLinks.websiteUrl,
    branding.websiteUrl,
    hubUrl,
  ]);

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#0B2447] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{isBn ? 'হোম পেজে ফিরুন' : 'Back to Home'}</span>
        </button>
        <span className="text-xs font-mono text-sky-700 dark:text-sky-400">
          {isBn ? 'অফিসিয়াল QR হাব ও সোশ্যাল মিডিয়া' : 'Official QR & Social Channels Hub'}
        </span>
      </div>

      {/* Institution Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-start gap-4">
          <img
            src={ASSETS.logo}
            alt="ONNOROKOM IT Logo"
            className="w-16 h-16 rounded-xl object-contain bg-white border border-slate-200 p-1 shrink-0"
          />
          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0B2447] dark:text-white">
              {branding.institutionNameBn} | {branding.institutionNameEn}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
              <MapPin className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <span>{branding.address}</span>
            </p>
            <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-700 dark:text-slate-200 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-sky-600" />
                {branding.mobile}
              </span>
              {websiteUrl && (
                <a
                  href={websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-400 hover:underline"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span className="break-all">{websiteUrl}</span>
                </a>
              )}
            </div>
          </div>
        </div>

        {qrMap.hub && (
          <div className="flex items-center gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shrink-0">
            <img
              src={qrMap.hub.png}
              alt="Combined Social Hub QR Code"
              className="w-24 h-24 rounded-lg border border-slate-200 bg-white p-1"
            />
            <div className="space-y-1.5 text-xs">
              <div className="font-bold text-[#0B2447] dark:text-white flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-sky-600" />
                <span>{isBn ? 'কম্বাইন্ড সোশ্যাল QR' : 'Combined Hub QR'}</span>
              </div>
              <p className="text-[11px] text-slate-500 max-w-[180px]">
                {isBn
                  ? 'এই একটি QR স্ক্যান করেই সব অফিসিয়াল লিংক ওয়েবসাইটে খুলুন।'
                  : 'Scan to open this all-in-one official social directory.'}
              </p>
              <div className="flex gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => downloadDataFile(qrMap.hub.png, 'ONNOROKOM-IT-SOCIAL-HUB-QR.png')}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-[#0B2447] text-white rounded cursor-pointer"
                >
                  PNG
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadDataFile(
                      qrMap.hub.svg,
                      'ONNOROKOM-IT-SOCIAL-HUB-QR.svg',
                      'image/svg+xml;charset=utf-8',
                    )
                  }
                  className="px-2.5 py-1 text-[11px] font-semibold border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                >
                  SVG
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Individual Scannable QR Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {channels.map((ch) => {
          const qr = qrMap[ch.key];
          return (
            <div
              key={ch.key}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col items-center text-center justify-between gap-4"
            >
              <div className="space-y-1 w-full">
                <div className="text-sm font-bold text-[#0B2447] dark:text-white flex items-center justify-center gap-1.5">
                  {ch.key === 'whatsapp' && <MessageCircle className="w-4 h-4 text-emerald-600" />}
                  {ch.key === 'website' && <Globe className="w-4 h-4 text-sky-600" />}
                  <span>{ch.label}</span>
                </div>
                <div className="text-[11px] font-mono text-slate-500 break-all line-clamp-2">
                  {ch.url}
                </div>
              </div>

              <div className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white">
                {qr?.png ? (
                  <img
                    src={qr.png}
                    alt={`${ch.label} QR Code`}
                    className="w-40 h-40 object-contain"
                  />
                ) : (
                  <div className="w-40 h-40 bg-slate-100 rounded animate-pulse" />
                )}
              </div>

              <div className="w-full space-y-2">
                <a
                  href={ch.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg"
                >
                  <span>{isBn ? 'লিংক খুলুন' : `Open ${ch.label}`}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                {qr && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadDataFile(qr.png, `ONNOROKOM-IT-${ch.key.toUpperCase()}-QR.png`)
                      }
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadDataFile(
                          qr.svg,
                          `ONNOROKOM-IT-${ch.key.toUpperCase()}-QR.svg`,
                          'image/svg+xml;charset=utf-8',
                        )
                      }
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>SVG</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
