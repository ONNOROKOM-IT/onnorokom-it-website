import { useEffect, useState } from 'react';
import { ASSETS, INSTITUTION_INFO } from '../data/onnorokomData';
import { getEffectiveBranding, subscribeBranding } from '../lib/brandingConfig';
import {
  CustomPageItem,
  ExternalWebsiteLink,
  Language,
  OfficialBrandingConfig,
  PublicContactInfo,
  PublicPageId,
} from '../types/onnorokom';
import { filterLinksByLocation } from './ExternalLinksSection';

interface FooterProps {
  lang: Language;
  externalLinks?: ExternalWebsiteLink[];
  customPages?: CustomPageItem[];
  contactInfo?: PublicContactInfo;
  onNavigate: (page: PublicPageId) => void;
  onNavigateCustomPage?: (slug: string) => void;
}

export function Footer({
  lang,
  externalLinks = [],
  customPages = [],
  contactInfo,
  onNavigate,
  onNavigateCustomPage,
}: FooterProps) {
  const [branding, setBranding] = useState<OfficialBrandingConfig>(() => getEffectiveBranding());

  useEffect(() => {
    return subscribeBranding((cfg) => setBranding(cfg));
  }, []);

  const go = (page: PublicPageId) => {
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-12">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-3">
              <img
                src={ASSETS.logo}
                alt="ONNOROKOM IT Logo"
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-lg object-contain bg-white border border-slate-200"
              />
              <div>
                <div className="text-base font-bold text-[#0B2447] dark:text-white">
                  {branding.institutionNameBn}
                </div>
                <div className="text-xs font-semibold text-sky-700 dark:text-sky-400">
                  {branding.institutionNameEn}
                </div>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-sm">
              {lang === 'bn'
                ? contactInfo?.addressBn || INSTITUTION_INFO.addressBn
                : contactInfo?.addressEn || branding.address}
            </p>
            <div className="text-xs font-mono text-slate-600 dark:text-slate-400 space-y-1">
              <div>Phone: {contactInfo?.publicPhone || branding.mobile}</div>
              <div>Email: {contactInfo?.email || branding.email}</div>
            </div>
          </div>

          {/* Academic Links */}
          <div className="md:col-span-3 space-y-2.5 text-sm">
            <div className="font-bold text-[#0B2447] dark:text-white">
              {lang === 'bn' ? 'প্রশিক্ষণ ও ভর্তি' : 'Training & Admission'}
            </div>
            <ul className="space-y-1.5 text-slate-600 dark:text-slate-300 text-xs sm:text-sm">
              <li>
                <button type="button" onClick={() => go('courses')} className="hover:text-sky-700 dark:hover:text-sky-400 cursor-pointer">
                  {lang === 'bn' ? 'সকল কোর্স ও সিলেবাস' : 'Courses & Syllabus'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('admission')} className="hover:text-sky-700 dark:hover:text-sky-400 cursor-pointer">
                  {lang === 'bn' ? 'অনলাইন ভর্তি ও স্ট্যাটাস' : 'Online Admission & Status'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('batches')} className="hover:text-sky-700 dark:hover:text-sky-400 cursor-pointer">
                  {lang === 'bn' ? 'ব্যাচ রুটিন, নোটিশ ও ফলাফল' : 'Batches, Notices & Results'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('verify')} className="hover:text-sky-700 dark:hover:text-sky-400 cursor-pointer">
                  {lang === 'bn' ? 'সনদপত্র যাচাই (QR / ID)' : 'Certificate Verification'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('portal')} className="hover:text-sky-700 dark:hover:text-sky-400 font-semibold text-sky-700 dark:text-sky-400 cursor-pointer">
                  {lang === 'bn' ? 'পোর্টাল লগইন (Admin/Teacher/Trainee)' : 'Portal Login (Admin/Teacher/Trainee)'}
                </button>
              </li>
            </ul>
          </div>

          {/* Institution & Legal Links */}
          <div className="md:col-span-4 space-y-2.5 text-sm">
            <div className="font-bold text-[#0B2447] dark:text-white">
              {lang === 'bn' ? 'প্রতিষ্ঠান ও সহায়তা' : 'Institution & Links'}
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              <button type="button" onClick={() => go('about')} className="text-left hover:text-sky-700 dark:hover:text-sky-400 cursor-pointer">
                {lang === 'bn' ? 'পরিচিতি ও CEO' : 'About & CEO'}
              </button>
              <button type="button" onClick={() => go('gallery')} className="text-left hover:text-sky-700 dark:hover:text-sky-400 cursor-pointer">
                {lang === 'bn' ? 'গ্যালারি' : 'Gallery'}
              </button>
              <button type="button" onClick={() => go('career')} className="text-left hover:text-sky-700 dark:hover:text-sky-400 cursor-pointer">
                {lang === 'bn' ? 'ক্যারিয়ার ও ওয়ার্কশপ' : 'Career & Workshops'}
              </button>
              <button type="button" onClick={() => go('support')} className="text-left hover:text-sky-700 dark:hover:text-sky-400 cursor-pointer">
                {lang === 'bn' ? 'সাপোর্ট ও FAQ' : 'Support & FAQs'}
              </button>
              <button type="button" onClick={() => go('legal')} className="text-left hover:text-sky-700 dark:hover:text-sky-400 cursor-pointer">
                {lang === 'bn' ? 'গোপনীয়তা ও শর্তাবলী' : 'Privacy & Terms'}
              </button>
              <button type="button" onClick={() => go('social-links')} className="text-left font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer">
                {lang === 'bn' ? 'অফিসিয়াল QR কোড' : 'Social & Web QR'}
              </button>
              <a
                href={branding.socialLinks.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-left hover:text-sky-700 dark:hover:text-sky-400"
              >
                WhatsApp
              </a>
              <a
                href={branding.socialLinks.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-left hover:text-sky-700 dark:hover:text-sky-400"
              >
                Facebook
              </a>
              <a
                href={contactInfo?.tiktokUrl || branding.socialLinks.tiktokUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-left hover:text-sky-700 dark:hover:text-sky-400"
              >
                TikTok
              </a>
              {customPages
                .filter((p) => p.showInFooter && p.isPublished && !p.isArchived)
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      onNavigateCustomPage
                        ? onNavigateCustomPage(p.slug)
                        : (window.location.hash = `#page/${p.slug}`)
                    }
                    className="text-left hover:text-sky-700 dark:hover:text-sky-400 cursor-pointer"
                  >
                    {lang === 'bn' ? p.titleBn : p.titleEn || p.titleBn}
                  </button>
                ))}
            </div>
          </div>
        </div>

        {(() => {
          const footerLinks = filterLinksByLocation(externalLinks, ['footer', 'useful_links']);
          if (footerLinks.length === 0) return null;
          return (
            <div className="pt-6 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="text-xs font-bold text-[#0B2447] dark:text-white">
                {lang === 'bn' ? 'প্রয়োজনীয় ওয়েবসাইট ও প্র্যাকটিস লিংক' : 'Useful Learning & Practice Links'}
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
                {footerLinks.map((lnk) => (
                  <a
                    key={lnk.id}
                    href={lnk.url}
                    target={lnk.openInNewTab ? '_blank' : undefined}
                    rel={lnk.openInNewTab ? 'noopener noreferrer' : undefined}
                    className="hover:text-sky-700 dark:hover:text-sky-400 font-medium underline-offset-4 hover:underline"
                  >
                    {lnk.title}
                  </a>
                ))}
              </div>
            </div>
          );
        })()}

        <div className="pt-6 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <p>
            © ২০২৬ {branding.institutionNameBn} ({branding.institutionNameEn})।{' '}
            {lang === 'bn' ? 'সর্বস্বত্ব সংরক্ষিত।' : 'All rights reserved.'}
          </p>
          <p>
            {branding.ceoSignature.titleText || INSTITUTION_INFO.ceoTitle}:{' '}
            {branding.ceoSignature.nameText || INSTITUTION_INFO.ceoName} · Bishwanath, Sylhet
          </p>
        </div>
      </div>
    </footer>
  );
}
