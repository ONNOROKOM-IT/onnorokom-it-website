import { FormEvent, useEffect, useState } from 'react';
import { CheckCircle2, Download, FileCheck2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { downloadAdmissionAgreementPdf } from '../lib/credentialPdf';
import type {
  AdmissionAgreementRecord,
  AdmissionRulesVersion,
  Language,
} from '../types/onnorokom';
import { AdmissionRulesSection } from './AdmissionRulesSection';

interface TraineeAgreementPanelProps {
  lang: Language;
  token: string;
  studentName: string;
  onNotify: (msg: string) => void;
  onError: (err: unknown) => void;
}

export function TraineeAgreementPanel({
  lang,
  token,
  studentName,
  onNotify,
  onError,
}: TraineeAgreementPanelProps) {
  const isBn = lang === 'bn';
  const [loading, setLoading] = useState(true);
  const [activeRules, setActiveRules] = useState<AdmissionRulesVersion | null>(null);
  const [agreements, setAgreements] = useState<AdmissionAgreementRecord[]>([]);
  const [hasSignedActive, setHasSignedActive] = useState(false);

  const [accepted, setAccepted] = useState(false);
  const [signature, setSignature] = useState(studentName);
  const [submitting, setSubmitting] = useState(false);

  const loadMyAgreement = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        activeRules: AdmissionRulesVersion;
        agreements: AdmissionAgreementRecord[];
        hasSignedActiveVersion: boolean;
      }>('/api/portal/admission-agreement', { token });
      setActiveRules(res.activeRules);
      setAgreements(res.agreements || []);
      setHasSignedActive(Boolean(res.hasSignedActiveVersion));
    } catch (err) {
      onError(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMyAgreement();
  }, [token]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!accepted) {
      onError(
        new Error(
          isBn
            ? 'অনুগ্রহ করে সকল ১০টি নিয়মাবলি পড়ে সম্মতি বক্সে টিক দিন।'
            : 'Please read all 10 Admission Rules and check the agreement checkbox.',
        ),
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        agreement: AdmissionAgreementRecord;
        agreements: AdmissionAgreementRecord[];
      }>('/api/portal/admission-agreement', {
        method: 'POST',
        token,
        body: {
          rulesAccepted: true,
          digitalSignature: signature.trim() || studentName,
        },
      });
      setAgreements(res.agreements || []);
      setHasSignedActive(true);
      setAccepted(false);
      onNotify(
        isBn
          ? `আপনার ভর্তি নিয়মাবলি সম্মতি (${res.agreement.agreementCode}) সংরক্ষিত হয়েছে।`
          : `Saved your Undertaking Agreement (${res.agreement.agreementCode}).`,
      );
    } catch (err) {
      onError(err);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return null;
  }

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-sm text-[#0B2447] dark:text-white">
          <FileCheck2 className="w-4 h-4 text-sky-600 shrink-0" />
          <span>
            {isBn
              ? 'ভর্তির নিয়মাবলি ও অঙ্গীকারনামা (Undertaking Agreement)'
              : 'Admission Rules & Undertaking Agreement'}
          </span>
        </div>
        {hasSignedActive && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {isBn ? 'সম্মতি সংরক্ষিত' : 'Accepted & Archived'}
          </span>
        )}
      </div>

      {agreements.length > 0 && (
        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
          {agreements.map((agr) => (
            <div
              key={agr.id}
              className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-0.5">
                <div className="font-bold text-[#0B2447] dark:text-white">
                  {agr.agreementCode} · Rules {agr.rulesVersion}
                </div>
                <div className="text-slate-500 dark:text-slate-400">
                  Accepted: <span className="font-mono">{agr.acceptedAt}</span> · Digital Sign:{' '}
                  <span className="italic">{agr.digitalSignature}</span>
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer shrink-0 self-start sm:self-center"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isBn ? 'চুক্তিপত্র PDF ডাউনলোড' : 'Download Agreement PDF'}</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {!hasSignedActive && activeRules && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg p-3">
            {isBn
              ? `আপনার অ্যাকাউন্টে বর্তমান ভর্তি নিয়মাবলি (${activeRules.version})-এর ডিজিটাল সম্মতি এখনো সংরক্ষিত হয়নি। নিচের ১০টি নিয়ম পড়ে সম্মতি প্রদান করুন।`
              : `Your account does not yet have a signed Undertaking Agreement for Admission Rules ${activeRules.version}. Please review and accept below.`}
          </p>
          <AdmissionRulesSection
            lang={lang}
            activeRules={activeRules}
            accepted={accepted}
            onAcceptedChange={setAccepted}
            digitalSignature={signature}
            onDigitalSignatureChange={setSignature}
            applicantNameHint={studentName}
          />
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 text-xs font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer disabled:opacity-50"
          >
            {submitting
              ? isBn
                ? 'সংরক্ষণ হচ্ছে...'
                : 'Submitting...'
              : isBn
                ? 'সম্মতি সংরক্ষণ করুন'
                : 'Save Undertaking Agreement'}
          </button>
        </form>
      )}
    </div>
  );
}
