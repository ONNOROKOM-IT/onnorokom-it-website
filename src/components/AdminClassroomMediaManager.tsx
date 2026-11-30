import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import {
  Archive,
  Calendar,
  CheckCircle2,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Star,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  ClassroomMediaItem,
  ClassroomMediaSection,
  GalleryLayoutConfig,
  Language,
} from '../types/onnorokom';
import { ResilientImage } from './ResilientImage';

interface AdminClassroomMediaManagerProps {
  lang: Language;
  token: string;
  onSaved: () => void;
  onNotify: (msg: string) => void;
  onError: (err: unknown) => void;
}

const DEFAULT_CATEGORIES: string[] = [
  'Classroom Practice',
  'Computer Lab',
  'Student Activities',
  'Exams & Practical Tests',
  'Institution Exterior & Signboard',
  'Awards & Certificates',
  'Events & Seminars',
  'Success Stories',
  'Training Videos',
  'Student Projects',
  'Promotional',
];

const WEBSITE_SECTIONS: { id: ClassroomMediaSection; bn: string; en: string }[] = [
  { id: 'homepage', bn: 'হোমপেজ', en: 'Homepage' },
  { id: 'gallery', bn: 'গ্যালারি পেজ', en: 'Gallery Page' },
  { id: 'about', bn: 'প্রতিষ্ঠান পরিচিতি (About)', en: 'About Us' },
  { id: 'facilities', bn: 'ল্যাব ও সুবিধা (Facilities)', en: 'Facilities' },
  { id: 'events', bn: 'ইভেন্ট ও সেমিনার', en: 'Events / Workshops' },
];

interface BatchPhotoDraft {
  id: string;
  fileName: string;
  dataUrl: string;
  titleBn: string;
  titleEn: string;
  captionBn: string;
}

