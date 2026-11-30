import { Globe, Lock, Moon, SlidersHorizontal, Sun } from 'lucide-react';
import { Language, PublicPageId } from '../types/onnorokom';

interface UtilityBarProps {
  lang: Language;
  onToggleLang: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenCms: () => void;
  onNavigate: (page: PublicPageId) => void;
  isDraftPreview: boolean;
  portalUserName: string | null;
  isAdmin: boolean;
}

export function UtilityBar({
  lang,
  onToggleLang,
  darkMode,
  onToggleDarkMode,
  onOpenCms,
  onNavigate,
  isDraftPreview,
  portalUserName,
  isAdmin,
}: UtilityBarProps) {
  return (
    <div className="bg-sky-50/80 dark:bg-slate-900 border-b border-sky-100 dark:border-slate-800">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-slate-600 dark:text-slate-300">
          <button
            type="button"
            onClick={() => onNavigate('gallery')}
            className="hover:text-sky-700 dark:hover:text-sky-400 transition-colors whitespace-nowrap cursor-pointer"
          >
            {lang === 'bn' ? 'গ্যালারি ও ল্যাব' : 'Gallery & Lab'}
          </button>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
          <button
            type="button"
            onClick={() => onNavigate('career')}
            className="hover:text-sky-700 dark:hover:text-sky-400 transition-colors whitespace-nowrap cursor-pointer"
          >
            {lang === 'bn' ? 'ক্যারিয়ার ও ওয়ার্কশপ' : 'Career & Workshops'}
          </button>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
          <button
            type="button"
            onClick={() => onNavigate('support')}
            className="hover:text-sky-700 dark:hover:text-sky-400 transition-colors whitespace-nowrap cursor-pointer"
          >
            {lang === 'bn' ? 'সাপোর্ট ও FAQ' : 'Support & FAQs'}
          </button>
          {isDraftPreview && (
            <>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span className="font-semibold text-amber-700 dark:text-amber-400">
                {lang === 'bn' ? 'খসড়া প্রিভিউ' : 'Draft Preview'}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-sky-400 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>{lang === 'bn' ? 'English' : 'বাংলা'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Light mode' : 'Dark mode'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-sky-400 transition-colors whitespace-nowrap cursor-pointer"
          >
            {darkMode ? (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-slate-600" />
            )}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenCms}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-sky-400 transition-colors whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-sky-600" />
              <span>{lang === 'bn' ? 'CMS এডিটর' : 'CMS'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate('portal')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0B2447] hover:bg-sky-700 dark:bg-sky-600 text-white font-medium transition-colors max-w-full cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate max-w-[190px]">
              {portalUserName
                ? portalUserName
                : lang === 'bn'
                  ? 'স্টুডেন্ট / টিচার পোর্টাল'
                  : 'Role Portal'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
