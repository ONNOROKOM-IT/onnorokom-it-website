import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  History,
  Layers,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  buildStructuredReport,
  exportChecklistAsCsv,
  exportChecklistPdf,
  GeneratedReportDocument,
  TrackerReportType,
} from '../lib/devTrackerReports';
import { printTargetElement } from '../lib/printTarget';
import {
  DevFeatureRecord,
  DevFeatureStatus,
  DevTestRecord,
  DevTestStatus,
  DevTrackerHistoryEntry,
  DevTrackerSummary,
  FeatureAuditReport,
  Language,
  SavedAuditStatusCategory,
  SavedProjectAuditReport,
} from '../types/onnorokom';

interface DevTrackerDashboardProps {
  lang: Language;
  token: string;
}

type TrackerSubTab = 'checklist' | 'qa_tests' | 'history' | 'audit_report' | 'reports' | 'ai_dev';
type QuickFilterMode = 'all' | 'completed' | 'incomplete' | 'untested' | 'issues' | 'not_started';

const ALL_STATUSES: DevFeatureStatus[] = [
  'NOT STARTED',
  'IN PROGRESS',
  'UI COMPLETED',
  'BACKEND COMPLETED',
  'DATABASE CONNECTED',
  'PENDING INTEGRATION',
  'COMPLETED BUT NOT TESTED',
  'COMPLETED AND TESTED',
  'FAILED / BUG',
  'BLOCKED / CONFIGURATION REQUIRED',
];

