import { FormEvent, useEffect, useState } from 'react';
import {
  Archive,
  ExternalLink,
  FileText,
  HelpCircle,
  PhoneCall,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { INITIAL_FAQS, INSTITUTION_INFO } from '../data/onnorokomData';
import { apiRequest } from '../lib/api';
import { CustomPageItem, FaqItem, Language, PublicContactInfo } from '../types/onnorokom';

interface AdminSiteContentManagerProps {
  lang: Language;
  token: string;
  onSaved: () => void;
  onNotify: (msg: string) => void;
  onError: (err: unknown) => void;
}

export function AdminSiteContentManager({
  lang,
  token,
  onSaved,
  onNotify,
  onError,
}: AdminSiteContentManagerProps) {
  const isBn = lang === 'bn';
  const [subTab, setSubTab] = useState<'pages' | 'faqs' | 'contact'>('pages');

  // Dynamic Custom Pages state
  const [pages, setPages] = useState<CustomPageItem[]>([]);
  const [loadingPages, setLoadingPages] = useState(false);
  const [editingPageId, setEditingPageId] = useState<number | null>(null);
  const [pageSlug, setPageSlug] = useState('');
  const [pageTitleBn, setPageTitleBn] = useState('');
  const [pageTitleEn, setPageTitleEn] = useState('');
  const [pageSummaryBn, setPageSummaryBn] = useState('');
  const [pageSummaryEn, setPageSummaryEn] = useState('');
  const [pageContentBn, setPageContentBn] = useState('');
  const [pageContentEn, setPageContentEn] = useState('');
  const [pageCtaLabel, setPageCtaLabel] = useState('');
  const [pageCtaUrl, setPageCtaUrl] = useState('');
  const [pageShowInNav, setPageShowInNav] = useState(false);
  const [pageShowInFooter, setPageShowInFooter] = useState(true);
  const [pagePublished, setPagePublished] = useState(true);
  const [pageOrder, setPageOrder] = useState('10');

  // FAQs state
  const [faqsList, setFaqsList] = useState<FaqItem[]>(INITIAL_FAQS);
  const [newFaqQBn, setNewFaqQBn] = useState('');
  const [newFaqQEn, setNewFaqQEn] = useState('');
  const [newFaqABn, setNewFaqABn] = useState('');
  const [newFaqAEn, setNewFaqAEn] = useState('');

  // Contact info state
  const [contact, setContact] = useState<PublicContactInfo>({
    publicPhone: INSTITUTION_INFO.publicPhone,
    email: INSTITUTION_INFO.email,
    whatsappUrl: INSTITUTION_INFO.whatsappUrl,
    facebookUrl: INSTITUTION_INFO.facebookUrl,
    tiktokUrl: INSTITUTION_INFO.tiktokUrl,
    addressBn: INSTITUTION_INFO.addressBn,
    addressEn: INSTITUTION_INFO.addressEn,
    officeHoursBn: 'শনি – বৃহঃ · সকাল ৯:০০ – রাত ৯:০০',
    officeHoursEn: 'Sat – Thu · 9:00 AM – 9:00 PM',
  });

  const loadAll = async () => {
    setLoadingPages(true);
    try {
      const [pagesRes, bootRes] = await Promise.all([
        apiRequest<{ pages: CustomPageItem[] }>('/api/admin/pages', { token }),
        apiRequest<{ faqs?: FaqItem[]; contactInfo?: PublicContactInfo }>('/api/public/bootstrap'),
      ]);
      setPages(pagesRes.pages || []);
      if (Array.isArray(bootRes.faqs) && bootRes.faqs.length > 0) {
        setFaqsList(bootRes.faqs);
      }
      if (bootRes.contactInfo) {
        setContact(bootRes.contactInfo);
      }
    } catch (err) {
      onError(err);
    } finally {
      setLoadingPages(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [token]);

  const resetPageForm = () => {
    setEditingPageId(null);
    setPageSlug('');
    setPageTitleBn('');
    setPageTitleEn('');
    setPageSummaryBn('');
    setPageSummaryEn('');
    setPageContentBn('');
    setPageContentEn('');
    setPageCtaLabel('');
    setPageCtaUrl('');
    setPageShowInNav(false);
    setPageShowInFooter(true);
    setPagePublished(true);
    setPageOrder('10');
  };

  const startEditPage = (p: CustomPageItem) => {
    setEditingPageId(p.id);
    setPageSlug(p.slug);
    setPageTitleBn(p.titleBn);
    setPageTitleEn(p.titleEn);
    setPageSummaryBn(p.summaryBn);
    setPageSummaryEn(p.summaryEn);
    setPageContentBn(p.contentBn);
    setPageContentEn(p.contentEn);
    setPageCtaLabel(p.ctaLabel);
    setPageCtaUrl(p.ctaUrl);
    setPageShowInNav(p.showInNav);
    setPageShowInFooter(p.showInFooter);
    setPagePublished(p.isPublished);
    setPageOrder(String(p.displayOrder));
  };

  const handleSavePage = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        slug: pageSlug,
        titleBn: pageTitleBn,
        titleEn: pageTitleEn || pageTitleBn,
        summaryBn: pageSummaryBn,
        summaryEn: pageSummaryEn || pageSummaryBn,
        contentBn: pageContentBn,
        contentEn: pageContentEn || pageContentBn,
        ctaLabel: pageCtaLabel,
        ctaUrl: pageCtaUrl,
        showInNav: pageShowInNav,
        showInFooter: pageShowInFooter,
        isPublished: pagePublished,
        displayOrder: Number(pageOrder || 10),
      };
      if (editingPageId) {
        await apiRequest(`/api/admin/pages/${editingPageId}`, {
          method: 'PUT',
          token,
          body: payload,
        });
        onNotify('Custom page updated & synced.');
      } else {
        await apiRequest('/api/admin/pages', {
          method: 'POST',
          token,
          body: payload,
        });
        onNotify('New custom page created & published.');
      }
      resetPageForm();
      await loadAll();
      onSaved();
    } catch (err) {
      onError(err);
    }
  };

  const handleSaveFaqs = async (nextList: FaqItem[]) => {
    try {
      const res = await apiRequest<{ faqs: FaqItem[] }>('/api/admin/cms/faqs', {
        method: 'PUT',
        token,
        body: { faqs: nextList },
      });
      setFaqsList(res.faqs);
      onNotify('FAQs updated and published cleanly.');
      onSaved();
    } catch (err) {
      onError(err);
    }
  };

  const handleSaveContact = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ contactInfo: PublicContactInfo }>('/api/admin/cms/contact', {
        method: 'PUT',
        token,
        body: contact,
      });
      setContact(res.contactInfo);
      onNotify('Contact info & campus details saved and synced across public pages.');
      onSaved();
    } catch (err) {
      onError(err);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-[#0B2447] dark:text-white">
            {isBn
              ? 'ডাইনামিক পেজ, FAQ ও যোগাযোগ তথ্য ম্যানেজার'
              : 'Dynamic Website Pages, FAQs & Contact Info Manager'}
          </h3>
          <p className="text-xs text-slate-500">
            {isBn
              ? 'নতুন কাস্টম পেজ তৈরি/এডিট/আর্কাইভ/পুনরুদ্ধার, FAQ তালিকা এবং ক্যাম্পাস যোগাযোগ তথ্য পরিচালনা করুন।'
              : 'Create, edit, archive/restore custom website pages (#page/slug), edit FAQs, and update official contact details.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setSubTab('pages')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
              subTab === 'pages'
                ? 'bg-[#0B2447] text-white'
                : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Custom Pages ({pages.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('faqs')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
              subTab === 'faqs'
                ? 'bg-[#0B2447] text-white'
                : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>FAQs ({faqsList.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('contact')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
              subTab === 'contact'
                ? 'bg-[#0B2447] text-white'
                : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Contact Info</span>
          </button>
        </div>
      </div>

      {subTab === 'pages' && (
        <div className="space-y-4 text-xs">
          <form
            onSubmit={handleSavePage}
            className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2.5"
          >
            <input
              required
              placeholder="URL Slug (e.g. scholarship)"
              value={pageSlug}
              onChange={(e) => setPageSlug(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
            />
            <input
              required
              placeholder="Page Title (BN)"
              value={pageTitleBn}
              onChange={(e) => setPageTitleBn(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <input
              placeholder="Page Title (EN)"
              value={pageTitleEn}
              onChange={(e) => setPageTitleEn(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <input
              type="number"
              placeholder="Display Order"
              value={pageOrder}
              onChange={(e) => setPageOrder(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <input
              placeholder="Subtitle / Summary (BN)"
              value={pageSummaryBn}
              onChange={(e) => setPageSummaryBn(e.target.value)}
              className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <input
              placeholder="Subtitle / Summary (EN)"
              value={pageSummaryEn}
              onChange={(e) => setPageSummaryEn(e.target.value)}
              className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <textarea
              required
              rows={3}
              placeholder="Main Body Content (BN)"
              value={pageContentBn}
              onChange={(e) => setPageContentBn(e.target.value)}
              className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <textarea
              rows={3}
              placeholder="Main Body Content (EN)"
              value={pageContentEn}
              onChange={(e) => setPageContentEn(e.target.value)}
              className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <input
              placeholder="Optional Button Label (e.g. Apply Now)"
              value={pageCtaLabel}
              onChange={(e) => setPageCtaLabel(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <input
              placeholder="Optional Button URL (#admission or https://...)"
              value={pageCtaUrl}
              onChange={(e) => setPageCtaUrl(e.target.value)}
              className="sm:col-span-3 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
            />
            <div className="sm:col-span-4 flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pagePublished}
                    onChange={(e) => setPagePublished(e.target.checked)}
                  />
                  <span>Published</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pageShowInNav}
                    onChange={(e) => setPageShowInNav(e.target.checked)}
                  />
                  <span>Show in Mobile Menu</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pageShowInFooter}
                    onChange={(e) => setPageShowInFooter(e.target.checked)}
                  />
                  <span>Show in Footer</span>
                </label>
              </div>
              <div className="flex items-center gap-2">
                {editingPageId && (
                  <button
                    type="button"
                    onClick={resetPageForm}
                    className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{editingPageId ? 'Update Custom Page' : '+ Create Page'}</span>
                </button>
              </div>
            </div>
          </form>

          {loadingPages ? (
            <p className="text-slate-500">Loading pages...</p>
          ) : pages.length === 0 ? (
            <p className="text-slate-500">
              No custom pages created yet. Create a page above (e.g. Scholarship, Rules, Special Offer) and it becomes available at <code className="font-mono">#page/your-slug</code>.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {pages.map((p) => (
                <div
                  key={p.id}
                  className={`p-3 flex flex-wrap items-center justify-between gap-2 ${
                    p.isArchived ? 'bg-slate-50 dark:bg-slate-950 opacity-75' : 'bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-semibold text-[#0B2447] dark:text-white flex flex-wrap items-center gap-2">
                      <span>{p.titleBn}</span>
                      <span className="font-mono text-[11px] text-sky-700 dark:text-sky-400">
                        #page/{p.slug}
                      </span>
                      {p.isArchived ? (
                        <span className="text-[11px] text-amber-700 font-semibold">[Archived]</span>
                      ) : !p.isPublished ? (
                        <span className="text-[11px] text-slate-500">[Draft]</span>
                      ) : (
                        <span className="text-[11px] text-emerald-700 font-semibold">[Live]</span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate max-w-xl">
                      {p.summaryBn || p.contentBn.slice(0, 100)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {!p.isArchived && p.isPublished && (
                      <a
                        href={`#page/${p.slug}`}
                        className="inline-flex items-center gap-1 px-2 py-1 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>View</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => startEditPage(p)}
                      className="px-2 py-1 border border-sky-300 text-[#0B2447] dark:text-sky-300 rounded cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiRequest(`/api/admin/pages/${p.id}/archive`, {
                            method: 'PUT',
                            token,
                            body: { archived: !p.isArchived },
                          });
                          onNotify(p.isArchived ? 'Custom page restored.' : 'Custom page archived.');
                          await loadAll();
                          onSaved();
                        } catch (err) {
                          onError(err);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 border border-amber-300 text-amber-800 dark:text-amber-300 rounded cursor-pointer"
                    >
                      {p.isArchived ? <RotateCcw className="w-3 h-3" /> : <Archive className="w-3 h-3" />}
                      <span>{p.isArchived ? 'Restore' : 'Archive'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiRequest(`/api/admin/pages/${p.id}`, {
                            method: 'DELETE',
                            token,
                          });
                          onNotify('Custom page permanently deleted.');
                          await loadAll();
                          onSaved();
                        } catch (err) {
                          onError(err);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 border border-red-300 text-red-700 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'faqs' && (
        <div className="space-y-4 text-xs">
          <div className="space-y-2.5">
            {faqsList.map((faq, idx) => (
              <div
                key={faq.id}
                className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#0B2447] dark:text-white">FAQ #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() => setFaqsList((prev) => prev.filter((item) => item.id !== faq.id))}
                    className="px-2 py-1 border border-red-300 text-red-700 rounded cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    value={faq.question.bn}
                    onChange={(e) =>
                      setFaqsList((prev) =>
                        prev.map((item) =>
                          item.id === faq.id
                            ? { ...item, question: { ...item.question, bn: e.target.value } }
                            : item,
                        ),
                      )
                    }
                    placeholder="Question (BN)"
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <input
                    value={faq.question.en}
                    onChange={(e) =>
                      setFaqsList((prev) =>
                        prev.map((item) =>
                          item.id === faq.id
                            ? { ...item, question: { ...item.question, en: e.target.value } }
                            : item,
                        ),
                      )
                    }
                    placeholder="Question (EN)"
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <textarea
                    rows={2}
                    value={faq.answer.bn}
                    onChange={(e) =>
                      setFaqsList((prev) =>
                        prev.map((item) =>
                          item.id === faq.id
                            ? { ...item, answer: { ...item.answer, bn: e.target.value } }
                            : item,
                        ),
                      )
                    }
                    placeholder="Answer (BN)"
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <textarea
                    rows={2}
                    value={faq.answer.en}
                    onChange={(e) =>
                      setFaqsList((prev) =>
                        prev.map((item) =>
                          item.id === faq.id
                            ? { ...item, answer: { ...item.answer, en: e.target.value } }
                            : item,
                        ),
                      )
                    }
                    placeholder="Answer (EN)"
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="p-3 rounded-lg border border-dashed border-sky-300 dark:border-sky-800 space-y-2">
            <div className="font-semibold text-sky-800 dark:text-sky-300">+ Add New FAQ</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                placeholder="New Question (BN)"
                value={newFaqQBn}
                onChange={(e) => setNewFaqQBn(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                placeholder="New Question (EN)"
                value={newFaqQEn}
                onChange={(e) => setNewFaqQEn(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <textarea
                rows={2}
                placeholder="New Answer (BN)"
                value={newFaqABn}
                onChange={(e) => setNewFaqABn(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <textarea
                rows={2}
                placeholder="New Answer (EN)"
                value={newFaqAEn}
                onChange={(e) => setNewFaqAEn(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (!newFaqQBn.trim() || !newFaqABn.trim()) return;
                  const nextItem: FaqItem = {
                    id: `faq-${Date.now()}`,
                    question: { bn: newFaqQBn.trim(), en: newFaqQEn.trim() || newFaqQBn.trim() },
                    answer: { bn: newFaqABn.trim(), en: newFaqAEn.trim() || newFaqABn.trim() },
                  };
                  setFaqsList((prev) => [...prev, nextItem]);
                  setNewFaqQBn('');
                  setNewFaqQEn('');
                  setNewFaqABn('');
                  setNewFaqAEn('');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 border border-sky-400 text-sky-700 dark:text-sky-300 rounded-lg font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add to List</span>
              </button>

              <button
                type="button"
                onClick={() => handleSaveFaqs(faqsList)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save All FAQs to DB</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {subTab === 'contact' && (
        <form onSubmit={handleSaveContact} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Public Helpline Phone</label>
            <input
              required
              value={contact.publicPhone}
              onChange={(e) => setContact((p) => ({ ...p, publicPhone: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Official Email</label>
            <input
              required
              type="email"
              value={contact.email}
              onChange={(e) => setContact((p) => ({ ...p, email: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Campus Address (BN)</label>
            <input
              required
              value={contact.addressBn}
              onChange={(e) => setContact((p) => ({ ...p, addressBn: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Campus Address (EN)</label>
            <input
              required
              value={contact.addressEn}
              onChange={(e) => setContact((p) => ({ ...p, addressEn: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Office Hours (BN)</label>
            <input
              value={contact.officeHoursBn}
              onChange={(e) => setContact((p) => ({ ...p, officeHoursBn: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Office Hours (EN)</label>
            <input
              value={contact.officeHoursEn}
              onChange={(e) => setContact((p) => ({ ...p, officeHoursEn: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">WhatsApp URL</label>
            <input
              value={contact.whatsappUrl}
              onChange={(e) => setContact((p) => ({ ...p, whatsappUrl: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Facebook Page URL</label>
            <input
              value={contact.facebookUrl}
              onChange={(e) => setContact((p) => ({ ...p, facebookUrl: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">TikTok Profile URL</label>
            <input
              value={contact.tiktokUrl}
              onChange={(e) => setContact((p) => ({ ...p, tiktokUrl: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B2447] hover:bg-sky-700 text-white rounded-lg font-semibold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Contact &amp; Campus Details</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
