import { useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, Eye, EyeOff, RotateCcw, Save, X } from 'lucide-react';
import { DEFAULT_CMS_CONFIG } from '../data/onnorokomData';
import { CmsConfig, HomeSectionId, Language } from '../types/onnorokom';

interface CmsDrawerProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  cms: CmsConfig;
  isAdmin: boolean;
  onUpdateCms: (next: CmsConfig) => void;
  onSaveCms: (next: CmsConfig) => Promise<void>;
}

const SECTION_LABELS: Record<HomeSectionId, { bn: string; en: string }> = {
  hero: { bn: 'হিরো সেকশন', en: 'Hero Banner' },
  stats: { bn: 'পরিসংখ্যান স্ট্রিপ', en: 'Stats Strip' },
  courses: { bn: 'কোর্সসমূহ', en: 'Courses Grid' },
  whyUs: { bn: 'আমাদের বিশেষত্ব', en: 'Why Choose Us' },
  ceoAndLab: { bn: 'সিইও ও ল্যাব', en: 'CEO & Lab' },
  gallery: { bn: 'গ্যালারি', en: 'Gallery' },
  notices: { bn: 'নোটিশ ও ওয়ার্কশপ', en: 'Notices & Workshops' },
  reviews: { bn: 'শিক্ষার্থীদের মতামত', en: 'Student Reviews' },
  contact: { bn: 'যোগাযোগ বার', en: 'Contact Strip' },
};

