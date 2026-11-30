import { BookOpen, ExternalLink, Globe, Keyboard, Laptop, Link2, MousePointerClick, PlayCircle } from 'lucide-react';
import { ExternalLinkLocation, ExternalWebsiteLink, Language } from '../types/onnorokom';

export function isSafeLinkHref(rawUrl: string): boolean {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || /[\x00-\x1f\x7f\s]/.test(trimmed)) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return false;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  if (/^#[a-zA-Z0-9/_-]+$/.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function filterLinksByLocation(
  links: ExternalWebsiteLink[],
  locations: ExternalLinkLocation[],
): ExternalWebsiteLink[] {
  return links.filter(
    (item) =>
      item.isEnabled &&
      !item.isArchived &&
      isSafeLinkHref(item.url) &&
      item.locations.some((loc) => locations.includes(loc)),
  );
}

function LinkVisualIcon({ item }: { item: ExternalWebsiteLink }) {
  if (item.iconType === 'image' && item.iconImageUrl) {
    return (
      <img
        src={item.iconImageUrl}
        alt={item.title}
        referrerPolicy="no-referrer"
        className="w-11 h-11 rounded-lg object-cover border border-slate-200 dark:border-slate-700 bg-white shrink-0"
      />
    );
  }
  if (item.iconValue === 'mouse_keyboard') {
    return (
      <div className="w-11 h-11 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/60 flex items-center justify-center text-[#0B2447] dark:text-sky-300 shrink-0">
        <div className="flex items-center gap-0.5">
          <Keyboard className="w-4 h-4" />
          <MousePointerClick className="w-3.5 h-3.5" />
        </div>
      </div>
    );
  }
  const IconComp =
    item.iconValue === 'book'
      ? BookOpen
      : item.iconValue === 'video'
        ? PlayCircle
        : item.iconValue === 'laptop'
          ? Laptop
          : item.iconValue === 'link'
            ? Link2
            : Globe;
  return (
    <div className="w-11 h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-[#0B2447] dark:text-sky-300 shrink-0">
      <IconComp className="w-5 h-5" />
    </div>
  );
}

interface ExternalLinksSectionProps {
  links: ExternalWebsiteLink[];
  locations: ExternalLinkLocation[];
  lang: Language;
  eyebrowBn?: string;
  eyebrowEn?: string;
  headingBn?: string;
  headingEn?: string;
  compact?: boolean;
}

export function ExternalLinksSection({
  links,
  locations,
  lang,
  eyebrowBn = 'প্র্যাকটিস ও লার্নিং ওয়েবসাইট',
  eyebrowEn = 'Practice & Learning Websites',
  headingBn = 'শিক্ষার্থীদের প্রয়োজনীয় প্র্যাকটিস ও লার্নিং পোর্টাল',
  headingEn = 'Interactive Practice & Useful Learning Links',
  compact = false,
}: ExternalLinksSectionProps) {
  const visible = filterLinksByLocation(links, locations);
  if (visible.length === 0) return null;

  const isSingleFeatured = visible.length === 1;

  return (
    <div className={compact ? 'space-y-4' : 'space-y-6'}>
      <div>
        <p className="text-xs sm:text-sm font-semibold text-sky-700 dark:text-sky-400 mb-1">
          {lang === 'bn' ? eyebrowBn : eyebrowEn}
        </p>
        <h2
          className={
            compact
              ? 'text-lg font-bold text-[#0B2447] dark:text-white'
              : 'text-2xl sm:text-3xl font-bold tracking-tight text-[#0B2447] dark:text-white'
          }
        >
          {lang === 'bn' ? headingBn : headingEn}
        </h2>
      </div>

      <div
        className={
          isSingleFeatured
            ? 'grid grid-cols-1 gap-4'
            : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5'
        }
      >
        {visible.map((item) => (
          <article
            key={item.id}
            className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex ${
              isSingleFeatured
                ? 'flex-col md:flex-row md:items-center md:justify-between gap-6'
                : 'flex-col justify-between gap-5'
            }`}
          >
            <div className="flex items-start gap-4 min-w-0">
              <LinkVisualIcon item={item} />
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-sky-700 dark:text-sky-400">
                    {item.category}
                  </span>
                  {item.isPinned && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#0B2447] dark:text-slate-200">
                        {lang === 'bn' ? 'নির্বাচিত রিসোর্স' : 'Featured Resource'}
                      </span>
                    </>
                  )}
                </div>
                <h3 className="text-base sm:text-lg font-bold text-[#0B2447] dark:text-white break-words">
                  {item.title}
                </h3>
                {item.description && (
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-[65ch]">
                    {item.description}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between md:justify-end gap-3 shrink-0 pt-2 md:pt-0">
              <a
                href={item.url}
                target={item.openInNewTab ? '_blank' : undefined}
                rel={item.openInNewTab ? 'noopener noreferrer' : undefined}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 dark:bg-sky-600 dark:hover:bg-sky-500 rounded-lg transition-colors whitespace-nowrap min-h-[40px]"
              >
                <span>{lang === 'bn' ? 'ওয়েবসাইট খুলুন' : 'Open Website'}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