function statusBadgeClass(status: DevFeatureStatus): string {
  switch (status) {
    case 'COMPLETED AND TESTED':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900';
    case 'COMPLETED BUT NOT TESTED':
      return 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900';
    case 'IN PROGRESS':
    case 'UI COMPLETED':
    case 'BACKEND COMPLETED':
    case 'DATABASE CONNECTED':
      return 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-900';
    case 'PENDING INTEGRATION':
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900';
    case 'FAILED / BUG':
      return 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900';
    case 'BLOCKED / CONFIGURATION REQUIRED':
      return 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-900';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

function testBadgeClass(status: DevTestStatus): string {
  switch (status) {
    case 'PASS':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900';
    case 'FAIL':
      return 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900';
    case 'BLOCKED':
      return 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-900';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

export function DevTrackerDashboard({ lang, token }: DevTrackerDashboardProps) {
  const [subTab, setSubTab] = useState<TrackerSubTab>('checklist');
  const [loading, setLoading] = useState(true);
  const [features, setFeatures] = useState<DevFeatureRecord[]>([]);
  const [tests, setTests] = useState<DevTestRecord[]>([]);
  const [summary, setSummary] = useState<DevTrackerSummary | null>(null);
  const [history, setHistory] = useState<DevTrackerHistoryEntry[]>([]);
  const [latestAudit, setLatestAudit] = useState<FeatureAuditReport | null>(null);
  const [savedAuditReport, setSavedAuditReport] = useState<SavedProjectAuditReport | null>(null);
  const [savingAuditReport, setSavingAuditReport] = useState(false);
  const [auditStatusFilter, setAuditStatusFilter] = useState<'all' | SavedAuditStatusCategory>('all');

  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [quickFilter, setQuickFilter] = useState<QuickFilterMode>('all');
  const [criticalOnly, setCriticalOnly] = useState(false);
  const [historySearch, setHistorySearch] = useState('');

  // Feature Inspector / Editor state
  const [selectedFeature, setSelectedFeature] = useState<DevFeatureRecord | null>(null);
  const [draftFeature, setDraftFeature] = useState<DevFeatureRecord | null>(null);
  const [changeSummary, setChangeSummary] = useState('');
  const [savingFeature, setSavingFeature] = useState(false);

  // Add Planned Feature Modal
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitleEn, setNewTitleEn] = useState('');
  const [newTitleBn, setNewTitleBn] = useState('');
  const [newCatEn, setNewCatEn] = useState('Future upgrade center');
  const [newDesc, setNewDesc] = useState('');
  const [newNextSteps, setNewNextSteps] = useState('');
  const [newAssignedTo, setNewAssignedTo] = useState('MUHAMMAD HIRA');
  const [newDevNotes, setNewDevNotes] = useState('');

  // QA Testing edits
  const [testDraftStatus, setTestDraftStatus] = useState<Record<string, DevTestStatus>>({});
  const [testDraftEvidence, setTestDraftEvidence] = useState<Record<string, string>>({});
  const [probeResult, setProbeResult] = useState<{
    probedAt: string;
    checks: { name: string; status: 'PASS' | 'FAIL' | 'WARN'; detail: string }[];
  } | null>(null);
  const [runningProbe, setRunningProbe] = useState(false);

  // Reports state
  const [activeReport, setActiveReport] = useState<GeneratedReportDocument | null>(null);
  const reportPrintRef = useRef<HTMLDivElement>(null);
  const auditPrintRef = useRef<HTMLDivElement>(null);

  // AI Development Assistant state
  const [runningAudit, setRunningAudit] = useState(false);
  const [runningContinue, setRunningContinue] = useState(false);
  const [continuePlan, setContinuePlan] = useState<{
    recommendedFeature: DevFeatureRecord | null;
    topQueue?: { featureKey: string; titleEn: string; status: string; isCritical: boolean }[];
    priorityReason: string;
    generatedPrompt: string;
    aiEnhanced: boolean;
  } | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const flash = (text: string) => {
    setErrMsg(null);
    setMsg(text);
    setTimeout(() => setMsg(null), 5000);
  };

  const applyPayload = (data: {
    features: DevFeatureRecord[];
    tests: DevTestRecord[];
    summary: DevTrackerSummary;
    history?: DevTrackerHistoryEntry[];
    latestAudit?: FeatureAuditReport | null;
    savedAuditReport?: SavedProjectAuditReport | null;
  }) => {
    setFeatures(data.features || []);
    setTests(data.tests || []);
    setSummary(data.summary || null);
    if (data.history !== undefined) setHistory(data.history || []);
    if (data.latestAudit !== undefined) setLatestAudit(data.latestAudit);
    if (data.savedAuditReport !== undefined) setSavedAuditReport(data.savedAuditReport);

    const statusMap: Record<string, DevTestStatus> = {};
    const evMap: Record<string, string> = {};
    for (const t of data.tests || []) {
      statusMap[t.testKey] = t.status;
      evMap[t.testKey] = t.evidence;
    }
    setTestDraftStatus(statusMap);
    setTestDraftEvidence(evMap);
  };

  const loadTracker = async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{
        features: DevFeatureRecord[];
        tests: DevTestRecord[];
        summary: DevTrackerSummary;
        history?: DevTrackerHistoryEntry[];
        latestAudit: FeatureAuditReport | null;
        savedAuditReport?: SavedProjectAuditReport | null;
      }>('/api/admin/dev-tracker', { token });
      applyPayload(data);
      if (!data.savedAuditReport) {
        try {
          const savedRes = await apiRequest<{ savedAuditReport: SavedProjectAuditReport }>(
            '/api/admin/dev-tracker/saved-report',
            { token },
          );
          setSavedAuditReport(savedRes.savedAuditReport);
        } catch {
          // Optional fallback handled via Refresh button
        }
      }
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to load development tracker.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTracker();
  }, [token]);

  const hasFeatureIssue = (f: DevFeatureRecord) =>
    f.status === 'FAILED / BUG' ||
    f.status === 'BLOCKED / CONFIGURATION REQUIRED' ||
    f.testingStatus === 'FAIL' ||
    (Boolean(f.knownBugs) && !f.knownBugs.toLowerCase().startsWith('none'));

  const filteredFeatures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return features.filter((f) => {
      if (filterCategory !== 'all' && f.categoryKey !== filterCategory) return false;
      if (filterStatus !== 'all' && f.status !== filterStatus) return false;
      if (criticalOnly && !f.isCritical) return false;

      if (quickFilter === 'completed' && f.status !== 'COMPLETED AND TESTED') return false;
      if (quickFilter === 'incomplete' && f.status === 'COMPLETED AND TESTED') return false;
      if (
        quickFilter === 'untested' &&
        f.testingStatus === 'PASS' &&
        f.status !== 'COMPLETED BUT NOT TESTED'
      ) {
        return false;
      }
      if (quickFilter === 'issues' && !hasFeatureIssue(f)) return false;
      if (quickFilter === 'not_started' && f.status !== 'NOT STARTED') return false;

      if (!q) return true;
      return (
        f.featureKey.toLowerCase().includes(q) ||
        f.titleEn.toLowerCase().includes(q) ||
        f.titleBn.toLowerCase().includes(q) ||
        f.categoryEn.toLowerCase().includes(q) ||
        f.categoryBn.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        (f.assignedTo || '').toLowerCase().includes(q)
      );
    });
  }, [features, searchQuery, filterCategory, filterStatus, quickFilter, criticalOnly]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (h) =>
        h.featureKey.toLowerCase().includes(q) ||
        h.featureTitle.toLowerCase().includes(q) ||
        h.changeSummary.toLowerCase().includes(q) ||
        h.responsiblePerson.toLowerCase().includes(q) ||
        h.changedBy.toLowerCase().includes(q),
    );
  }, [history, historySearch]);

  const openInspector = (feature: DevFeatureRecord) => {
    setSelectedFeature(feature);
    setDraftFeature({ ...feature });
    setChangeSummary('');
    setErrMsg(null);
  };

  const handleSaveFeature = async (e: FormEvent) => {
    e.preventDefault();
    if (!draftFeature) return;
    setSavingFeature(true);
    setErrMsg(null);
    try {
      const res = await apiRequest<{
        features: DevFeatureRecord[];
        tests: DevTestRecord[];
        summary: DevTrackerSummary;
        history?: DevTrackerHistoryEntry[];
        latestAudit?: FeatureAuditReport | null;
        savedAuditReport?: SavedProjectAuditReport | null;
      }>(`/api/admin/dev-tracker/features/${draftFeature.featureKey}`, {
        method: 'PUT',
        token,
        body: { ...draftFeature, changeSummary },
      });
      applyPayload(res);
      const updated = res.features.find((f) => f.featureKey === draftFeature.featureKey) || null;
      setSelectedFeature(updated);
      setDraftFeature(updated ? { ...updated } : null);
      setChangeSummary('');
      flash(
        lang === 'bn'
          ? `ফিচার "${draftFeature.titleEn}" আপডেট ও ইতিহাসসহ সংরক্ষিত হয়েছে।`
          : `Saved updates & change history for "${draftFeature.titleEn}".`,
      );
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Update rejected.');
    } finally {
      setSavingFeature(false);
    }
  };

  const handleAddFeature = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    try {
      const res = await apiRequest<{
        features: DevFeatureRecord[];
        tests: DevTestRecord[];
        summary: DevTrackerSummary;
        history?: DevTrackerHistoryEntry[];
        savedAuditReport?: SavedProjectAuditReport | null;
      }>('/api/admin/dev-tracker/features', {
        method: 'POST',
        token,
        body: {
          titleEn: newTitleEn,
          titleBn: newTitleBn || newTitleEn,
          categoryEn: newCatEn,
          categoryBn: newCatEn,
          description: newDesc,
          nextSteps: newNextSteps,
          assignedTo: newAssignedTo || 'MUHAMMAD HIRA',
          devNotes: newDevNotes,
          status: 'NOT STARTED',
        },
      });
      applyPayload(res);
      setNewTitleEn('');
      setNewTitleBn('');
      setNewDesc('');
      setNewNextSteps('');
      setNewDevNotes('');
      setShowAddForm(false);
      flash(
        lang === 'bn'
          ? 'নতুন ফিচার যুক্ত হয়েছে এবং ট্র্যাকার ও শতাংশ স্বয়ংক্রিয়ভাবে আপডেট হয়েছে।'
          : 'New feature added — Tracker counts, percentages & audit snapshot auto-updated.',
      );
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not add feature.');
    }
  };

  const handleSaveTest = async (testKey: string) => {
    setErrMsg(null);
    try {
      const res = await apiRequest<{
        features: DevFeatureRecord[];
        tests: DevTestRecord[];
        summary: DevTrackerSummary;
        history?: DevTrackerHistoryEntry[];
        savedAuditReport?: SavedProjectAuditReport | null;
      }>(`/api/admin/dev-tracker/tests/${testKey}`, {
        method: 'PUT',
        token,
        body: {
          status: testDraftStatus[testKey],
          evidence: testDraftEvidence[testKey],
        },
      });
      applyPayload(res);
      flash(`QA Test ${testKey} saved (${testDraftStatus[testKey]}).`);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not update QA test.');
    }
  };

  const handleRunLiveAudit = async () => {
    setRunningAudit(true);
    setErrMsg(null);
    try {
      const res = await apiRequest<{
        audit: FeatureAuditReport;
        features: DevFeatureRecord[];
        tests: DevTestRecord[];
        summary: DevTrackerSummary;
        history?: DevTrackerHistoryEntry[];
        savedAuditReport?: SavedProjectAuditReport | null;
      }>('/api/admin/dev-tracker/audit', {
        method: 'POST',
        token,
      });
      applyPayload({ ...res, latestAudit: res.audit });
      flash(
        `Live Feature Audit complete: ${res.audit.findings.length} finding(s) logged from real DB & environment state.`,
      );
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Feature Audit failed.');
    } finally {
      setRunningAudit(false);
    }
  };

  const handleContinueDevelopment = async (focusKey?: string) => {
    setRunningContinue(true);
    setErrMsg(null);
    try {
      const res = await apiRequest<{
        plan: typeof continuePlan;
      }>('/api/admin/dev-tracker/continue-prompt', {
        method: 'POST',
        token,
        body: focusKey ? { focusKey } : {},
      });
      setContinuePlan(res.plan);
      setSubTab('ai_dev');
      flash('Next priority development prompt generated.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not generate prompt.');
    } finally {
      setRunningContinue(false);
    }
  };

  const handleGenerateReport = (type: TrackerReportType) => {
    if (!summary) return;
    const doc = buildStructuredReport(type, features, tests, summary);
    setActiveReport(doc);
    setSubTab('reports');
  };

  const handleSaveAuditSnapshot = async () => {
    setSavingAuditReport(true);
    setErrMsg(null);
    try {
      const res = await apiRequest<{
        audit: FeatureAuditReport;
        savedAuditReport: SavedProjectAuditReport;
        features: DevFeatureRecord[];
        tests: DevTestRecord[];
        summary: DevTrackerSummary;
      }>('/api/admin/dev-tracker/saved-report', {
        method: 'POST',
        token,
      });
      applyPayload({ ...res, latestAudit: res.audit, savedAuditReport: res.savedAuditReport });
      setSubTab('audit_report');
      flash('Saved latest 15-point Project Audit Report snapshot to SQLite database.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not save project audit report.');
    } finally {
      setSavingAuditReport(false);
    }
  };

  const handleSafePdfDownload = async (doc: GeneratedReportDocument) => {
    setErrMsg(null);
    try {
      await exportChecklistPdf(doc);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'PDF export failed.');
    }
  };

  if (loading && !summary) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500">
        {lang === 'bn'
          ? 'অন্যরকম আইটি ডেভেলপমেন্ট ট্র্যাকার ও অডিট ডেটা লোড হচ্ছে...'
          : 'Loading ONNOROKOM IT Development Status & Master Checklist...'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
            {lang === 'bn'
              ? 'সুপার অ্যাডমিন কোয়ালিটি অ্যাসিউরেন্স ও ডেভেলপমেন্ট কমান্ড'
              : 'Super Admin Quality Assurance & Development Command'}
          </div>
          <h2 className="text-xl font-bold text-[#0B2447] dark:text-white mt-0.5">
            {lang === 'bn'
              ? 'ডেভেলপমেন্ট স্ট্যাটাস ও মাস্টার ফিচার ট্র্যাকার'
              : 'Development Status & Feature Tracker'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'bn'
              ? 'সম্পূর্ণ মাস্টার তালিকার ওপর ভিত্তি করে শতভাগ সত্য ও ডাটাবেস-ভিত্তিক অগ্রগতি, QA টেস্ট এবং অডিট।'
              : 'Honest database-backed progress across the entire master list — zero fake percentages or unverified pass flags.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={runningAudit}
            onClick={handleRunLiveAudit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{runningAudit ? 'Auditing...' : 'Feature Audit'}</span>
          </button>
          <button
            type="button"
            disabled={runningContinue}
            onClick={() => handleContinueDevelopment()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0B2447] hover:bg-sky-800 text-white rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{runningContinue ? 'Analyzing...' : 'Continue Development'}</span>
          </button>
          <button
            type="button"
            onClick={loadTracker}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {msg && (
        <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs sm:text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {errMsg && (
        <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs sm:text-sm text-rose-800 dark:text-rose-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errMsg}</span>
        </div>
      )}

      {/* Honest KPI Dashboard */}
      {summary && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              {
                label: lang === 'bn' ? 'মোট মাস্টার ফিচার' : 'Total Planned Features',
                val: summary.totalFeatures,
                tone: 'text-[#0B2447] dark:text-white',
                filter: 'all' as QuickFilterMode,
              },
              {
                label: lang === 'bn' ? 'সম্পন্ন ও পরীক্ষিত' : 'Completed & Tested',
                val: summary.completedAndTested,
                tone: 'text-emerald-700 dark:text-emerald-400',
                filter: 'completed' as QuickFilterMode,
              },
              {
                label: lang === 'bn' ? 'অসম্পূর্ণ ফিচার' : 'Incomplete Features',
                val: summary.incompleteCount,
                tone: 'text-indigo-700 dark:text-indigo-400',
                filter: 'incomplete' as QuickFilterMode,
              },
              {
                label: lang === 'bn' ? 'পরীক্ষা হয়নি (Untested)' : 'Not Tested Features',
                val: summary.untestedCount,
                tone: 'text-sky-700 dark:text-sky-400',
                filter: 'untested' as QuickFilterMode,
              },
              {
                label: lang === 'bn' ? 'সমস্যা / বাগ রয়েছে' : 'Issues / Bugs / Blocked',
                val: summary.issueCount,
                tone: 'text-rose-700 dark:text-rose-400',
                filter: 'issues' as QuickFilterMode,
              },
              {
                label: lang === 'bn' ? 'সম্পন্ন (পরীক্ষা বাকি)' : 'Completed (Not Tested)',
                val: summary.completedNotTested,
                tone: 'text-sky-700 dark:text-sky-400',
                filter: 'untested' as QuickFilterMode,
              },
              {
                label: lang === 'bn' ? 'কাজ চলমান' : 'In Progress / Partial',
                val: summary.inProgress,
                tone: 'text-indigo-700 dark:text-indigo-400',
                filter: 'incomplete' as QuickFilterMode,
              },
              {
                label: lang === 'bn' ? 'শুরু হয়নি' : 'Not Started',
                val: summary.notStarted,
                tone: 'text-slate-600 dark:text-slate-300',
                filter: 'not_started' as QuickFilterMode,
              },
              {
                label: lang === 'bn' ? 'QA টেস্ট পাস' : 'QA Tests Passed',
                val: `${summary.testSummary.passed}/${summary.testSummary.totalTests}`,
                tone: 'text-emerald-700 dark:text-emerald-400',
                filter: null,
              },
              {
                label: lang === 'bn' ? 'সত্যিকারের সম্পন্ন %' : 'Strict Verified %',
                val: `${summary.overallCompletionPct}%`,
                tone: 'text-[#0B2447] dark:text-sky-300',
                filter: null,
              },
            ].map((card) => (
              <button
                key={card.label}
                type="button"
                onClick={() => {
                  if (card.filter) {
                    setQuickFilter(card.filter);
                    setFilterStatus('all');
                    setSubTab('checklist');
                  } else {
                    setSubTab('qa_tests');
                  }
                }}
                className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-500 rounded-xl text-left transition-colors cursor-pointer"
              >
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {card.label}
                </div>
                <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${card.tone}`}>
                  {card.val}
                </div>
              </button>
            ))}
          </div>

          {/* 4-Layer Completion Progress & Recommended Next Task */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#0B2447] dark:text-white">
                  {lang === 'bn'
                    ? `প্রকল্পের মোট অগ্রগতি (${summary.completedAndTested}/${summary.totalFeatures} পরীক্ষিত = ${summary.overallCompletionPct}% · তৈরি কভারেজ ${summary.implementationCoveragePct}%)`
                    : `Master Platform Progress (${summary.completedAndTested}/${summary.totalFeatures} Verified = ${summary.overallCompletionPct}% · ${summary.implementationCoveragePct}% Built Coverage)`}
                </span>
                <span className="text-amber-700 dark:text-amber-400 font-semibold font-mono text-[11px]">
                  UNPUBLISHED
                </span>
              </div>
              <div className="w-full h-3.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                <div
                  style={{ width: `${(summary.completedAndTested / Math.max(1, summary.totalFeatures)) * 100}%` }}
                  className="bg-emerald-600 h-full"
                  title={`Completed & Tested: ${summary.completedAndTested}`}
                />
                <div
                  style={{ width: `${(summary.completedNotTested / Math.max(1, summary.totalFeatures)) * 100}%` }}
                  className="bg-sky-500 h-full"
                  title={`Completed But Not Tested: ${summary.completedNotTested}`}
                />
                <div
                  style={{ width: `${(summary.inProgress / Math.max(1, summary.totalFeatures)) * 100}%` }}
                  className="bg-indigo-500 h-full"
                  title={`In Progress / Partial: ${summary.inProgress}`}
                />
                <div
                  style={{ width: `${(summary.pendingIntegration / Math.max(1, summary.totalFeatures)) * 100}%` }}
                  className="bg-amber-500 h-full"
                  title={`Pending Integration: ${summary.pendingIntegration}`}
                />
                <div
                  style={{ width: `${((summary.blockedByConfig + summary.failedOrBugs) / Math.max(1, summary.totalFeatures)) * 100}%` }}
                  className="bg-rose-500 h-full"
                  title={`Blocked / Bugs: ${summary.blockedByConfig + summary.failedOrBugs}`}
                />
              </div>
              <div className="flex flex-wrap gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                  Tested ({summary.completedAndTested})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-sky-500" />
                  Untested Complete ({summary.completedNotTested})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-indigo-500" />
                  In Progress ({summary.inProgress})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                  Pending Integration ({summary.pendingIntegration})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
                  Blocked/Bugs ({summary.blockedByConfig + summary.failedOrBugs})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 dark:bg-slate-700" />
                  Not Started ({summary.notStarted})
                </span>
              </div>

              {/* UI / Backend / DB / QA Layer Completion */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                {[
                  { label: 'UI / Frontend', pct: summary.uiCompletionPct },
                  { label: 'Backend / API', pct: summary.backendCompletionPct },
                  { label: 'Database', pct: summary.databaseCompletionPct },
                  { label: 'QA Testing', pct: summary.testingCompletionPct },
                ].map((layer) => (
                  <div
                    key={layer.label}
                    className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                  >
                    <div className="text-slate-500">{layer.label}</div>
                    <div className="font-mono font-bold text-sm text-[#0B2447] dark:text-sky-300">
                      {layer.pct}%
                    </div>
                  </div>
                ))}
              </div>

              {/* Live Environment Readiness */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2 text-[11px]">
                {[
                  { label: 'SQLite WAL DB', ok: summary.environmentChecks.sqliteWalActive },
                  { label: 'Admin Account Configured', ok: summary.environmentChecks.adminSetupCompleted },
                  { label: 'Photo Storage Ready', ok: summary.environmentChecks.photoStorageReady },
                  { label: 'GEMINI_API_KEY', ok: summary.environmentChecks.geminiApiKeyConfigured },
                  { label: 'SESSION_SECRET Env', ok: summary.environmentChecks.sessionSecretConfigured },
                ].map((env) => (
                  <span
                    key={env.label}
                    className={`px-2 py-0.5 rounded border font-medium ${
                      env.ok
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900'
                        : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900'
                    }`}
                  >
                    {env.ok ? '✓' : '!'} {env.label}
                  </span>
                ))}
              </div>
            </div>

            {/* Priority Next Task Card */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border-2 border-[#0B2447] dark:border-sky-700 rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                  {lang === 'bn' ? 'পরবর্তী অগ্রাধিকার কাজ (Next Task)' : 'Recommended Next Priority Task'}
                </div>
                {summary.recommendedNextFeature ? (
                  <>
                    <div className="text-sm font-bold text-[#0B2447] dark:text-white">
                      {lang === 'bn'
                        ? summary.recommendedNextFeature.titleBn
                        : summary.recommendedNextFeature.titleEn}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-mono text-slate-500">
                        #{summary.recommendedNextFeature.featureKey}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${statusBadgeClass(
                          summary.recommendedNextFeature.status,
                        )}`}
                      >
                        {summary.recommendedNextFeature.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {summary.recommendedNextFeature.nextSteps}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400">
                    All tracked features are verified COMPLETED AND TESTED.
                  </p>
                )}
              </div>

              {summary.recommendedNextFeature && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      const found = features.find(
                        (f) => f.featureKey === summary.recommendedNextFeature?.featureKey,
                      );
                      if (found) {
                        setSubTab('checklist');
                        openInspector(found);
                      }
                    }}
                    className="px-3 py-1.5 text-xs font-semibold bg-[#0B2447] hover:bg-sky-700 text-white rounded-lg cursor-pointer"
                  >
                    {lang === 'bn' ? 'বিস্তারিত দেখুন ও এডিট' : 'Inspect & Edit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleContinueDevelopment(summary.recommendedNextFeature?.featureKey)}
                    className="px-3 py-1.5 text-xs font-semibold border border-sky-600 text-sky-700 dark:text-sky-300 rounded-lg hover:bg-sky-50 dark:hover:bg-sky-950/30 cursor-pointer"
                  >
                    {lang === 'bn' ? 'পরবর্তী প্রম্পট তৈরি' : 'Generate Next Prompt'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tracker Sub-Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          {
            id: 'checklist' as TrackerSubTab,
            label:
              lang === 'bn'
                ? `মাস্টার ফিচার তালিকা (${features.length})`
                : `Master Feature Checklist (${features.length})`,
            icon: Layers,
          },
          {
            id: 'qa_tests' as TrackerSubTab,
            label:
              lang === 'bn'
                ? `QA টেস্টিং (${tests.length})`
                : `QA Testing Checklist (${tests.length})`,
            icon: FlaskConical,
          },
          {
            id: 'history' as TrackerSubTab,
            label:
              lang === 'bn'
                ? `পরিবর্তন ইতিহাস (${history.length})`
                : `Change History (${history.length})`,
            icon: History,
          },
          {
            id: 'audit_report' as TrackerSubTab,
            label:
              lang === 'bn' ? 'সংরক্ষিত পূর্ণ অডিট রিপোর্ট' : 'Saved Full Audit Report',
            icon: ShieldAlert,
          },
          {
            id: 'reports' as TrackerSubTab,
            label:
              lang === 'bn' ? 'রিপোর্ট ও এক্সপোর্ট (PDF/CSV)' : 'Reports & Export (PDF / CSV / Print)',
            icon: FileText,
          },
          {
            id: 'ai_dev' as TrackerSubTab,
            label:
              lang === 'bn' ? 'অডিট ও ডেভেলপমেন্ট অ্যাসিস্ট্যান্ট' : 'Feature Audit & Dev Assistant',
            icon: Bot,
          },
        ].map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg cursor-pointer transition-colors ${
                active
                  ? 'bg-[#0B2447] text-white dark:bg-sky-600'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* ---------------- SUB-TAB 1: MASTER FEATURE CHECKLIST + INSPECTOR ---------------- */}
      {subTab === 'checklist' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            {/* Quick Answer Preset Filters */}
            <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              {(
                [
                  {
                    id: 'all' as QuickFilterMode,
                    label: lang === 'bn' ? `সব ফিচার (${features.length})` : `All (${features.length})`,
                  },
                  {
                    id: 'completed' as QuickFilterMode,
                    label:
                      lang === 'bn'
                        ? `১. সম্পন্ন ও পরীক্ষিত (${summary?.completedAndTested ?? 0})`
                        : `1. Completed (${summary?.completedAndTested ?? 0})`,
                  },
                  {
                    id: 'incomplete' as QuickFilterMode,
                    label:
                      lang === 'bn'
                        ? `২. অসম্পূর্ণ (${summary?.incompleteCount ?? 0})`
                        : `2. Incomplete (${summary?.incompleteCount ?? 0})`,
                  },
                  {
                    id: 'untested' as QuickFilterMode,
                    label:
                      lang === 'bn'
                        ? `৩. পরীক্ষা হয়নি (${summary?.untestedCount ?? 0})`
                        : `3. Not Tested (${summary?.untestedCount ?? 0})`,
                  },
                  {
                    id: 'issues' as QuickFilterMode,
                    label:
                      lang === 'bn'
                        ? `৪. সমস্যা রয়েছে (${summary?.issueCount ?? 0})`
                        : `4. Has Issues (${summary?.issueCount ?? 0})`,
                  },
                  {
                    id: 'not_started' as QuickFilterMode,
                    label:
                      lang === 'bn'
                        ? `৫. শুরু হয়নি (${summary?.notStarted ?? 0})`
                        : `5. Not Started (${summary?.notStarted ?? 0})`,
                  },
                ]
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setQuickFilter(preset.id);
                    setFilterStatus('all');
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                    quickFilter === preset.id
                      ? 'bg-[#0B2447] text-white border-[#0B2447] dark:bg-sky-600 dark:border-sky-600'
                      : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-sky-500'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative min-w-[210px] flex-1 max-w-xs">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder={
                      lang === 'bn'
                        ? 'ফিচার, কী, ক্যাটাগরি বা দায়িত্বপ্রাপ্ত ব্যক্তি খুঁজুন...'
                        : 'Search feature, key, category, assignee...'
                    }
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 max-w-[230px]"
                >
                  <option value="all">All Categories ({summary?.categoryStats.length || 0})</option>
                  {summary?.categoryStats.map((cat) => (
                    <option key={cat.categoryKey} value={cat.categoryKey}>
                      {cat.categoryEn}
                    </option>
                  ))}
                </select>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="all">All Statuses</option>
                  {ALL_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={criticalOnly}
                    onChange={(e) => setCriticalOnly(e.target.checked)}
                  />
                  <span>Critical Only</span>
                </label>
              </div>
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0B2447] text-white rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'নতুন ফিচার যুক্ত করুন' : 'Add Feature'}</span>
              </button>
            </div>

            {showAddForm && (
              <form
                onSubmit={handleAddFeature}
                className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"
              >
                <input
                  required
                  placeholder="Feature Title (English) *"
                  value={newTitleEn}
                  onChange={(e) => setNewTitleEn(e.target.value)}
                  className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <input
                  placeholder="ফিচারের নাম (বাংলা)"
                  value={newTitleBn}
                  onChange={(e) => setNewTitleBn(e.target.value)}
                  className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <input
                  placeholder="Category (e.g., Future upgrade center)"
                  value={newCatEn}
                  onChange={(e) => setNewCatEn(e.target.value)}
                  className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <input
                  placeholder="Responsible Person (e.g., MUHAMMAD HIRA)"
                  value={newAssignedTo}
                  onChange={(e) => setNewAssignedTo(e.target.value)}
                  className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <input
                  placeholder="Next Steps / পরবর্তী করণীয়"
                  value={newNextSteps}
                  onChange={(e) => setNewNextSteps(e.target.value)}
                  className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <input
                  placeholder="Initial Comment / Note (মন্তব্য)"
                  value={newDevNotes}
                  onChange={(e) => setNewDevNotes(e.target.value)}
                  className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <textarea
                  required
                  rows={2}
                  placeholder="Feature Description & Expected Behavior *"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="sm:col-span-2 px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">
                    নতুন ফিচার যুক্ত করলে ট্র্যাকারের মোট সংখ্যা, শতাংশ ও অডিট রিপোর্ট স্বয়ংক্রিয়ভাবে আপডেট হবে।
                  </span>
                  <div className="flex gap-2">
                    <button type="submit" className="px-4 py-1.5 bg-sky-600 text-white rounded cursor-pointer">
                      Save Planned Feature
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddForm(false)}
                      className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Master Checklist Table */}
            <div
              className={`${
                selectedFeature ? 'lg:col-span-7' : 'lg:col-span-12'
              } bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden`}
            >
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredFeatures.length === 0 ? (
                  <p className="p-6 text-xs text-slate-500 text-center">
                    No features match your current filter.
                  </p>
                ) : (
                  filteredFeatures.map((f) => {
                    const isSelected = selectedFeature?.featureKey === f.featureKey;
                    const featureHasIssue = hasFeatureIssue(f);
                    return (
                      <div
                        key={f.featureKey}
                        onClick={() => openInspector(f)}
                        className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-sky-50/70 dark:bg-sky-950/30 border-l-4 border-l-sky-600'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span className="font-mono font-semibold text-sky-700 dark:text-sky-400">
                              {lang === 'bn' ? f.categoryBn : f.categoryEn}
                            </span>
                            {f.isCritical && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white dark:bg-slate-700 text-[10px] font-semibold">
                                CRITICAL
                              </span>
                            )}
                            {featureHasIssue && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900 text-[10px] font-semibold">
                                ISSUE / GAP
                              </span>
                            )}
                            <span className="font-mono text-[10px]">#{f.featureKey}</span>
                            {f.assignedTo && (
                              <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                                <UserCheck className="w-3 h-3" />
                                {f.assignedTo}
                              </span>
                            )}
                          </div>
                          <div className="font-bold text-sm text-[#0B2447] dark:text-white">
                            {lang === 'bn' ? f.titleBn : f.titleEn}
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                            {lang === 'bn' ? f.titleEn : f.description}
                          </div>
                        </div>

                        <div className="flex flex-wrap sm:flex-col items-start sm:items-end gap-1.5 shrink-0">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${statusBadgeClass(
                              f.status,
                            )}`}
                          >
                            {f.status}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-mono rounded border ${testBadgeClass(
                              f.testingStatus,
                            )}`}
                          >
                            QA: {f.testingStatus}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Feature Inspector & Editor Panel */}
            {selectedFeature && draftFeature && (
              <form
                onSubmit={handleSaveFeature}
                className="lg:col-span-5 bg-white dark:bg-slate-900 border-2 border-sky-600 rounded-xl p-5 space-y-3.5 text-xs sticky top-4 max-h-[82vh] overflow-y-auto"
              >
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="font-mono text-[11px] text-sky-700 dark:text-sky-400">
                      {draftFeature.featureKey} · {draftFeature.categoryEn}
                    </div>
                    <h3 className="text-sm font-bold text-[#0B2447] dark:text-white mt-0.5">
                      {draftFeature.titleEn}
                    </h3>
                    <div className="text-[11px] text-slate-500">{draftFeature.titleBn}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedFeature(null)}
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {draftFeature.status === 'COMPLETED AND TESTED' &&
                  (draftFeature.testingStatus !== 'PASS' ||
                    draftFeature.testResults.trim().length < 8) && (
                    <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-300 text-[11px] flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        সতর্কতা: বাস্তবে পরীক্ষা (Testing Status = PASS এবং কমপক্ষে ৮ অক্ষরের টেস্ট প্রমাণ) ছাড়া ফিচারটি COMPLETED AND TESTED হিসেবে সেভ হবে না।
                      </span>
                    </div>
                  )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold mb-1">Feature Status</label>
                    <select
                      value={draftFeature.status}
                      onChange={(e) =>
                        setDraftFeature({
                          ...draftFeature,
                          status: e.target.value as DevFeatureStatus,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {ALL_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Testing Status</label>
                    <select
                      value={draftFeature.testingStatus}
                      onChange={(e) =>
                        setDraftFeature({
                          ...draftFeature,
                          testingStatus: e.target.value as DevTestStatus,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {(['PASS', 'FAIL', 'NOT TESTED', 'BLOCKED'] as DevTestStatus[]).map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      দায়িত্বপ্রাপ্ত ব্যক্তি (Responsible Person)
                    </label>
                    <input
                      type="text"
                      value={draftFeature.assignedTo || ''}
                      onChange={(e) =>
                        setDraftFeature({ ...draftFeature, assignedTo: e.target.value })
                      }
                      placeholder="MUHAMMAD HIRA"
                      className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      পরিবর্তনের বিবরণ (Change Summary)
                    </label>
                    <input
                      type="text"
                      value={changeSummary}
                      onChange={(e) => setChangeSummary(e.target.value)}
                      placeholder="Status/fix note for Change History..."
                      className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>

                {(
                  [
                    ['মন্তব্য (Comments / Audit Notes)', 'devNotes'],
                    ['সমস্যা (Known Bugs / Issues)', 'knownBugs'],
                    ['সমস্যার সমাধান (Resolution Notes)', 'resolutionNotes'],
                    ['পরবর্তী করণীয় (Next Steps)', 'nextSteps'],
                    ['টেস্টের প্রমাণ (Test Results / Evidence)', 'testResults'],
                    ['Description', 'description'],
                    ['Expected Functionality', 'expectedFunctionality'],
                    ['Frontend / UI Status', 'frontendStatus'],
                    ['Backend / API Status', 'backendStatus'],
                    ['Database Status', 'databaseStatus'],
                    ['API / Integration Status', 'apiIntegrationStatus'],
                    ['Permissions / RBAC Status', 'permissionsStatus'],
                    ['Missing Functionality', 'missingFunctionality'],
                    ['Dependencies', 'dependencies'],
                    ['Required Configuration', 'requiredConfiguration'],
                  ] as const
                ).map(([label, field]) => (
                  <div key={field}>
                    <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {label}
                    </label>
                    <textarea
                      rows={2}
                      value={draftFeature[field] || ''}
                      onChange={(e) =>
                        setDraftFeature({ ...draftFeature, [field]: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                ))}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                  <span>
                    Updated: {draftFeature.lastUpdated || 'N/A'}
                    {draftFeature.updatedBy ? ` by ${draftFeature.updatedBy}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleContinueDevelopment(draftFeature.featureKey)}
                    className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400 font-semibold hover:underline cursor-pointer"
                  >
                    <Wrench className="w-3 h-3" />
                    <span>Generate Build Prompt</span>
                  </button>
                </div>

                <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="submit"
                    disabled={savingFeature}
                    className="flex-1 py-2 font-semibold bg-[#0B2447] hover:bg-sky-700 text-white rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    {savingFeature ? 'Saving...' : 'Save Changes & Log History'}
                  </button>
                </div>

                {/* Per-Feature Change History Timeline */}
                {(() => {
                  const featureLogs = history.filter(
                    (h) => h.featureKey === draftFeature.featureKey,
                  );
                  if (featureLogs.length === 0) return null;
                  return (
                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="font-bold text-[11px] text-[#0B2447] dark:text-sky-300">
                        এই ফিচারের পরিবর্তন ইতিহাস ({featureLogs.length})
                      </div>
                      <div className="space-y-1.5 max-h-48 overflow-y-auto">
                        {featureLogs.map((log) => (
                          <div
                            key={log.id}
                            className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-slate-500">
                              <span>{log.changedAt}</span>
                              <span>{log.responsiblePerson}</span>
                            </div>
                            <div className="font-semibold text-slate-800 dark:text-slate-200">
                              {log.oldStatus} → {log.newStatus}
                            </div>
                            <div className="text-slate-600 dark:text-slate-400">
                              {log.changeSummary}
                            </div>
                            {log.resolutionNote && (
                              <div className="text-emerald-700 dark:text-emerald-400">
                                সমাধান: {log.resolutionNote}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </form>
            )}
          </div>
        </div>
      )}

      {/* ---------------- SUB-TAB 2: QA TESTING CHECKLIST ---------------- */}
      {subTab === 'qa_tests' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0B2447] dark:text-white">
                  QA Verification Checklist ({tests.length} Master Test Cases)
                </h3>
                <p className="text-xs text-slate-500">
                  Record honest PASS / FAIL / NOT TESTED / BLOCKED outcomes with test evidence. Passing or failing requires written evidence.
                </p>
              </div>
              <button
                type="button"
                disabled={runningProbe}
                onClick={async () => {
                  setRunningProbe(true);
                  try {
                    const res = await apiRequest<{
                      probe: NonNullable<typeof probeResult>;
                    }>('/api/admin/dev-tracker/live-probe', { method: 'POST', token });
                    setProbeResult(res.probe);
                    flash('Live server & DB integrity probe completed.');
                  } catch (err) {
                    setErrMsg(err instanceof Error ? err.message : 'Probe failed.');
                  } finally {
                    setRunningProbe(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0B2447] hover:bg-sky-700 text-white rounded-lg cursor-pointer disabled:opacity-50"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>{runningProbe ? 'Probing Server...' : 'Run Live Server & DB Probe'}</span>
              </button>
            </div>

            {probeResult && (
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <div className="font-bold text-[#0B2447] dark:text-white">
                  Live Verification Probe ({probeResult.probedAt})
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {probeResult.checks.map((c) => (
                    <div
                      key={c.name}
                      className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-start justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold">{c.name}</div>
                        <div className="text-[11px] text-slate-500">{c.detail}</div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold shrink-0 ${
                          c.status === 'PASS'
                            ? 'bg-emerald-50 text-emerald-700'
                            : c.status === 'FAIL'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {tests.map((t) => (
                <div key={t.testKey} className="py-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-sky-700 dark:text-sky-400 mr-2">
                        {t.testKey}
                      </span>
                      <span className="font-bold text-sm text-[#0B2447] dark:text-white">
                        {lang === 'bn' ? t.titleBn : t.titleEn}
                      </span>
                      <span className="ml-2 text-[11px] text-slate-500">[{t.category}]</span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded border font-semibold ${testBadgeClass(
                        t.status,
                      )}`}
                    >
                      {t.status}
                    </span>
                  </div>

                  <p className="text-slate-600 dark:text-slate-400">
                    <strong>Expected:</strong> {t.expectedResult}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <select
                      value={testDraftStatus[t.testKey] || t.status}
                      onChange={(e) =>
                        setTestDraftStatus((p) => ({
                          ...p,
                          [t.testKey]: e.target.value as DevTestStatus,
                        }))
                      }
                      className="sm:col-span-2 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium"
                    >
                      {(['PASS', 'FAIL', 'NOT TESTED', 'BLOCKED'] as DevTestStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Test evidence / verification notes..."
                      value={testDraftEvidence[t.testKey] ?? ''}
                      onChange={(e) =>
                        setTestDraftEvidence((p) => ({ ...p, [t.testKey]: e.target.value }))
                      }
                      className="sm:col-span-8 px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveTest(t.testKey)}
                      className="sm:col-span-2 py-1.5 px-3 bg-[#0B2447] hover:bg-sky-700 text-white font-semibold rounded cursor-pointer"
                    >
                      Save Test
                    </button>
                  </div>

                  {(t.testedBy || t.testedAt) && (
                    <div className="text-[11px] text-slate-400 font-mono">
                      Last recorded by {t.testedBy || 'QA'} on {t.testedAt || 'N/A'} · Linked features:{' '}
                      {t.linkedFeatureKeys.join(', ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ---------------- SUB-TAB 3: REPORTS & EXPORTS ---------------- */}
      {subTab === 'reports' && summary && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 no-print">
            <div>
              <h3 className="text-base font-bold text-[#0B2447] dark:text-white">
                Progress Report Generation & Export Center
              </h3>
              <p className="text-xs text-slate-500">
                Every report calculates directly from SQLite feature statuses and QA test results—never fabricated data.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleGenerateReport('progress')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0B2447] text-white rounded-lg cursor-pointer"
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Generate Progress Report</span>
              </button>
              <button
                type="button"
                onClick={() => handleGenerateReport('missing')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-sky-600 text-white rounded-lg cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Generate Missing Features Report</span>
              </button>
              <button
                type="button"
                onClick={() => handleGenerateReport('bugs')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-rose-700 text-white rounded-lg cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Generate Bug Report</span>
              </button>
              <button
                type="button"
                onClick={() => handleGenerateReport('testing')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-lg cursor-pointer"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>Generate Testing Report</span>
              </button>
              <button
                type="button"
                onClick={() => handleGenerateReport('pending_integration')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-amber-700 text-white rounded-lg cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Generate Pending Integration Report</span>
              </button>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  void handleSafePdfDownload(
                    activeReport || buildStructuredReport('progress', features, tests, summary),
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#0B2447] text-[#0B2447] dark:text-sky-300 dark:border-sky-600 rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Checklist as PDF</span>
              </button>
              <button
                type="button"
                onClick={() => exportChecklistAsCsv(features, tests)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-emerald-600 text-emerald-700 dark:text-emerald-300 rounded-lg cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Export Checklist as CSV</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!activeReport) {
                    setActiveReport(buildStructuredReport('progress', features, tests, summary));
                    setTimeout(() => printTargetElement(reportPrintRef.current), 150);
                  } else {
                    printTargetElement(reportPrintRef.current);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Report</span>
              </button>
            </div>
          </div>

          {activeReport && (
            <div ref={reportPrintRef} className="print-area bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h4 className="text-lg font-bold text-[#0B2447] dark:text-white">
                    {activeReport.title}
                  </h4>
                  <p className="text-xs text-slate-500 font-mono">
                    Generated: {activeReport.generatedAt} · অন্যরকম আইটি কম্পিউটার ট্রেনিং সেন্টার
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSafePdfDownload(activeReport)}
                  className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0B2447] text-white rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download This Report (PDF)</span>
                </button>
              </div>

              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
                {activeReport.summaryLines.map((line) => (
                  <div key={line} className="font-medium text-slate-800 dark:text-slate-200">
                    • {line}
                  </div>
                ))}
              </div>

              {activeReport.sections.map((sec) => (
                <div key={sec.heading} className="space-y-2">
                  <h5 className="text-sm font-bold text-[#0B2447] dark:text-sky-300">
                    {sec.heading} ({sec.rows.length})
                  </h5>
                  {sec.rows.length === 0 ? (
                    <p className="text-xs text-slate-500">No items in this section.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                      {sec.rows.map((r) => (
                        <div key={r.key} className="p-3 text-xs space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 dark:text-white">
                              [{r.key}] {r.title}
                            </span>
                            <span className="font-mono font-semibold text-sky-700 dark:text-sky-400">
                              {r.status}
                            </span>
                          </div>
                          {r.detail && (
                            <p className="text-slate-600 dark:text-slate-400">{r.detail}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ---------------- SUB-TAB 4: AI DEVELOPMENT ASSISTANT & FEATURE AUDIT ---------------- */}
      {subTab === 'ai_dev' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Feature Audit Panel */}
          <div className="lg:col-span-6 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#0B2447] dark:text-white">
                  Live Feature Audit Engine
                </h3>
                <p className="text-xs text-slate-500">
                  Scans actual SQLite tables, secret configuration, fee math integrity, and QA test mismatches.
                </p>
              </div>
              <button
                type="button"
                disabled={runningAudit}
                onClick={handleRunLiveAudit}
                className="px-3.5 py-2 text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
              >
                {runningAudit ? 'Scanning...' : 'Run Feature Audit'}
              </button>
            </div>

            {!latestAudit ? (
              <p className="text-xs text-slate-500 py-4">
                Click "Run Feature Audit" to execute a real database & configuration inspection.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="text-[11px] font-mono text-slate-500">
                  Last Audited: {latestAudit.auditedAt} · {latestAudit.findings.length} Finding(s)
                </div>

                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {latestAudit.findings.map((finding, idx) => (
                    <div
                      key={`${finding.title}-${idx}`}
                      className={`p-3 rounded-lg border text-xs space-y-1 ${
                        finding.severity === 'critical'
                          ? 'bg-rose-50/70 border-rose-200 dark:bg-rose-950/30 dark:border-rose-900'
                          : finding.severity === 'warning'
                            ? 'bg-amber-50/70 border-amber-200 dark:bg-amber-950/30 dark:border-amber-900'
                            : 'bg-slate-50 border-slate-200 dark:bg-slate-950 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span>{finding.title}</span>
                        <span className="uppercase text-[10px] font-mono">{finding.severity}</span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">{finding.detail}</p>
                      <p className="text-[11px] text-sky-800 dark:text-sky-400">
                        Action: {finding.recommendation}
                      </p>
                    </div>
                  ))}
                </div>

                {latestAudit.liveTableCounts && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="text-[11px] font-semibold text-slate-500 mb-1.5">
                      Live SQLite Row Counts
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                      {Object.entries(latestAudit.liveTableCounts).map(([tbl, cnt]) => (
                        <span
                          key={tbl}
                          className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                        >
                          {tbl}: {cnt}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Continue Development AI Assistant Panel */}
          <div className="lg:col-span-6 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#0B2447] dark:text-white">
                  Continue Development Assistant
                </h3>
                <p className="text-xs text-slate-500">
                  Analyzes bugs, dependencies & unfinished features to produce a safe incremental development prompt.
                </p>
              </div>
              <button
                type="button"
                disabled={runningContinue}
                onClick={() => handleContinueDevelopment()}
                className="px-3.5 py-2 text-xs font-semibold bg-[#0B2447] hover:bg-sky-700 text-white rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
              >
                {runningContinue ? 'Planning...' : 'Continue Development'}
              </button>
            </div>

            {!continuePlan ? (
              <p className="text-xs text-slate-500 py-4">
                Click "Continue Development" above (or click "Generate Build Prompt" inside any feature inspector) to synthesize the next development step.
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                {continuePlan.recommendedFeature && (
                  <div className="p-3 rounded-lg bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#0B2447] dark:text-white">
                        Next Recommended Target: {continuePlan.recommendedFeature.titleEn}
                      </span>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-sky-200">
                        {continuePlan.aiEnhanced ? 'Gemini Enhanced' : 'Deterministic Engine'}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300">{continuePlan.priorityReason}</p>
                  </div>
                )}

                {continuePlan.topQueue && continuePlan.topQueue.length > 0 && (
                  <div className="space-y-1">
                    <div className="font-semibold text-[11px] text-slate-500">
                      Top Priority Queue (Click to target):
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {continuePlan.topQueue.map((item) => (
                        <button
                          key={item.featureKey}
                          type="button"
                          onClick={() => handleContinueDevelopment(item.featureKey)}
                          className="px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {item.titleEn} ({item.status})
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Generated Incremental Prompt</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(continuePlan.generatedPrompt);
                        setCopiedPrompt(true);
                        setTimeout(() => setCopiedPrompt(false), 2500);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 text-white rounded cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedPrompt ? 'Copied!' : 'Copy Prompt'}</span>
                    </button>
                  </div>
                  <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 text-[11px] whitespace-pre-wrap break-words font-mono max-h-80 overflow-y-auto overflow-x-auto border border-slate-800 max-w-full">
                    {continuePlan.generatedPrompt}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- SUB-TAB 5: CHANGE HISTORY LOG ---------------- */}
      {subTab === 'history' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#0B2447] dark:text-white">
                {lang === 'bn'
                  ? 'স্ট্যাটাস পরিবর্তন, সমস্যা, সমাধান ও দায়িত্বপ্রাপ্ত ব্যক্তির ইতিহাস'
                  : 'Feature Status, Issue, Resolution & Ownership Change History'}
              </h3>
              <p className="text-xs text-slate-500">
                প্রতিটি স্ট্যাটাস পরিবর্তন, মন্তব্য, সমস্যা ও সমাধানের তারিখ ও দায়িত্বপ্রাপ্ত ব্যক্তির রেকর্ড এখানে সংরক্ষিত থাকে।
              </p>
            </div>
            <div className="relative min-w-[220px] max-w-xs w-full sm:w-auto">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search history..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              No change history records match your filter.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
              {filteredHistory.map((h) => (
                <div key={h.id} className="p-4 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {h.changedAt}
                      </span>
                      <span className="font-bold text-[#0B2447] dark:text-white">
                        {h.featureTitle}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        #{h.featureKey}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                      <span className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                        {h.oldStatus} → {h.newStatus}
                      </span>
                    </div>
                  </div>

                  <p className="text-slate-700 dark:text-slate-300 font-medium">
                    {h.changeSummary}
                  </p>

                  <div className="flex flex-wrap gap-4 text-[11px] text-slate-500">
                    <span>
                      দায়িত্বপ্রাপ্ত: <strong className="text-slate-700 dark:text-slate-300">{h.responsiblePerson}</strong>
                    </span>
                    <span>
                      আপডেট করেছেন: <strong className="text-slate-700 dark:text-slate-300">{h.changedBy}</strong>
                    </span>
                  </div>

                  {h.commentNote && (
                    <div className="text-[11px] text-slate-600 dark:text-slate-400">
                      মন্তব্য: {h.commentNote}
                    </div>
                  )}
                  {h.issueNote && !h.issueNote.toLowerCase().startsWith('none') && (
                    <div className="text-[11px] text-rose-700 dark:text-rose-400">
                      সমস্যা: {h.issueNote}
                    </div>
                  )}
                  {h.resolutionNote && (
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                      সমাধান: {h.resolutionNote}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ---------------- SUB-TAB 6: SAVED FULL PROJECT AUDIT REPORT ---------------- */}
      {subTab === 'audit_report' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3 no-print">
            <div>
              <h3 className="text-base font-bold text-[#0B2447] dark:text-white">
                ONNOROKOM IT — Saved Full Audit Report & Master Checklist
              </h3>
              <p className="text-xs text-slate-500">
                Persisted in SQLite (cms_settings: saved_project_audit_report). Auto-updates whenever features or QA tests change.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={savingAuditReport}
                onClick={handleSaveAuditSnapshot}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white rounded-lg cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${savingAuditReport ? 'animate-spin' : ''}`} />
                <span>{savingAuditReport ? 'Refreshing...' : 'Refresh & Save Audit Snapshot'}</span>
              </button>
              <button
                type="button"
                onClick={() => printTargetElement(auditPrintRef.current)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Audit Report</span>
              </button>
            </div>
          </div>

          {!savedAuditReport ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-3">
              <span>No saved audit snapshot loaded yet. Click "Refresh & Save Audit Snapshot" to generate and save it.</span>
              <button
                type="button"
                onClick={handleSaveAuditSnapshot}
                className="px-3 py-1.5 bg-[#0B2447] text-white rounded-lg cursor-pointer"
              >
                Generate & Save Snapshot
              </button>
            </div>
          ) : (
            <div ref={auditPrintRef} className="print-area space-y-5">
              {/* Executive Audit Banner */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      Snapshot {savedAuditReport.reportVersion} · Saved {savedAuditReport.generatedAt} by {savedAuditReport.generatedBy}
                    </div>
                    <h4 className="text-lg font-bold text-[#0B2447] dark:text-white mt-0.5">
                      Strict Actual Completion: {savedAuditReport.overallActualCompletionPct}% ({savedAuditReport.completedAndTestedCount}/{savedAuditReport.totalMasterFeatures} Tested) · {savedAuditReport.builtIncludingUntestedPct}% Built ({savedAuditReport.builtIncludingUntestedCount}/{savedAuditReport.totalMasterFeatures})
                    </h4>
                  </div>
                  <span className="px-2.5 py-1 text-[11px] font-bold rounded border bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900">
                    PUBLISH STATUS: {savedAuditReport.publishedStatus}
                  </span>
                </div>

                {savedAuditReport.layerBreakdown && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <div className="text-[11px] text-slate-500">UI / Frontend Complete</div>
                      <div className="font-mono font-bold text-base text-[#0B2447] dark:text-sky-300">
                        {savedAuditReport.layerBreakdown.uiCompletionPct}%
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <div className="text-[11px] text-slate-500">Backend / API Complete</div>
                      <div className="font-mono font-bold text-base text-[#0B2447] dark:text-sky-300">
                        {savedAuditReport.layerBreakdown.backendCompletionPct}%
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <div className="text-[11px] text-slate-500">Database Connected</div>
                      <div className="font-mono font-bold text-base text-[#0B2447] dark:text-sky-300">
                        {savedAuditReport.layerBreakdown.databaseCompletionPct}%
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <div className="text-[11px] text-slate-500">QA Testing Verified</div>
                      <div className="font-mono font-bold text-base text-emerald-700 dark:text-emerald-400">
                        {savedAuditReport.layerBreakdown.testingCompletionPct}%
                      </div>
                    </div>
                  </div>
                )}

                {/* 10-Category Status Breakdown */}
                <div>
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                    10-Category Honest Checklist Breakdown ({savedAuditReport.totalMasterFeatures} Master Features)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {(Object.entries(savedAuditReport.statusCounts10) as [SavedAuditStatusCategory, number][]).map(
                      ([cat, cnt]) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setAuditStatusFilter((prev) => (prev === cat ? 'all' : cat))}
                          className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                            auditStatusFilter === cat
                              ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/40'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950'
                          }`}
                        >
                          <div className="text-[10px] font-semibold text-slate-500 truncate" title={cat}>
                            {cat}
                          </div>
                          <div className="text-base font-bold font-mono text-[#0B2447] dark:text-white mt-0.5">
                            {cnt}
                          </div>
                        </button>
                      ),
                    )}
                  </div>
                </div>
              </div>

              {/* 15 Explicit Audit Answers */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h4 className="text-sm font-bold text-[#0B2447] dark:text-white">
                  Complete 15-Point Honest Audit Findings
                </h4>
                <div className="space-y-3">
                  {savedAuditReport.sections15.map((sec) => (
                    <div
                      key={sec.number}
                      className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950 space-y-1.5 text-xs"
                    >
                      <div className="font-bold text-[#0B2447] dark:text-sky-300">
                        {sec.number}. {sec.title}
                      </div>
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        Verdict: {sec.verdict}
                      </div>
                      <ul className="list-disc pl-5 space-y-1 text-slate-600 dark:text-slate-400">
                        {sec.details.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>

              {/* Errors & Warnings Diagnosis */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h4 className="text-sm font-bold text-[#0B2447] dark:text-white">
                  Build, Runtime & Code Errors / Warnings Status
                </h4>
                <div className="space-y-2">
                  {savedAuditReport.errorsAndWarnings.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          [{item.source}] {item.title}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                            item.status === 'FIXED'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : item.status === 'EXPECTED_ENV'
                                ? 'bg-slate-100 text-slate-700 border border-slate-300'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400">Cause: {item.explanation}</p>
                      <p className="text-sky-800 dark:text-sky-400 font-medium">Resolution: {item.resolution}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Next 5 Tasks & Manual Testing List */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                  <h4 className="text-sm font-bold text-[#0B2447] dark:text-white">
                    Next 5 Development Tasks (Prioritized)
                  </h4>
                  <div className="space-y-2.5 text-xs">
                    {savedAuditReport.next5Tasks.map((t) => (
                      <div key={t.priority} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                        <div className="font-bold text-slate-900 dark:text-white">
                          #{t.priority}. {t.title} <span className="font-mono text-[10px] text-slate-400">({t.featureKey})</span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400">{t.reason}</p>
                        <p className="text-sky-700 dark:text-sky-400 font-medium">Action: {t.nextAction}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                  <h4 className="text-sm font-bold text-[#0B2447] dark:text-white">
                    Features Pending Manual User / QA Testing ({savedAuditReport.manualTestItems.length})
                  </h4>
                  <div className="space-y-2 text-xs">
                    {savedAuditReport.manualTestItems.map((mt) => (
                      <div key={mt.testKey} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-0.5">
                        <div className="font-bold text-slate-900 dark:text-white">
                          [{mt.testKey}] {mt.title}
                        </div>
                        <div className="text-[11px] text-slate-500">{mt.category}</div>
                        <p className="text-slate-600 dark:text-slate-400">{mt.steps}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Complete 57-Feature 10-Status Audit Table */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#0B2447] dark:text-white">
                    Master Feature Checklist Classification (10 Audit Statuses)
                  </h4>
                  {auditStatusFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setAuditStatusFilter('all')}
                      className="text-xs text-sky-600 hover:underline cursor-pointer"
                    >
                      Clear Filter ({auditStatusFilter})
                    </button>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                        <th className="py-2 pr-3">Feature</th>
                        <th className="py-2 pr-3">Category</th>
                        <th className="py-2 pr-3">10-Status Audit</th>
                        <th className="py-2 pr-3">QA Test</th>
                        <th className="py-2">Known Gaps / Bugs</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {savedAuditReport.checklistItems
                        .filter((item) => auditStatusFilter === 'all' || item.auditStatus10 === auditStatusFilter)
                        .map((item) => (
                          <tr key={item.featureKey}>
                            <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white">
                              {item.titleEn}
                              <div className="text-[10px] font-mono text-slate-400">{item.featureKey}</div>
                            </td>
                            <td className="py-2 pr-3 text-slate-600 dark:text-slate-400">{item.categoryEn}</td>
                            <td className="py-2 pr-3 font-mono text-[11px] font-bold text-sky-700 dark:text-sky-400">
                              {item.auditStatus10}
                            </td>
                            <td className="py-2 pr-3 font-mono text-[11px]">{item.testingStatus}</td>
                            <td className="py-2 text-slate-600 dark:text-slate-400">
                              {item.knownBugs && !item.knownBugs.toLowerCase().startsWith('none')
                                ? `Bug: ${item.knownBugs}`
                                : item.missingFunctionality || 'None'}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
