import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Globe,
  Link2,
  Pin,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { ExternalLinkLocation, ExternalWebsiteLink, Language } from '../types/onnorokom';
import { isSafeLinkHref } from './ExternalLinksSection';

interface AdminExternalLinksManagerProps {
  lang: Language;
  token: string;
  onSaved: () => void;
  onNotify: (msg: string) => void;
  onError: (err: unknown) => void;
}

const LOCATION_OPTIONS: { key: ExternalLinkLocation; bn: string; en: string }[] = [
  { key: 'homepage', bn: 'হোমপেজ (Homepage)', en: 'Homepage' },
  { key: 'student_dashboard', bn: 'শিক্ষার্থী ড্যাশবোর্ড', en: 'Student Dashboard' },
  { key: 'learning_resources', bn: 'লার্নিং রিসোর্স / LMS', en: 'Learning Resources (LMS)' },
  { key: 'practice_tools', bn: 'টাইপিং ও মাউস প্র্যাকটিস টুলস', en: 'Practice Tools Tab' },
  { key: 'footer', bn: 'ফুটার (Footer)', en: 'Footer' },
  { key: 'useful_links', bn: 'প্রয়োজনীয় লিংক সেকশন', en: 'Useful Links Section' },
];

const CATEGORY_PRESETS = [
  'Computer Practice / Learning Tools',
  'Learning Resources',
  'Practice Tools',
  'YouTube Channels',
  'External Educational Websites',
  'Internal Learning Tools',
  'ONNOROKOM IT Tools & Apps',
];

const ICON_CHOICES: { key: string; label: string }[] = [
  { key: 'mouse_keyboard', label: 'Mouse & Keyboard' },
  { key: 'globe', label: 'Globe / Website' },
  { key: 'book', label: 'Book / Study' },
  { key: 'video', label: 'Video / YouTube' },
  { key: 'laptop', label: 'Laptop / Lab' },
  { key: 'link', label: 'Link Chain' },
];