export function AdminClassroomMediaManager({
  lang,
  token,
  onSaved,
  onNotify,
  onError,
}: AdminClassroomMediaManagerProps) {
  const isBn = lang === 'bn';
  const [items, setItems] = useState<ClassroomMediaItem[]>([]);
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [layoutConfig, setLayoutConfig] = useState<GalleryLayoutConfig>({
    layout: 'grid',
    showDates: true,
    showCaptions: true,
  });

  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'active' | 'archived'>('active');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [uploadMode, setUploadMode] = useState<'single' | 'batch'>('single');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // New Category Creator
  const [newCategoryName, setNewCategoryName] = useState('');

  // Single Upload / Edit Form State
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [titleBn, setTitleBn] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [captionBn, setCaptionBn] = useState('');
  const [captionEn, setCaptionEn] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>('Classroom Practice');
  const [mediaDate, setMediaDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [targetSections, setTargetSections] = useState<ClassroomMediaSection[]>([
    'homepage',
    'gallery',
  ]);
  const [displayOrder, setDisplayOrder] = useState<number>(10);
  const [isFeaturedHome, setIsFeaturedHome] = useState(true);
  const [isPublished, setIsPublished] = useState(true);
  const [isEnabled, setIsEnabled] = useState(true);
  const [dataUrl, setDataUrl] = useState('');
  const [thumbnailDataUrl, setThumbnailDataUrl] = useState('');
  const [existingPreviewUrl, setExistingPreviewUrl] = useState('');

  // Multi-photo batch queue
  const [batchDrafts, setBatchDrafts] = useState<BatchPhotoDraft[]>([]);

  const loadMedia = () => {
    setLoading(true);
    apiRequest<{
      media: ClassroomMediaItem[];
      categories?: string[];
      customCategories?: string[];
      layoutConfig?: GalleryLayoutConfig;
    }>('/api/admin/classroom-media', { token })
      .then((res) => {
        setItems(res.media || []);
        if (Array.isArray(res.categories) && res.categories.length > 0) {
          setCategories(res.categories);
        }
        if (Array.isArray(res.customCategories)) {
          setCustomCategories(res.customCategories);
        }
        if (res.layoutConfig) {
          setLayoutConfig(res.layoutConfig);
        }
      })
      .catch(onError)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadMedia();
  }, [token]);

  const resetForm = () => {
    setEditingId(null);
    setMediaType('image');
    setTitleBn('');
    setTitleEn('');
    setCaptionBn('');
    setCaptionEn('');
    setDescription('');
    setCategory('Classroom Practice');
    setMediaDate(new Date().toISOString().slice(0, 10));
    setTargetSections(['homepage', 'gallery']);
    setDisplayOrder(10);
    setIsFeaturedHome(true);
    setIsPublished(true);
    setIsEnabled(true);
    setDataUrl('');
    setThumbnailDataUrl('');
    setExistingPreviewUrl('');
    setBatchDrafts([]);
  };

  const startEdit = (item: ClassroomMediaItem) => {
    setUploadMode('single');
    setEditingId(item.id);
    setMediaType(item.mediaType);
    setTitleBn(item.titleBn);
    setTitleEn(item.titleEn);
    setCaptionBn(item.captionBn);
    setCaptionEn(item.captionEn);
    setDescription(item.description);
    setCategory(item.category || 'Classroom Practice');
    setMediaDate(item.mediaDate || new Date().toISOString().slice(0, 10));
    setTargetSections(
      item.targetSections && item.targetSections.length > 0
        ? item.targetSections
        : ['homepage', 'gallery'],
    );
    setDisplayOrder(item.displayOrder);
    setIsFeaturedHome(item.isFeaturedHome);
    setIsPublished(item.isPublished);
    setIsEnabled(item.isEnabled !== false);
    setDataUrl('');
    setThumbnailDataUrl('');
    setExistingPreviewUrl(item.fileUrl);
  };

  const toggleSection = (sec: ClassroomMediaSection) => {
    setTargetSections((prev) =>
      prev.includes(sec) ? prev.filter((s) => s !== sec) : [...prev, sec],
    );
  };

  const readFileAsDataUrl = (
    file: File,
    allowedMimes: string[],
    maxBytes: number,
    onDone: (res: string) => void,
  ) => {
    if (!allowedMimes.includes(file.type)) {
      onError(
        new Error(
          allowedMimes.some((m) => m.startsWith('video/'))
            ? 'Upload an MP4 or WebM video file.'
            : 'Upload a JPG, PNG, or WebP image file.',
        ),
      );
      return;
    }
    if (file.size > maxBytes) {
      onError(new Error(`File exceeds ${(maxBytes / (1024 * 1024)).toFixed(0)} MB maximum size.`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onDone(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleMainFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (mediaType === 'video') {
      readFileAsDataUrl(file, ['video/mp4', 'video/webm'], 25 * 1024 * 1024, setDataUrl);
    } else {
      readFileAsDataUrl(
        file,
        ['image/jpeg', 'image/png', 'image/webp'],
        5 * 1024 * 1024,
        setDataUrl,
      );
    }
  };

  const handleMultiPhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    if (batchDrafts.length + files.length > 15) {
      onError(new Error('Maximum 15 photos allowed per batch upload.'));
      return;
    }
    files.forEach((file) => {
      readFileAsDataUrl(
        file,
        ['image/jpeg', 'image/png', 'image/webp'],
        5 * 1024 * 1024,
        (resDataUrl) => {
          const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
          setBatchDrafts((prev) => [
            ...prev,
            {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              fileName: file.name,
              dataUrl: resDataUrl,
              titleBn: cleanName || 'ONNOROKOM IT Photo',
              titleEn: cleanName || 'ONNOROKOM IT Photo',
              captionBn: '',
            },
          ]);
        },
      );
    });
    e.target.value = '';
  };

  const handleThumbChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    readFileAsDataUrl(
      file,
      ['image/jpeg', 'image/png', 'image/webp'],
      5 * 1024 * 1024,
      setThumbnailDataUrl,
    );
  };

  const handleCreateCategory = async () => {
    const clean = newCategoryName.trim();
    if (clean.length < 2) {
      onError(new Error('Category name must be at least 2 characters.'));
      return;
    }
    try {
      const res = await apiRequest<{ categories: string[]; customCategories: string[] }>(
        '/api/admin/classroom-media/categories',
        {
          method: 'POST',
          token,
          body: { name: clean },
        },
      );
      setCategories(res.categories);
      setCustomCategories(res.customCategories);
      setCategory(clean);
      setNewCategoryName('');
      onNotify(isBn ? 'নতুন গ্যালারি ক্যাটাগরি তৈরি হয়েছে।' : `Category "${clean}" created.`);
    } catch (err) {
      onError(err);
    }
  };

  const handleSaveLayout = async (next: GalleryLayoutConfig) => {
    setLayoutConfig(next);
    try {
      await apiRequest('/api/admin/classroom-media/layout', {
        method: 'PUT',
        token,
        body: next,
      });
      onSaved();
      onNotify(isBn ? 'হোমপেজ গ্যালারি লেআউট সংরক্ষিত হয়েছে।' : 'Gallery display layout updated.');
    } catch (err) {
      onError(err);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const safeSections: ClassroomMediaSection[] =
      targetSections.length > 0 ? targetSections : ['gallery'];

    if (uploadMode === 'batch' && !editingId) {
      if (batchDrafts.length === 0) {
        onError(new Error(isBn ? 'অন্তত একটি ছবি নির্বাচন করুন।' : 'Select at least one photo for batch upload.'));
        return;
      }
      setSubmitting(true);
      try {
        const res = await apiRequest<{ count: number }>('/api/admin/classroom-media/batch', {
          method: 'POST',
          token,
          body: {
            items: batchDrafts.map((d, idx) => ({
              dataUrl: d.dataUrl,
              titleBn: d.titleBn.trim() || d.titleEn.trim(),
              titleEn: d.titleEn.trim() || d.titleBn.trim(),
              captionBn: d.captionBn.trim(),
              captionEn: captionEn.trim(),
              description: description.trim(),
              category,
              mediaDate,
              targetSections: safeSections,
              displayOrder: (Number(displayOrder) || 10) + idx,
              isFeaturedHome,
              isPublished,
              isEnabled,
            })),
          },
        });
        resetForm();
        loadMedia();
        onSaved();
        onNotify(
          isBn
            ? `${res.count}টি ছবি একসাথে আপলোড ও প্রকাশিত হয়েছে।`
            : `${res.count} photos uploaded in batch successfully.`,
        );
      } catch (err) {
        onError(err);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!editingId && !dataUrl) {
      onError(
        new Error(
          isBn
            ? 'অনুগ্রহ করে একটি ছবি বা ভিডিও ফাইল নির্বাচন করুন।'
            : 'Please select a photo or video file to upload.',
        ),
      );
      return;
    }
    setSubmitting(true);
    try {
      if (editingId) {
        await apiRequest(`/api/admin/classroom-media/${editingId}`, {
          method: 'PUT',
          token,
          body: {
            mediaType,
            titleBn: titleBn.trim() || titleEn.trim(),
            titleEn: titleEn.trim() || titleBn.trim(),
            captionBn: captionBn.trim(),
            captionEn: captionEn.trim(),
            description: description.trim(),
            category,
            mediaDate,
            targetSections: safeSections,
            displayOrder: Number(displayOrder) || 10,
            isFeaturedHome,
            isPublished,
            isEnabled,
            replaceDataUrl: dataUrl || undefined,
            thumbnailDataUrl: thumbnailDataUrl || undefined,
          },
        });
        onNotify(isBn ? 'হোমপেজ ও গ্যালারি মিডিয়া আপডেট হয়েছে।' : 'Media item updated.');
      } else {
        await apiRequest('/api/admin/classroom-media', {
          method: 'POST',
          token,
          body: {
            mediaType,
            dataUrl,
            thumbnailDataUrl: thumbnailDataUrl || undefined,
            titleBn: titleBn.trim() || titleEn.trim(),
            titleEn: titleEn.trim() || titleBn.trim(),
            captionBn: captionBn.trim(),
            captionEn: captionEn.trim(),
            description: description.trim(),
            category,
            mediaDate,
            targetSections: safeSections,
            displayOrder: Number(displayOrder) || 10,
            isFeaturedHome,
            isPublished,
            isEnabled,
          },
        });
        onNotify(isBn ? 'নতুন ছবি/ভিডিও আপলোড ও প্রকাশিত হয়েছে।' : 'New media uploaded & published.');
      }
      resetForm();
      loadMedia();
      onSaved();
    } catch (err) {
      onError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const quickUpdate = async (item: ClassroomMediaItem, patch: Record<string, unknown>) => {
    try {
      await apiRequest(`/api/admin/classroom-media/${item.id}`, {
        method: 'PUT',
        token,
        body: patch,
      });
      loadMedia();
      onSaved();
      onNotify(isBn ? 'মিডিয়া সেটিংস আপডেট হয়েছে।' : 'Media status updated.');
    } catch (err) {
      onError(err);
    }
  };

  const handleArchiveToggle = async (item: ClassroomMediaItem) => {
    try {
      const endpoint = item.isArchived
        ? `/api/admin/classroom-media/${item.id}/restore`
        : `/api/admin/classroom-media/${item.id}/archive`;
      await apiRequest(endpoint, { method: 'PUT', token });
      loadMedia();
      onSaved();
      onNotify(
        item.isArchived
          ? isBn
            ? 'মিডিয়া পুনরুদ্ধার করা হয়েছে।'
            : 'Media restored.'
          : isBn
            ? 'মিডিয়া আর্কাইভ করা হয়েছে।'
            : 'Media archived.',
      );
    } catch (err) {
      onError(err);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/admin/classroom-media/${id}`, { method: 'DELETE', token });
      setConfirmDeleteId(null);
      if (editingId === id) resetForm();
      loadMedia();
      onSaved();
      onNotify(isBn ? 'মিডিয়া স্থায়ীভাবে মুছে ফেলা হয়েছে।' : 'Media permanently deleted.');
    } catch (err) {
      onError(err);
    }
  };

  const filtered = items.filter((item) => {
    if (viewMode === 'active' && item.isArchived) return false;
    if (viewMode === 'archived' && !item.isArchived) return false;
    if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
    return true;
  });

  const activePreviewUrl = dataUrl || existingPreviewUrl;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#0B2447] dark:text-white flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-sky-600" />
            <span>
              {isBn
                ? 'হোমপেজ মিডিয়া ও গ্যালারি ম্যানেজমেন্ট (ফটো ও ভিডিও)'
                : 'Homepage Media & Gallery Management'}
            </span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isBn
              ? 'একাধিক ছবি বা ভিডিও আপলোড, ক্যাপশন, তারিখ, কাস্টম ক্যাটাগরি এবং হোমপেজ/গ্যালারি/About/Facilities/Events সেকশন নিয়ন্ত্রণ করুন।'
              : 'Upload multiple photos or videos, manage captions, dates, custom categories, and target sections (Homepage, Gallery, About Us, Facilities, Events).'}
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setViewMode('active')}
            className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${
              viewMode === 'active'
                ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {isBn ? 'সক্রিয়' : 'Active'} ({items.filter((i) => !i.isArchived).length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('archived')}
            className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${
              viewMode === 'archived'
                ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {isBn ? 'আর্কাইভ' : 'Archived'} ({items.filter((i) => i.isArchived).length})
          </button>
        </div>
      </div>

      {/* Display Layout & Custom Category Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-semibold text-[#0B2447] dark:text-white">
            <LayoutGrid className="w-4 h-4 text-sky-600" />
            <span>{isBn ? 'হোমপেজ ও গ্যালারি লেআউট:' : 'Gallery Display Layout:'}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={layoutConfig.layout}
              onChange={(e) =>
                handleSaveLayout({
                  ...layoutConfig,
                  layout: e.target.value as GalleryLayoutConfig['layout'],
                })
              }
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="grid">{isBn ? 'আধুনিক গ্রিড (Grid)' : 'Modern Grid'}</option>
              <option value="bento">{isBn ? 'ফিচার্ড বেন্টো (Featured Bento)' : 'Featured Bento'}</option>
              <option value="showcase">{isBn ? 'হরিজন্টাল স্ট্রিপ (Showcase)' : 'Horizontal Showcase'}</option>
            </select>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={layoutConfig.showDates}
                onChange={(e) =>
                  handleSaveLayout({ ...layoutConfig, showDates: e.target.checked })
                }
              />
              <span>{isBn ? 'তারিখ দেখান' : 'Dates'}</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={layoutConfig.showCaptions}
                onChange={(e) =>
                  handleSaveLayout({ ...layoutConfig, showCaptions: e.target.checked })
                }
              />
              <span>{isBn ? 'ক্যাপশন দেখান' : 'Captions'}</span>
            </label>
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-wrap items-center gap-2">
          <Tag className="w-4 h-4 text-sky-600 shrink-0" />
          <input
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            placeholder={isBn ? 'নতুন গ্যালারি ক্যাটাগরি যোগ করুন...' : 'Create new gallery category...'}
            className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <button
            type="button"
            onClick={handleCreateCategory}
            className="px-3 py-1.5 rounded-lg bg-[#0B2447] hover:bg-sky-700 text-white font-semibold cursor-pointer"
          >
            + {isBn ? 'ক্যাটাগরি' : 'Add Category'}
          </button>
        </div>
      </div>

      {/* Upload / Edit Form */}
      <form
        onSubmit={handleSubmit}
        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 space-y-4 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-sm text-[#0B2447] dark:text-white">
            {editingId
              ? isBn
                ? `মিডিয়া সম্পাদনা / প্রতিস্থাপন (#${editingId})`
                : `Edit or Replace Media (#${editingId})`
              : isBn
                ? 'নতুন ছবি বা ভিডিও আপলোড করুন'
                : 'Upload New Photos or Videos'}
          </div>

          <div className="flex items-center gap-2">
            {!editingId && (
              <div className="inline-flex p-0.5 rounded-lg bg-slate-200 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setUploadMode('single')}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                    uploadMode === 'single'
                      ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {isBn ? 'সিঙ্গেল ফটো / ভিডিও' : 'Single Photo / Video'}
                </button>
                <button
                  type="button"
                  onClick={() => setUploadMode('batch')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                    uploadMode === 'batch'
                      ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>{isBn ? 'একসাথে একাধিক ছবি' : 'Multi-Photo Batch'}</span>
                </button>
              </div>
            )}
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
              >
                {isBn ? 'বাতিল করুন' : 'Cancel Edit'}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {uploadMode === 'single' && (
            <div>
              <label className="block font-medium mb-1">{isBn ? 'মিডিয়ার ধরন' : 'Media Type'}</label>
              <select
                value={mediaType}
                onChange={(e) => {
                  setMediaType(e.target.value as 'image' | 'video');
                  setDataUrl('');
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="image">{isBn ? 'ছবি (JPG/PNG/WebP)' : 'Photo (JPG/PNG/WebP)'}</option>
                <option value="video">{isBn ? 'ভিডিও (MP4/WebM)' : 'Video (MP4/WebM)'}</option>
              </select>
            </div>
          )}
          <div>
            <label className="block font-medium mb-1">{isBn ? 'ক্যাটাগরি' : 'Category'}</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">{isBn ? 'তারিখ (Media Date)' : 'Media Date'}</label>
            <input
              type="date"
              value={mediaDate}
              onChange={(e) => setMediaDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">{isBn ? 'ক্রম (Order)' : 'Display Order'}</label>
            <input
              type="number"
              min={0}
              max={999}
              value={displayOrder}
              onChange={(e) => setDisplayOrder(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
            />
          </div>
          <div className={uploadMode === 'batch' ? 'lg:col-span-2' : ''}>
            <label className="block font-medium mb-1">
              {uploadMode === 'batch' && !editingId
                ? isBn
                  ? 'মোবাইল বা কম্পিউটার থেকে একাধিক ছবি বাছুন (সর্বোচ্চ ১৫টি) *'
                  : 'Select Multiple Photos (up to 15) *'
                : editingId
                  ? isBn
                    ? 'নতুন ফাইল দিয়ে প্রতিস্থাপন (ঐচ্ছিক)'
                    : 'Replace File (optional)'
                  : isBn
                    ? 'ফাইল নির্বাচন *'
                    : 'Select File *'}
            </label>
            <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer hover:border-sky-400">
              <Upload className="w-3.5 h-3.5" />
              <span>
                {uploadMode === 'batch' && !editingId
                  ? `${batchDrafts.length} ${isBn ? 'টি ছবি নির্বাচিত' : 'photo(s) queued — Add More'}`
                  : dataUrl
                    ? isBn
                      ? 'ফাইল প্রস্তুত ✓'
                      : 'File Ready ✓'
                    : mediaType === 'video'
                      ? isBn
                        ? 'MP4/WebM (সর্বোচ্চ ২৫MB)'
                        : 'Choose MP4/WebM (max 25MB)'
                      : isBn
                        ? 'ছবি নির্বাচন (সর্বোচ্চ ৫MB)'
                        : 'Choose Photo (max 5MB)'}
              </span>
              {uploadMode === 'batch' && !editingId ? (
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleMultiPhotoChange}
                  className="hidden"
                />
              ) : (
                <input
                  type="file"
                  accept={mediaType === 'video' ? 'video/mp4,video/webm' : 'image/jpeg,image/png,image/webp'}
                  onChange={handleMainFileChange}
                  className="hidden"
                />
              )}
            </label>
          </div>
        </div>

        {/* Batch multi-photo live preview queue */}
        {uploadMode === 'batch' && !editingId && batchDrafts.length > 0 && (
          <div className="space-y-2">
            <div className="font-semibold text-[#0B2447] dark:text-white">
              {isBn
                ? `আপলোড প্রিভিউ (${batchDrafts.length}টি ছবি)`
                : `Batch Upload Preview (${batchDrafts.length} photos)`}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {batchDrafts.map((draft, idx) => (
                <div
                  key={draft.id}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2"
                >
                  <div className="relative aspect-[16/10] rounded overflow-hidden bg-slate-100">
                    <img
                      src={draft.dataUrl}
                      alt={draft.fileName}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setBatchDrafts((prev) => prev.filter((item) => item.id !== draft.id))
                      }
                      aria-label="Remove queued photo"
                      className="absolute top-1.5 right-1.5 p-1 rounded-full bg-slate-950/75 text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    value={draft.titleBn}
                    onChange={(e) =>
                      setBatchDrafts((prev) =>
                        prev.map((d, i) =>
                          i === idx ? { ...d, titleBn: e.target.value, titleEn: e.target.value } : d,
                        ),
                      )
                    }
                    placeholder={isBn ? 'ছবির শিরোনাম (বাংলা/ইংরেজি)' : 'Photo title'}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <input
                    value={draft.captionBn}
                    onChange={(e) =>
                      setBatchDrafts((prev) =>
                        prev.map((d, i) => (i === idx ? { ...d, captionBn: e.target.value } : d)),
                      )
                    }
                    placeholder={isBn ? 'বাংলা ক্যাপশন (ঐচ্ছিক)' : 'Bengali caption (optional)'}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Single photo/video live preview */}
        {uploadMode === 'single' && activePreviewUrl && (
          <div className="p-3 rounded-lg border border-sky-200 dark:border-sky-900 bg-white dark:bg-slate-900 flex flex-wrap items-center gap-4">
            <div className="w-44 aspect-[16/10] rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-950 shrink-0">
              {mediaType === 'video' ? (
                <video
                  src={activePreviewUrl}
                  poster={thumbnailDataUrl || undefined}
                  controls
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src={activePreviewUrl}
                  alt="Media upload preview"
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <div className="font-semibold text-[#0B2447] dark:text-white">
                {dataUrl
                  ? isBn
                    ? 'নতুন ফাইল লাইভ প্রিভিউ (সংরক্ষণের আগে)'
                    : 'Live Upload Preview (Before Saving)'
                  : isBn
                    ? 'বর্তমান মিডিয়া ফাইল'
                    : 'Current Media Preview'}
              </div>
              <p className="text-[11px] text-slate-500">
                {isBn
                  ? 'সংরক্ষণ করলে নির্বাচিত সেকশনগুলোতে স্বয়ংক্রিয়ভাবে প্রদর্শিত হবে।'
                  : 'Will immediately sync to selected website sections upon saving.'}
              </p>
            </div>
          </div>
        )}

        {uploadMode === 'single' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">{isBn ? 'শিরোনাম (বাংলা)' : 'Title (Bengali)'}</label>
              <input
                placeholder="e.g., ব্যাচ ২৬০৫ প্র্যাকটিক্যাল ল্যাব সেশন"
                value={titleBn}
                onChange={(e) => setTitleBn(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">{isBn ? 'শিরোনাম (ইংরেজি) *' : 'Title (English) *'}</label>
              <input
                required={!titleBn.trim()}
                placeholder="e.g., Batch 2605 Practical Lab Session"
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">{isBn ? 'ক্যাপশন (বাংলা)' : 'Caption (Bengali)'}</label>
              <input
                value={captionBn}
                onChange={(e) => setCaptionBn(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">{isBn ? 'ক্যাপশন (ইংরেজি)' : 'Caption (English)'}</label>
              <input
                value={captionEn}
                onChange={(e) => setCaptionEn(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
          <div>
            <label className="block font-medium mb-1">{isBn ? 'বিস্তারিত বিবরণ' : 'Description'}</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
          {uploadMode === 'single' && mediaType === 'video' && (
            <div>
              <label className="block font-medium mb-1">
                {isBn ? 'ভিডিও থাম্বনেইল ছবি (ঐচ্ছিক)' : 'Video Poster Thumbnail (optional)'}
              </label>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{thumbnailDataUrl ? 'Thumbnail Selected ✓' : 'Upload Poster JPG/PNG'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleThumbChange}
                  className="hidden"
                />
              </label>
            </div>
          )}
        </div>

        {/* Target Website Sections */}
        <div className="space-y-1.5">
          <div className="font-medium">
            {isBn
              ? 'ওয়েবসাইটের কোন কোন পেজে দেখাবে:'
              : 'Display on Website Sections:'}
          </div>
          <div className="flex flex-wrap gap-3">
            {WEBSITE_SECTIONS.map((sec) => (
              <label
                key={sec.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={targetSections.includes(sec.id)}
                  onChange={() => toggleSection(sec.id)}
                />
                <span>{isBn ? sec.bn : sec.en}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isFeaturedHome}
                onChange={(e) => setIsFeaturedHome(e.target.checked)}
              />
              <span>{isBn ? 'হোমপেজ ফিচার্ড' : 'Featured on Homepage'}</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
              />
              <span>{isBn ? 'প্রকাশিত (Published)' : 'Published'}</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isEnabled}
                onChange={(e) => setIsEnabled(e.target.checked)}
              />
              <span>{isBn ? 'সক্রিয় (Enabled)' : 'Enabled'}</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold bg-[#0B2447] hover:bg-sky-700 text-white rounded-lg cursor-pointer disabled:opacity-60"
          >
            {editingId ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>
              {submitting
                ? isBn
                  ? 'সংরক্ষণ হচ্ছে...'
                  : 'Saving...'
                : editingId
                  ? isBn
                    ? 'মিডিয়া আপডেট'
                    : 'Save Changes'
                  : uploadMode === 'batch'
                    ? isBn
                      ? `সবগুলো আপলোড (${batchDrafts.length})`
                      : `Upload All (${batchDrafts.length})`
                    : isBn
                      ? 'আপলোড ও প্রকাশ'
                      : 'Upload & Publish'}
            </span>
          </button>
        </div>
      </form>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => setCategoryFilter('ALL')}
          className={`px-3 py-1.5 rounded-md border cursor-pointer ${
            categoryFilter === 'ALL'
              ? 'bg-[#0B2447] text-white border-[#0B2447]'
              : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          {isBn ? 'সব ক্যাটাগরি' : 'All'}
        </button>
        {categories.map((cat) => (
          <div key={cat} className="inline-flex items-center">
            <button
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-md border cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[#0B2447] text-white border-[#0B2447]'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              {cat}
            </button>
            {customCategories.includes(cat) && (
              <button
                type="button"
                title="Remove custom category"
                onClick={async () => {
                  try {
                    const res = await apiRequest<{ categories: string[]; customCategories: string[] }>(
                      `/api/admin/classroom-media/categories/${encodeURIComponent(cat)}`,
                      { method: 'DELETE', token },
                    );
                    setCategories(res.categories);
                    setCustomCategories(res.customCategories);
                    if (categoryFilter === cat) setCategoryFilter('ALL');
                  } catch (err) {
                    onError(err);
                  }
                }}
                className="ml-0.5 p-1 text-slate-400 hover:text-red-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Media Grid */}
      {loading ? (
        <div className="text-xs text-slate-500 py-4">{isBn ? 'লোড হচ্ছে...' : 'Loading media...'}</div>
      ) : filtered.length === 0 ? (
        <div className="text-xs text-slate-500 py-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
          {isBn ? 'এই ক্যাটাগরিতে কোনো মিডিয়া পাওয়া যায়নি।' : 'No classroom media items found.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <div
              key={item.id}
              className={`border rounded-xl overflow-hidden bg-white dark:bg-slate-900 flex flex-col justify-between ${
                item.isEnabled === false
                  ? 'border-amber-300 dark:border-amber-800 opacity-85'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div>
                <div className="aspect-[16/10] bg-slate-100 dark:bg-slate-950 overflow-hidden">
                  {item.mediaType === 'video' ? (
                    <video
                      src={item.fileUrl}
                      poster={item.thumbnailUrl || undefined}
                      controls
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ResilientImage
                      src={item.fileUrl}
                      alt={item.titleEn}
                      fallbackTitle={item.titleEn}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="p-3.5 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-mono tabular-nums">#{item.displayOrder}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      {item.mediaType === 'video' ? <Film className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
                      {item.category}
                    </span>
                    {item.mediaDate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-0.5 font-mono">
                          <Calendar className="w-2.5 h-2.5" />
                          {item.mediaDate}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span
                      className={
                        item.isArchived
                          ? 'text-slate-500 font-semibold'
                          : item.isPublished && item.isEnabled !== false
                            ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                            : 'text-amber-700 dark:text-amber-400 font-semibold'
                      }
                    >
                      {item.isArchived
                        ? 'Archived'
                        : item.isEnabled === false
                          ? 'Disabled'
                          : item.isPublished
                            ? 'Published'
                            : 'Hidden'}
                    </span>
                    <span className="text-slate-400">
                      ({(item.targetSections || []).join(', ')})
                    </span>
                  </div>
                  <div className="font-bold text-sm text-[#0B2447] dark:text-white">
                    {isBn ? item.titleBn || item.titleEn : item.titleEn || item.titleBn}
                  </div>
                  {(item.captionBn || item.captionEn) && (
                    <p className="text-slate-600 dark:text-slate-300">
                      {isBn ? item.captionBn || item.captionEn : item.captionEn || item.captionBn}
                    </p>
                  )}
                </div>
              </div>

              <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5 text-[11px]">
                {!item.isArchived && (
                  <>
                    <button
                      type="button"
                      onClick={() => quickUpdate(item, { isFeaturedHome: !item.isFeaturedHome })}
                      className={`inline-flex items-center gap-1 px-2 py-1 border rounded cursor-pointer ${
                        item.isFeaturedHome
                          ? 'border-sky-400 text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      <Star className="w-3 h-3" />
                      <span>{item.isFeaturedHome ? 'Featured' : 'Feature'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => quickUpdate(item, { isPublished: !item.isPublished })}
                      className="inline-flex items-center gap-1 px-2 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                    >
                      {item.isPublished ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      <span>{item.isPublished ? 'Hide' : 'Publish'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => quickUpdate(item, { isEnabled: item.isEnabled === false })}
                      className={`inline-flex items-center gap-1 px-2 py-1 border rounded cursor-pointer ${
                        item.isEnabled === false
                          ? 'border-amber-300 text-amber-700 bg-amber-50'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      <Power className="w-3 h-3" />
                      <span>{item.isEnabled === false ? 'Enable' : 'Disable'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="inline-flex items-center gap-1 px-2 py-1 border border-sky-300 text-sky-700 dark:text-sky-300 rounded cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Edit / Replace</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => handleArchiveToggle(item)}
                  className="inline-flex items-center gap-1 px-2 py-1 border border-amber-300 text-amber-800 dark:text-amber-300 rounded cursor-pointer"
                >
                  {item.isArchived ? <RotateCcw className="w-3 h-3" /> : <Archive className="w-3 h-3" />}
                  <span>{item.isArchived ? 'Restore' : 'Archive'}</span>
                </button>
                {confirmDeleteId === item.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="px-2 py-1 bg-red-600 text-white rounded cursor-pointer font-semibold"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1 border border-slate-300 rounded cursor-pointer"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    className="inline-flex items-center gap-1 px-2 py-1 border border-red-300 text-red-700 dark:text-red-400 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
