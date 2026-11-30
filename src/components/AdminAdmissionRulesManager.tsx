import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCheck2,
  History,
  PencilLine,
  Search,
  UserPlus,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { downloadAdmissionAgreementPdf } from '../lib/credentialPdf';
import type {
  AdmissionAgreementRecord,
  AdmissionRuleItem,
  AdmissionRulesVersion,
  Language,
} from '../types/onnorokom';

interface PendingLegacyTrainee {
  userId: number;
  fullName: string;
  mobile: string;
  studentIdCode: string;
  courseTitle: string;
  batchCode: string;
}

interface AdminAdmissionRulesManagerProps {
  lang: Language;
  token: string;
  refreshTrigger?: number;
  onNotify: (msg: string) => void;
  onError: (err: unknown) => void;
}

export function AdminAdmissionRulesManager({
  lang,
  token,
  refreshTrigger = 0,
  onNotify,
  onError,
}: AdminAdmissionRulesManagerProps) {
  const isBn = lang === 'bn';
  const [subView, setSubView] = useState<'agreements' | 'editor' | 'versions'>('agreements');
  const [loading, setLoading] = useState(true);

  const [activeRules, setActiveRules] = useState<AdmissionRulesVersion | null>(null);
  const [versions, setVersions] = useState<AdmissionRulesVersion[]>([]);
  const [agreements, setAgreements] = useState<AdmissionAgreementRecord[]>([]);
  const [pendingLegacy, setPendingLegacy] = useState<PendingLegacyTrainee[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Rules Editor drafts
  const [draftTitleBn, setDraftTitleBn] = useState('');
  const [draftTitleEn, setDraftTitleEn] = useState('');
  const [draftUndertakingBn, setDraftUndertakingBn] = useState('');
  const [draftUndertakingEn, setDraftUndertakingEn] = useState('');
  const [draftRules, setDraftRules] = useState<AdmissionRuleItem[]>([]);
  const [changeNote, setChangeNote] = useState('');
  const [savingRules, setSavingRules] = useState(false);

  // Legacy Trainee Recorder state
  const [legacyUserId, setLegacyUserId] = useState('');
  const [legacySignature, setLegacySignature] = useState('');
  const [legacyAcceptedAt, setLegacyAcceptedAt] = useState('');
  const [savingLegacy, setSavingLegacy] = useState(false);

  // Version preview toggle
  const [expandedVersionId, setExpandedVersionId] = useState<number | null>(null);

  const syncDraftFromVersion = (ver: AdmissionRulesVersion) => {
    setDraftTitleBn(ver.titleBn);
    setDraftTitleEn(ver.titleEn);
    setDraftUndertakingBn(ver.undertakingBn);
    setDraftUndertakingEn(ver.undertakingEn);
    setDraftRules(ver.rules.map((r) => ({ ...r })));
  };

  const loadRulesData = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        activeRules: AdmissionRulesVersion;
        versions: AdmissionRulesVersion[];
        agreements: AdmissionAgreementRecord[];
        pendingLegacyTrainees: PendingLegacyTrainee[];
      }>('/api/admin/admission-rules', { token });
      setActiveRules(res.activeRules);
      setVersions(res.versions || []);
      setAgreements(res.agreements || []);
      setPendingLegacy(res.pendingLegacyTrainees || []);
      syncDraftFromVersion(res.activeRules);
      if (res.pendingLegacyTrainees?.length > 0 && !legacyUserId) {
        const first = res.pendingLegacyTrainees[0];
        setLegacyUserId(String(first.userId));
        setLegacySignature(first.fullName);
      }
    } catch (err) {
      onError(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRulesData();
  }, [token, refreshTrigger]);

  const filteredAgreements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return agreements;
    return agreements.filter(
      (a) =>
        a.agreementCode.toLowerCase().includes(q) ||
        a.studentName.toLowerCase().includes(q) ||
        a.applicationId.toLowerCase().includes(q) ||
        a.studentIdCode.toLowerCase().includes(q) ||
        a.phone.toLowerCase().includes(q) ||
        a.courseTitle.toLowerCase().includes(q) ||
        a.rulesVersion.toLowerCase().includes(q),
    );
  }, [agreements, searchQuery]);

  const handleSaveNewVersion = async (e: FormEvent) => {
    e.preventDefault();
    setSavingRules(true);
    try {
      const res = await apiRequest<{
        activeRules: AdmissionRulesVersion;
        versions: AdmissionRulesVersion[];
      }>('/api/admin/admission-rules', {
        method: 'PUT',
        token,
        body: {
          titleBn: draftTitleBn,
          titleEn: draftTitleEn,
          undertakingBn: draftUndertakingBn,
          undertakingEn: draftUndertakingEn,
          rules: draftRules,
          changeNote,
        },
      });
      setActiveRules(res.activeRules);
      setVersions(res.versions || []);
      syncDraftFromVersion(res.activeRules);
      setChangeNote('');
      onNotify(
        isBn
          ? `ভর্তির ১০টি নিয়মাবলি নতুন ভার্সন (${res.activeRules.version}) হিসেবে সংরক্ষিত হয়েছে।`
          : `Saved updated 10 Admission Rules as version ${res.activeRules.version}.`,
      );
      setSubView('versions');
    } catch (err) {
      onError(err);
    } finally {
      setSavingRules(false);
    }
  };

  const handleRecordLegacy = async (e: FormEvent) => {
    e.preventDefault();
    if (!legacyUserId) return;
    setSavingLegacy(true);
    try {
      const res = await apiRequest<{
        agreement: AdmissionAgreementRecord;
        agreements: AdmissionAgreementRecord[];
        pendingLegacyTrainees: PendingLegacyTrainee[];
      }>('/api/admin/admission-agreements/record-legacy', {
        method: 'POST',
        token,
        body: {
          studentUserId: Number(legacyUserId),
          digitalSignature: legacySignature,
          acceptedAt: legacyAcceptedAt.trim() || undefined,
        },
      });
      setAgreements(res.agreements || []);
      setPendingLegacy(res.pendingLegacyTrainees || []);
      if (res.pendingLegacyTrainees?.length > 0) {
        setLegacyUserId(String(res.pendingLegacyTrainees[0].userId));
        setLegacySignature(res.pendingLegacyTrainees[0].fullName);
      } else {
        setLegacyUserId('');
        setLegacySignature('');
      }
      setLegacyAcceptedAt('');
      onNotify(
        isBn
          ? `পুরোনো প্রশিক্ষণার্থীর সম্মতি (${res.agreement.agreementCode}) সংরক্ষিত হয়েছে।`
          : `Recorded legacy trainee agreement (${res.agreement.agreementCode}).`,
      );
    } catch (err) {
      onError(err);
    } finally {
      setSavingLegacy(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-[#0B2447] dark:text-white flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-sky-600 shrink-0" />
            <span>
              {isBn
                ? 'ভর্তি নিয়মাবলি, সম্মতি রেকর্ড ও ভার্সন নিয়ন্ত্রণ'
                : 'Admission Rules, Signed Agreements & Version History'}
            </span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {activeRules
              ? isBn
                ? `সক্রিয় ভার্সন: ${activeRules.version} · মোট সম্মতি রেকর্ড: ${agreements.length}টি`
                : `Active Version: ${activeRules.version} · Recorded Agreements: ${agreements.length}`
              : 'Loading rules configuration...'}
          </p>
        </div>

        <div className="inline-flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start">
          <button
            type="button"
            onClick={() => setSubView('agreements')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              subView === 'agreements'
                ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {isBn ? `সম্মতি রেকর্ড (${agreements.length})` : `Agreements (${agreements.length})`}
          </button>
          <button
            type="button"
            onClick={() => setSubView('editor')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              subView === 'editor'
                ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <span className="inline-flex items-center gap-1">
              <PencilLine className="w-3.5 h-3.5" />
              {isBn ? '১০টি নিয়ম সম্পাদনা' : 'Edit 10 Rules'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('versions')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              subView === 'versions'
                ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <span className="inline-flex items-center gap-1">
              <History className="w-3.5 h-3.5" />
              {isBn ? `ভার্সন হিস্ট্রি (${versions.length})` : `Version History (${versions.length})`}
            </span>
          </button>
        </div>
      </div>

      {loading && !activeRules ? (
        <p className="text-xs text-slate-500 py-4">Loading admission rules & agreements...</p>
      ) : null}

      {/* SUBVIEW 1: AGREEMENTS REGISTRY + LEGACY TRAINEE RECORDER */}
      {subView === 'agreements' && (
        <div className="space-y-5">
          {pendingLegacy.length > 0 && (
            <form
              onSubmit={handleRecordLegacy}
              className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[#0B2447] dark:text-sky-300">
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>
                  {isBn
                    ? `পুরোনো/পূর্ব-ভর্তিকৃত শিক্ষার্থীর সম্মতি সংরক্ষণ (${pendingLegacy.length} জন বাকি)`
                    : `Record Undertaking Agreement for Existing Trainees (${pendingLegacy.length} pending)`}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
                <select
                  value={legacyUserId}
                  onChange={(e) => {
                    setLegacyUserId(e.target.value);
                    const found = pendingLegacy.find((t) => String(t.userId) === e.target.value);
                    if (found) setLegacySignature(found.fullName);
                  }}
                  className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {pendingLegacy.map((t) => (
                    <option key={t.userId} value={t.userId}>
                      {t.fullName} ({t.studentIdCode || t.mobile})
                      {t.courseTitle ? ` · ${t.courseTitle}` : ''}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder={isBn ? 'স্বাক্ষর / প্রশিক্ষণার্থীর নাম' : 'Signature / Trainee Name'}
                  value={legacySignature}
                  onChange={(e) => setLegacySignature(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <input
                  type="text"
                  placeholder={isBn ? 'তারিখ (ঐচ্ছিক YYYY-MM-DD)' : 'Accepted Date (optional)'}
                  value={legacyAcceptedAt}
                  onChange={(e) => setLegacyAcceptedAt(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <button
                type="submit"
                disabled={savingLegacy}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer disabled:opacity-50"
              >
                {savingLegacy
                  ? isBn
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : isBn
                    ? 'পুরোনো শিক্ষার্থীর সম্মতি সংরক্ষণ করুন'
                    : 'Record Existing Trainee Agreement'}
              </button>
            </form>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder={
                  isBn
                    ? 'নাম, Student/App ID, Agreement কোড খুঁজুন...'
                    : 'Search name, ID, Agreement code...'
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <span className="text-xs text-slate-500 font-mono">
              Showing {filteredAgreements.length} of {agreements.length}
            </span>
          </div>

          {filteredAgreements.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              {isBn
                ? 'এখনো কোনো সম্মতিপত্র সংরক্ষিত হয়নি।'
                : 'No signed undertaking agreements recorded yet.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
              {filteredAgreements.map((agr) => (
                <div
                  key={agr.id}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-[#0B2447] dark:text-white">
                        {agr.studentName}
                      </span>
                      <span className="font-mono text-sky-700 dark:text-sky-400">
                        {agr.agreementCode}
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="font-mono text-slate-600 dark:text-slate-300">
                        {agr.studentIdCode || agr.applicationId || 'Trainee'}
                      </span>
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {agr.courseTitle || 'Course'}
                      {agr.batchCode ? ` (${agr.batchCode})` : ''} · Rules{' '}
                      <strong className="text-slate-700 dark:text-slate-200">
                        {agr.rulesVersion}
                      </strong>{' '}
                      · Accepted: <span className="font-mono">{agr.acceptedAt}</span> · Signed:{' '}
                      <span className="italic">{agr.digitalSignature}</span> ({agr.recordedBy})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void downloadAdmissionAgreementPdf({
                        agreementCode: agr.agreementCode,
                        studentName: agr.studentName,
                        applicationId: agr.applicationId,
                        studentIdCode: agr.studentIdCode,
                        phone: agr.phone,
                        courseTitle: agr.courseTitle,
                        batchCode: agr.batchCode,
                        rulesVersion: agr.rulesVersion,
                        acceptedAt: agr.acceptedAt,
                        digitalSignature: agr.digitalSignature,
                        recordedBy: agr.recordedBy,
                        rules: agr.rulesSnapshot,
                        undertakingText: agr.undertakingText,
                      }).catch(onError)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0B2447] hover:bg-sky-700 text-white rounded-lg cursor-pointer shrink-0 self-start sm:self-center"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isBn ? 'Agreement PDF' : 'Agreement PDF'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBVIEW 2: ADMIN 10 RULES EDITOR */}
      {subView === 'editor' && (
        <form onSubmit={handleSaveNewVersion} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Title (Bengali)</label>
              <input
                type="text"
                required
                value={draftTitleBn}
                onChange={(e) => setDraftTitleBn(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Title (English)</label>
              <input
                type="text"
                required
                value={draftTitleEn}
                onChange={(e) => setDraftTitleEn(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="space-y-3">
            {draftRules.map((rule, idx) => (
              <div
                key={rule.ruleNo}
                className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 space-y-2"
              >
                <div className="font-bold text-[#0B2447] dark:text-sky-300">
                  Rule #{idx + 1}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder={`Rule ${idx + 1} Title (Bengali)`}
                    value={rule.titleBn}
                    onChange={(e) =>
                      setDraftRules((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, titleBn: e.target.value } : item,
                        ),
                      )
                    }
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    required
                    placeholder={`Rule ${idx + 1} Title (English)`}
                    value={rule.titleEn}
                    onChange={(e) =>
                      setDraftRules((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, titleEn: e.target.value } : item,
                        ),
                      )
                    }
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <textarea
                    rows={2}
                    required
                    placeholder={`Rule ${idx + 1} Description (Bengali)`}
                    value={rule.textBn}
                    onChange={(e) =>
                      setDraftRules((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, textBn: e.target.value } : item,
                        ),
                      )
                    }
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <textarea
                    rows={2}
                    required
                    placeholder={`Rule ${idx + 1} Description (English)`}
                    value={rule.textEn}
                    onChange={(e) =>
                      setDraftRules((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, textEn: e.target.value } : item,
                        ),
                      )
                    }
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Undertaking Statement (Bengali)</label>
              <textarea
                rows={3}
                required
                value={draftUndertakingBn}
                onChange={(e) => setDraftUndertakingBn(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Undertaking Statement (English)</label>
              <textarea
                rows={3}
                required
                value={draftUndertakingEn}
                onChange={(e) => setDraftUndertakingEn(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <label className="block font-semibold mb-1">
                {isBn ? 'পরিবর্তনের কারণ / নোট (Version Note)' : 'Version Change Note'}
              </label>
              <input
                type="text"
                required
                placeholder={
                  isBn
                    ? 'উদাঃ ২০২৬ শিক্ষাবর্ষের উপস্থিতি ও ফি নিয়ম হালনাগাদ'
                    : 'e.g., Updated attendance and lab discipline wording'
                }
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <button
              type="submit"
              disabled={savingRules}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
            >
              {savingRules
                ? isBn
                  ? 'সংরক্ষণ হচ্ছে...'
                  : 'Publishing...'
                : isBn
                  ? 'নতুন ভার্সন প্রকাশ ও সংরক্ষণ করুন'
                  : 'Save & Publish New Version'}
            </button>
          </div>
        </form>
      )}

      {/* SUBVIEW 3: VERSION HISTORY */}
      {subView === 'versions' && (
        <div className="space-y-3 text-xs">
          {versions.map((ver) => {
            const expanded = expandedVersionId === ver.id;
            return (
              <div
                key={ver.id}
                className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-sm text-[#0B2447] dark:text-sky-300">
                      {ver.version}
                    </span>
                    {ver.isActive && (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isBn ? 'বর্তমান সক্রিয়' : 'Active'}
                      </span>
                    )}
                    <span className="text-slate-500">·</span>
                    <span className="font-mono text-slate-500">{ver.createdAt}</span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-600 dark:text-slate-300">
                      {ver.updatedBy}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpandedVersionId(expanded ? null : ver.id)}
                    className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {expanded
                      ? isBn
                        ? 'লুকান'
                        : 'Hide Rules'
                      : isBn
                        ? '১০টি নিয়ম দেখুন'
                        : 'View 10 Rules'}
                  </button>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{ver.changeNote}</p>
                {expanded && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-2">
                    {ver.rules.map((r) => (
                      <div key={r.ruleNo} className="text-[11px] text-slate-600 dark:text-slate-400">
                        <strong className="text-slate-800 dark:text-slate-200">
                          {r.ruleNo}. {r.titleBn}:
                        </strong>{' '}
                        {r.textBn}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