export function CmsDrawer({
  open,
  onClose,
  lang,
  cms,
  isAdmin,
  onUpdateCms,
  onSaveCms,
}: CmsDrawerProps) {
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  if (!open) return null;

  const moveSection = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= cms.sectionOrder.length) return;
    const nextOrder = [...cms.sectionOrder];
    const [removed] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIndex, 0, removed);
    onUpdateCms({ ...cms, sectionOrder: nextOrder });
  };

  const toggleVisibility = (id: HomeSectionId) => {
    const isHidden = cms.hiddenSections.includes(id);
    onUpdateCms({
      ...cms,
      hiddenSections: isHidden
        ? cms.hiddenSections.filter((item) => item !== id)
        : [...cms.hiddenSections, id],
    });
  };

  const handlePersist = async (targetCms: CmsConfig) => {
    if (!isAdmin) return;
    setSaving(true);
    setSaveError(null);
    setSavedNotice(null);
    try {
      await onSaveCms(targetCms);
      setSavedNotice(
        lang === 'bn' ? 'CMS পরিবর্তন ডাটাবেসে সংরক্ষিত হয়েছে।' : 'CMS changes saved to database.',
      );
      setTimeout(() => setSavedNotice(null), 4000);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'CMS সংরক্ষণ ব্যর্থ হয়েছে।'
            : 'Failed to save CMS settings.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="CMS Preview Editor"
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-slate-900 h-full overflow-y-auto border-l border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-[#0B2447] dark:text-white">
              {lang === 'bn' ? 'পাবলিক CMS এডিটর' : 'Public CMS Editor'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'bn'
                ? 'ব্যানার, শিরোনাম, SEO ও সেকশন ক্রম পরিবর্তন করে ডাটাবেসে সংরক্ষণ করুন।'
                : 'Edit banners, headlines, SEO & section order, then save to SQLite DB.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CMS"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {savedNotice && (
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        )}

        {saveError && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-300">
            {saveError}
          </div>
        )}

        {/* Draft / Announcement Toggles */}
        <div className="space-y-2.5">
          <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
            <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {lang === 'bn' ? 'অফার ব্যানার দেখান' : 'Show Offer Banner'}
            </span>
            <input
              type="checkbox"
              checked={cms.showAnnouncement}
              onChange={(e) =>
                onUpdateCms({ ...cms, showAnnouncement: e.target.checked })
              }
              className="w-4 h-4 accent-sky-600"
            />
          </label>

          <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
            <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {lang === 'bn' ? 'খসড়া (Draft) প্রিভিউ' : 'Draft Preview Mode'}
            </span>
            <input
              type="checkbox"
              checked={cms.isDraftPreview}
              onChange={(e) =>
                onUpdateCms({ ...cms, isDraftPreview: e.target.checked })
              }
              className="w-4 h-4 accent-sky-600"
            />
          </label>
        </div>

        {/* Text Editors */}
        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              {lang === 'bn' ? 'অফার ব্যানার টেক্সট (বাংলা)' : 'Announcement Text (BN)'}
            </label>
            <textarea
              rows={2}
              value={cms.announcementText.bn}
              onChange={(e) =>
                onUpdateCms({
                  ...cms,
                  announcementText: { ...cms.announcementText, bn: e.target.value },
                })
              }
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              {lang === 'bn' ? 'হিরো শিরোনাম (বাংলা)' : 'Hero Headline (BN)'}
            </label>
            <textarea
              rows={2}
              value={cms.heroTitle.bn}
              onChange={(e) =>
                onUpdateCms({
                  ...cms,
                  heroTitle: { ...cms.heroTitle, bn: e.target.value },
                })
              }
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              {lang === 'bn' ? 'হিরো শিরোনাম (English)' : 'Hero Headline (EN)'}
            </label>
            <textarea
              rows={2}
              value={cms.heroTitle.en}
              onChange={(e) =>
                onUpdateCms({
                  ...cms,
                  heroTitle: { ...cms.heroTitle, en: e.target.value },
                })
              }
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              {lang === 'bn' ? 'হিরো সাবটাইটেল (বাংলা)' : 'Hero Subtitle (BN)'}
            </label>
            <textarea
              rows={2}
              value={cms.heroSubtitle.bn}
              onChange={(e) =>
                onUpdateCms({
                  ...cms,
                  heroSubtitle: { ...cms.heroSubtitle, bn: e.target.value },
                })
              }
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              SEO Page Title
            </label>
            <input
              type="text"
              value={cms.seoTitle}
              onChange={(e) => onUpdateCms({ ...cms, seoTitle: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              SEO Meta Description
            </label>
            <textarea
              rows={2}
              value={cms.seoDescription}
              onChange={(e) => onUpdateCms({ ...cms, seoDescription: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        {/* Section Ordering & Visibility */}
        <div className="space-y-2.5">
          <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            {lang === 'bn' ? 'হোমপেজ সেকশন ক্রম ও দৃশ্যমানতা' : 'Homepage Section Order & Visibility'}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            {cms.sectionOrder.map((secId, index) => {
              const hidden = cms.hiddenSections.includes(secId);
              return (
                <div
                  key={secId}
                  className="px-3 py-2.5 flex items-center justify-between gap-2 bg-white dark:bg-slate-950 text-xs"
                >
                  <span
                    className={
                      hidden
                        ? 'text-slate-400 line-through'
                        : 'font-medium text-slate-800 dark:text-slate-200'
                    }
                  >
                    {lang === 'bn' ? SECTION_LABELS[secId].bn : SECTION_LABELS[secId].en}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveSection(index, -1)}
                      disabled={index === 0}
                      aria-label="Move up"
                      className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSection(index, 1)}
                      disabled={index === cms.sectionOrder.length - 1}
                      aria-label="Move down"
                      className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleVisibility(secId)}
                      aria-label={hidden ? 'Show section' : 'Hide section'}
                      className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {hidden ? (
                        <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                      ) : (
                        <Eye className="w-3.5 h-3.5 text-sky-600" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              onUpdateCms(DEFAULT_CMS_CONFIG);
              handlePersist(DEFAULT_CMS_CONFIG);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'রিসেট' : 'Reset'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving || !isAdmin}
              onClick={() => handlePersist(cms)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {saving
                  ? lang === 'bn'
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : lang === 'bn'
                    ? 'ডাটাবেসে সংরক্ষণ করুন'
                    : 'Save to DB'}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
            >
              {lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
