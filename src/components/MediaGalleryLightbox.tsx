import { useEffect, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Film,
  Image as ImageIcon,
  Maximize2,
  Play,
  Star,
  X,
} from 'lucide-react';
import { ASSETS } from '../data/onnorokomData';
import {
  ClassroomMediaItem,
  GalleryLayoutConfig,
  Language,
} from '../types/onnorokom';
import { ResilientImage } from './ResilientImage';

interface MediaGalleryLightboxProps {
  items: ClassroomMediaItem[];
  lang: Language;
  layoutConfig?: GalleryLayoutConfig;
  showFilterBar?: boolean;
  maxItems?: number;
  emptyFallback?: 'brand_pair' | 'none';
}

export function MediaGalleryLightbox({
  items,
  lang,
  layoutConfig = { layout: 'grid', showDates: true, showCaptions: true },
  showFilterBar = true,
  maxItems,
  emptyFallback = 'none',
}: MediaGalleryLightboxProps) {
  const isBn = lang === 'bn';
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'FEATURED' | 'image' | 'video'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const categories = Array.from(new Set(items.map((m) => m.category).filter(Boolean)));

  const filtered = items.filter((item) => {
    if (typeFilter === 'FEATURED' && !item.isFeaturedHome) return false;
    if (typeFilter === 'image' && item.mediaType !== 'image') return false;
    if (typeFilter === 'video' && item.mediaType !== 'video') return false;
    if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
    return true;
  });

  const visibleItems = maxItems && maxItems > 0 ? filtered.slice(0, maxItems) : filtered;
  const activeItem =
    lightboxIndex !== null && visibleItems[lightboxIndex]
      ? visibleItems[lightboxIndex]
      : null;

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % visibleItems.length,
        );
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + visibleItems.length) % visibleItems.length,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, visibleItems.length]);

  if (items.length === 0) {
    if (emptyFallback === 'brand_pair') {
      return (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-8 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 aspect-[16/9]">
            <ResilientImage
              src={ASSETS.classroom}
              alt="ONNOROKOM IT Classroom Practice Session"
              fallbackTitle="ONNOROKOM IT Lab"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="md:col-span-4 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white p-6 flex flex-col items-center justify-center text-center">
            <img
              src={ASSETS.logo}
              alt="ONNOROKOM IT Official Emblem"
              referrerPolicy="no-referrer"
              className="w-40 h-40 object-contain mb-3"
            />
            <p className="text-xs text-slate-600">
              {isBn ? 'অফিশিয়াল লোগো ও পরিচয় · অন্যরকম আইটি' : 'Official Emblem · ONNOROKOM IT'}
            </p>
          </div>
        </div>
      );
    }
    return null;
  }

  const hasVideos = items.some((m) => m.mediaType === 'video');
  const hasPhotos = items.some((m) => m.mediaType === 'image');
  const hasFeatured = items.some((m) => m.isFeaturedHome);

  const gridClass =
    layoutConfig.layout === 'showcase'
      ? 'flex gap-5 overflow-x-auto pb-3 snap-x snap-mandatory'
      : layoutConfig.layout === 'bento'
        ? 'grid grid-cols-1 md:grid-cols-12 gap-5'
        : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6';

  return (
    <div className="space-y-6">
      {showFilterBar && (items.length > 1 || categories.length > 1) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setTypeFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg border font-medium cursor-pointer transition-colors ${
                typeFilter === 'ALL'
                  ? 'bg-[#0B2447] text-white border-[#0B2447]'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-sky-400'
              }`}
            >
              {isBn ? 'সবগুলো' : 'All'} ({items.length})
            </button>
            {hasFeatured && (
              <button
                type="button"
                onClick={() => setTypeFilter('FEATURED')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border font-medium cursor-pointer transition-colors ${
                  typeFilter === 'FEATURED'
                    ? 'bg-[#0B2447] text-white border-[#0B2447]'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-sky-400'
                }`}
              >
                <Star className="w-3 h-3" />
                <span>{isBn ? 'নির্বাচিত' : 'Featured'}</span>
              </button>
            )}
            {hasPhotos && (
              <button
                type="button"
                onClick={() => setTypeFilter('image')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border font-medium cursor-pointer transition-colors ${
                  typeFilter === 'image'
                    ? 'bg-[#0B2447] text-white border-[#0B2447]'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-sky-400'
                }`}
              >
                <ImageIcon className="w-3 h-3" />
                <span>{isBn ? 'ছবি' : 'Photos'}</span>
              </button>
            )}
            {hasVideos && (
              <button
                type="button"
                onClick={() => setTypeFilter('video')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border font-medium cursor-pointer transition-colors ${
                  typeFilter === 'video'
                    ? 'bg-[#0B2447] text-white border-[#0B2447]'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-sky-400'
                }`}
              >
                <Film className="w-3 h-3" />
                <span>{isBn ? 'ভিডিও' : 'Videos'}</span>
              </button>
            )}
          </div>

          {categories.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setCategoryFilter('ALL')}
                className={`px-2.5 py-1 rounded-md border cursor-pointer ${
                  categoryFilter === 'ALL'
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {isBn ? 'সকল ক্যাটাগরি' : 'All Categories'}
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded-md border cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {visibleItems.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
          {isBn
            ? 'নির্বাচিত ফিল্টারে কোনো ছবি বা ভিডিও পাওয়া যায়নি।'
            : 'No photos or videos matched the selected filter.'}
        </div>
      ) : (
        <div className={gridClass}>
          {visibleItems.map((item, idx) => {
            const bentoSpan =
              layoutConfig.layout === 'bento'
                ? idx === 0
                  ? 'md:col-span-8'
                  : idx === 1
                    ? 'md:col-span-4'
                    : 'md:col-span-4'
                : layoutConfig.layout === 'showcase'
                  ? 'min-w-[280px] sm:min-w-[330px] snap-start shrink-0'
                  : '';

            const displayTitle = isBn
              ? item.titleBn || item.titleEn
              : item.titleEn || item.titleBn;
            const displayCaption = isBn
              ? item.captionBn || item.captionEn
              : item.captionEn || item.captionBn;

            return (
              <article
                key={item.id}
                className={`${bentoSpan} group rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between transition-shadow hover:shadow-md`}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    className="relative w-full aspect-[16/10] bg-slate-100 dark:bg-slate-800 overflow-hidden block text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                    aria-label={`Open ${displayTitle}`}
                  >
                    {item.mediaType === 'video' ? (
                      <>
                        {item.thumbnailUrl ? (
                          <ResilientImage
                            src={item.thumbnailUrl}
                            alt={displayTitle}
                            fallbackTitle={displayTitle}
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <video
                            src={item.fileUrl}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover"
                          />
                        )}
                        <div className="absolute inset-0 bg-slate-950/35 flex items-center justify-center">
                          <span className="w-12 h-12 rounded-full bg-white/95 text-[#0B2447] flex items-center justify-center shadow-lg transition-transform group-hover:scale-105">
                            <Play className="w-5 h-5 fill-current ml-0.5" />
                          </span>
                        </div>
                        <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-950/80 text-white text-[10px] font-semibold">
                          <Film className="w-3 h-3" />
                          <span>VIDEO</span>
                        </span>
                      </>
                    ) : item.fileUrl === ASSETS.logo ? (
                      <div className="w-full h-full bg-white flex items-center justify-center p-4">
                        <img
                          src={item.fileUrl}
                          alt={displayTitle}
                          referrerPolicy="no-referrer"
                          className="max-h-40 object-contain"
                        />
                      </div>
                    ) : (
                      <>
                        <ResilientImage
                          src={item.fileUrl}
                          alt={displayTitle}
                          fallbackTitle={item.titleEn}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                        <span className="opacity-0 group-hover:opacity-100 transition-opacity absolute bottom-2.5 right-2.5 p-1.5 rounded-lg bg-slate-950/75 text-white">
                          <Maximize2 className="w-3.5 h-3.5" />
                        </span>
                      </>
                    )}

                    {item.isFeaturedHome && (
                      <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-600/90 text-white text-[10px] font-semibold">
                        <Star className="w-2.5 h-2.5 fill-current" />
                        <span>{isBn ? 'ফিচার্ড' : 'Featured'}</span>
                      </span>
                    )}
                  </button>

                  <div className="p-4 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-sky-700 dark:text-sky-400">
                        {item.category}
                      </span>
                      {layoutConfig.showDates && item.mediaDate && (
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          <Calendar className="w-3 h-3" />
                          <span>{item.mediaDate}</span>
                        </span>
                      )}
                    </div>
                    <h3 className="font-bold text-sm text-[#0B2447] dark:text-white leading-snug">
                      {displayTitle}
                    </h3>
                    {layoutConfig.showCaptions && displayCaption && (
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                        {displayCaption}
                      </p>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Lightbox & Video Player Modal */}
      {activeItem && lightboxIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.titleEn}
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 flex items-center gap-2">
                  <span>{activeItem.category}</span>
                  {activeItem.mediaDate && (
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      · {activeItem.mediaDate}
                    </span>
                  )}
                </div>
                <div className="text-sm sm:text-base font-bold text-[#0B2447] dark:text-white truncate">
                  {isBn
                    ? activeItem.titleBn || activeItem.titleEn
                    : activeItem.titleEn || activeItem.titleBn}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close media preview"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative bg-slate-950 flex items-center justify-center max-h-[65vh]">
              {activeItem.mediaType === 'video' ? (
                <video
                  key={activeItem.fileUrl}
                  src={activeItem.fileUrl}
                  poster={activeItem.thumbnailUrl || undefined}
                  controls
                  autoPlay
                  playsInline
                  className="w-full max-h-[65vh] object-contain"
                />
              ) : (
                <img
                  src={activeItem.fileUrl}
                  alt={activeItem.titleEn}
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-[65vh] object-contain"
                />
              )}

              {visibleItems.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex(
                        (lightboxIndex - 1 + visibleItems.length) % visibleItems.length,
                      )
                    }
                    aria-label="Previous media"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-900/80 hover:bg-slate-900 text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex((lightboxIndex + 1) % visibleItems.length)
                    }
                    aria-label="Next media"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-900/80 hover:bg-slate-900 text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            {(activeItem.captionBn || activeItem.captionEn || activeItem.description) && (
              <div className="p-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300 space-y-1">
                {(activeItem.captionBn || activeItem.captionEn) && (
                  <p className="font-medium text-slate-800 dark:text-slate-100">
                    {isBn
                      ? activeItem.captionBn || activeItem.captionEn
                      : activeItem.captionEn || activeItem.captionBn}
                  </p>
                )}
                {activeItem.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeItem.description}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