export function AdminExternalLinksManager({
  lang,
  token,
  onSaved,
  onNotify,
  onError,
}: AdminExternalLinksManagerProps) {
  const isBn = lang === 'bn';
  const [links, setLinks] = useState<ExternalWebsiteLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'active' | 'archived'>('active');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Form state
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(CATEGORY_PRESETS[0]);
  const [locations, setLocations] = useState<ExternalLinkLocation[]>([
    'homepage',
    'student_dashboard',
    'learning_resources',
    'practice_tools',
    'footer',
    'useful_links',
  ]);
  const [displayOrder, setDisplayOrder] = useState<number>(10);
  const [isEnabled, setIsEnabled] = useState(true);
  const [isPinned, setIsPinned] = useState(false);
  const [openInNewTab, setOpenInNewTab] = useState(true);
  const [iconType, setIconType] = useState<'lucide' | 'image'>('lucide');
  const [iconValue, setIconValue] = useState('globe');
  const [iconImageDataUrl, setIconImageDataUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadLinks = () => {
    setLoading(true);
    apiRequest<{ links: ExternalWebsiteLink[] }>('/api/admin/external-links', { token })
      .then((res) => setLinks(res.links || []))
      .catch(onError)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadLinks();
  }, [token]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setUrl('');
    setDescription('');
    setCategory(CATEGORY_PRESETS[0]);
    setLocations([
      'homepage',
      'student_dashboard',
      'learning_resources',
      'practice_tools',
      'footer',
      'useful_links',
    ]);
    setDisplayOrder(10);
    setIsEnabled(true);
    setIsPinned(false);
    setOpenInNewTab(true);
    setIconType('lucide');
    setIconValue('globe');
    setIconImageDataUrl('');
  };

  const startEdit = (item: ExternalWebsiteLink) => {
    setEditingId(item.id);
    setTitle(item.title);
    setUrl(item.url);
    setDescription(item.description);
    setCategory(item.category || CATEGORY_PRESETS[0]);
    setLocations(item.locations.length > 0 ? item.locations : ['homepage', 'useful_links']);
    setDisplayOrder(item.displayOrder);
    setIsEnabled(item.isEnabled);
    setIsPinned(item.isPinned);
    setOpenInNewTab(item.openInNewTab);
    setIconType(item.iconType);
    setIconValue(item.iconValue || 'globe');
    setIconImageDataUrl('');
  };

  const handleIconFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      onError(new Error('Upload JPG, PNG, or WebP icon image only.'));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      onError(new Error('Icon image must be under 2 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setIconType('image');
        setIconImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const toggleLocation = (loc: ExternalLinkLocation) => {
    setLocations((prev) =>
      prev.includes(loc) ? prev.filter((item) => item !== loc) : [...prev, loc],
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSafeLinkHref(url)) {
      onError(
        new Error(
          isBn
            ? 'অনুগ্রহ করে একটি সঠিক https://, http:// বা /path লিংক দিন।'
            : 'Please enter a valid https://, http://, or /path URL.',
        ),
      );
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        url: url.trim(),
        description: description.trim(),
        category: category.trim(),
        locations,
        displayOrder: Number(displayOrder) || 10,
        isEnabled,
        isPinned,
        openInNewTab,
        iconType,
        iconValue,
        iconImageDataUrl: iconImageDataUrl || undefined,
      };
      if (editingId) {
        await apiRequest(`/api/admin/external-links/${editingId}`, {
          method: 'PUT',
          token,
          body: payload,
        });
        onNotify(isBn ? 'ওয়েবসাইট লিংক আপডেট হয়েছে।' : 'External website link updated.');
      } else {
        await apiRequest('/api/admin/external-links', {
          method: 'POST',
          token,
          body: payload,
        });
        onNotify(isBn ? 'নতুন ওয়েবসাইট লিংক যুক্ত হয়েছে।' : 'New external link created.');
      }
      resetForm();
      loadLinks();
      onSaved();
    } catch (err) {
      onError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const quickUpdate = async (item: ExternalWebsiteLink, patch: Record<string, unknown>) => {
    try {
      await apiRequest(`/api/admin/external-links/${item.id}`, {
        method: 'PUT',
        token,
        body: patch,
      });
      loadLinks();
      onSaved();
      onNotify(isBn ? 'লিংক সেটিংস আপডেট হয়েছে।' : 'Link setting updated.');
    } catch (err) {
      onError(err);
    }
  };

  const handleArchiveToggle = async (item: ExternalWebsiteLink) => {
    try {
      const endpoint = item.isArchived
        ? `/api/admin/external-links/${item.id}/restore`
        : `/api/admin/external-links/${item.id}/archive`;
      await apiRequest(endpoint, { method: 'PUT', token });
      loadLinks();
      onSaved();
      onNotify(
        item.isArchived
          ? isBn
            ? 'লিংক পুনরায় সক্রিয় করা হয়েছে।'
            : 'Link restored.'
          : isBn
            ? 'লিংক আর্কাইভ করা হয়েছে।'
            : 'Link archived.',
      );
    } catch (err) {
      onError(err);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/admin/external-links/${id}`, { method: 'DELETE', token });
      setConfirmDeleteId(null);
      if (editingId === id) resetForm();
      loadLinks();
      onSaved();
      onNotify(isBn ? 'লিংক স্থায়ীভাবে মুছে ফেলা হয়েছে।' : 'External link permanently deleted.');
    } catch (err) {
      onError(err);
    }
  };

  const categoriesInUse = Array.from(new Set([...CATEGORY_PRESETS, ...links.map((l) => l.category)]));
  const filteredLinks = links.filter((item) => {
    if (viewMode === 'active' && item.isArchived) return false;
    if (viewMode === 'archived' && !item.isArchived) return false;
    if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#0B2447] dark:text-white flex items-center gap-2">
            <Link2 className="w-4 h-4 text-sky-600" />
            <span>
              {isBn
                ? 'এক্সটার্নাল ওয়েবসাইট ও প্র্যাকটিস লিংক ম্যানেজার'
                : 'External Websites & Useful Links Manager'}
            </span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isBn
              ? 'প্র্যাকটিস পোর্টাল, লার্নিং রিসোর্স ও দরকারি ওয়েবসাইট যোগ, এডিট, পিন, সক্রিয়/নিষ্ক্রিয় বা আর্কাইভ করুন।'
              : 'Add, edit, reorder, pin, enable/disable, or archive practice websites and learning links across the site.'}
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setViewMode('active')}
            className={`px-3 py-1.5 rounded-md font-medium cursor-pointer whitespace-nowrap ${
              viewMode === 'active'
                ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {isBn ? 'সক্রিয় লিংক' : 'Active'} ({links.filter((l) => !l.isArchived).length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('archived')}
            className={`px-3 py-1.5 rounded-md font-medium cursor-pointer whitespace-nowrap ${
              viewMode === 'archived'
                ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {isBn ? 'আর্কাইভ' : 'Archived'} ({links.filter((l) => l.isArchived).length})
          </button>
        </div>
      </div>

      {/* Add / Edit Form */}
      <form
        onSubmit={handleSubmit}
        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 space-y-4 text-xs"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="font-bold text-sm text-[#0B2447] dark:text-white">
            {editingId
              ? isBn
                ? `লিংক সম্পাদনা (#${editingId})`
                : `Edit Website Link (#${editingId})`
              : isBn
                ? 'নতুন ওয়েবসাইট লিংক যোগ করুন'
                : 'Add New Website / Learning Link'}
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
            >
              {isBn ? 'বাতিল করে নতুন লিখুন' : 'Cancel Edit'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block font-medium mb-1">{isBn ? 'শিরোনাম *' : 'Title *'}</label>
            <input
              required
              placeholder="e.g., ONNOROKOM IT Typing Practice"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">{isBn ? 'ওয়েবসাইট URL *' : 'Website URL *'}</label>
            <input
              required
              placeholder="https://example.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
            />
            {url && !isSafeLinkHref(url) && (
              <p className="text-[11px] text-red-600 mt-1">
                {isBn ? 'সঠিক https:// বা http:// লিংক দিন।' : 'Invalid or unsafe URL protocol.'}
              </p>
            )}
          </div>
          <div>
            <label className="block font-medium mb-1">{isBn ? 'ক্যাটাগরি' : 'Category'}</label>
            <input
              list="external-link-categories"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <datalist id="external-link-categories">
              {CATEGORY_PRESETS.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block font-medium mb-1">{isBn ? 'ক্রম (Display Order)' : 'Display Order'}</label>
            <input
              type="number"
              min={0}
              max={999}
              value={displayOrder}
              onChange={(e) => setDisplayOrder(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-7">
            <label className="block font-medium mb-1">{isBn ? 'সংক্ষিপ্ত বিবরণ' : 'Short Description'}</label>
            <textarea
              rows={2}
              placeholder={isBn ? 'শিক্ষার্থীদের জন্য এই ওয়েবসাইটের উপকারিতা লিখুন...' : 'Explain how trainees use this resource...'}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>

          <div className="lg:col-span-5 space-y-2">
            <label className="block font-medium">{isBn ? 'আইকন বা লোগো ছবি' : 'Icon or Custom Logo Upload'}</label>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={iconType === 'lucide' ? iconValue : 'custom'}
                onChange={(e) => {
                  if (e.target.value === 'custom') {
                    setIconType('image');
                  } else {
                    setIconType('lucide');
                    setIconValue(e.target.value);
                    setIconImageDataUrl('');
                  }
                }}
                className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {ICON_CHOICES.map((ic) => (
                  <option key={ic.key} value={ic.key}>
                    {ic.label}
                  </option>
                ))}
                <option value="custom">Custom Uploaded Image</option>
              </select>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer hover:border-sky-400">
                <Upload className="w-3.5 h-3.5" />
                <span>{isBn ? 'আইকন আপলোড' : 'Upload Icon'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleIconFile}
                  className="hidden"
                />
              </label>
              {iconImageDataUrl && (
                <img
                  src={iconImageDataUrl}
                  alt="Icon preview"
                  className="w-8 h-8 rounded object-cover border border-slate-200"
                />
              )}
            </div>
          </div>
        </div>

        <div>
          <label className="block font-medium mb-1.5">
            {isBn ? 'ওয়েবসাইটের কোথায় দেখানো হবে' : 'Display Locations'}
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {LOCATION_OPTIONS.map((loc) => (
              <label
                key={loc.key}
                className="inline-flex items-center gap-2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={locations.includes(loc.key)}
                  onChange={() => toggleLocation(loc.key)}
                />
                <span className="truncate">{isBn ? loc.bn : loc.en}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isEnabled}
                onChange={(e) => setIsEnabled(e.target.checked)}
              />
              <span>{isBn ? 'সক্রিয় (Enabled)' : 'Enabled'}</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
              />
              <span>{isBn ? 'শীর্ষে পিন করুন (Pinned)' : 'Pin to Top'}</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={openInNewTab}
                onChange={(e) => setOpenInNewTab(e.target.checked)}
              />
              <span>{isBn ? 'নতুন ট্যাবে খুলবে' : 'Open in New Tab'}</span>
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
                    ? 'আপডেট সংরক্ষণ'
                    : 'Save Changes'
                  : isBn
                    ? 'লিংক যোগ করুন'
                    : 'Add Link'}
            </span>
          </button>
        </div>
      </form>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={isBn ? 'শিরোনাম বা URL খুঁজুন...' : 'Search links by title or URL...'}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 min-w-[200px] flex-1"
        />
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        >
          <option value="ALL">{isBn ? 'সকল ক্যাটাগরি' : 'All Categories'}</option>
          {categoriesInUse.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Links List */}
      {loading ? (
        <div className="text-xs text-slate-500 py-4">{isBn ? 'লোড হচ্ছে...' : 'Loading links...'}</div>
      ) : filteredLinks.length === 0 ? (
        <div className="text-xs text-slate-500 py-4 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg text-center">
          {isBn ? 'এই ফিল্টারে কোনো ওয়েবসাইট লিংক পাওয়া যায়নি।' : 'No links match the current filter.'}
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {filteredLinks.map((item) => (
            <div
              key={item.id}
              className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs bg-white dark:bg-slate-900"
            >
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums">#{item.displayOrder}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-sky-700 dark:text-sky-400">{item.category}</span>
                  {item.isPinned && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#0B2447] dark:text-white">Pinned</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className={item.isEnabled ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-amber-700 dark:text-amber-400 font-semibold'}>
                    {item.isArchived ? 'Archived' : item.isEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                <div className="text-sm font-bold text-[#0B2447] dark:text-white flex items-center gap-2">
                  <Globe className="w-4 h-4 text-sky-600 shrink-0" />
                  <span className="break-words">{item.title}</span>
                </div>
                <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400 break-all">
                  {item.url}
                </div>
                {item.description && (
                  <p className="text-slate-600 dark:text-slate-300">{item.description}</p>
                )}
                <div className="text-[11px] text-slate-500">
                  Locations: {item.locations.join(', ') || 'None'}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <a
                  href={isSafeLinkHref(item.url) ? item.url : '#'}
                  target={item.openInNewTab ? '_blank' : undefined}
                  rel={item.openInNewTab ? 'noopener noreferrer' : undefined}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-md hover:border-sky-400"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Open</span>
                </a>
                {!item.isArchived && (
                  <>
                    <button
                      type="button"
                      onClick={() => quickUpdate(item, { isEnabled: !item.isEnabled })}
                      className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
                    >
                      {item.isEnabled ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => quickUpdate(item, { isPinned: !item.isPinned })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
                    >
                      <Pin className="w-3 h-3" />
                      <span>{item.isPinned ? 'Unpin' : 'Pin'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-sky-300 text-sky-700 dark:text-sky-300 rounded-md cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => handleArchiveToggle(item)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-amber-300 text-amber-800 dark:text-amber-300 rounded-md cursor-pointer"
                >
                  {item.isArchived ? <RotateCcw className="w-3 h-3" /> : <Archive className="w-3 h-3" />}
                  <span>{item.isArchived ? 'Restore' : 'Archive'}</span>
                </button>
                {confirmDeleteId === item.id ? (
                  <span className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="px-2.5 py-1.5 bg-red-600 text-white rounded-md cursor-pointer font-semibold"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1.5 border border-slate-300 rounded-md cursor-pointer"
                    >
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-red-300 text-red-700 dark:text-red-400 rounded-md cursor-pointer"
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
