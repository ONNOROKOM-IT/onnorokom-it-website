import { FileCheck2, ScrollText } from 'lucide-react';
import type { AdmissionRulesVersion, Language } from '../types/onnorokom';
import { OfficialLogoWatermark } from './OfficialLogoWatermark';

interface AdmissionRulesSectionProps {
  lang: Language;
  activeRules: AdmissionRulesVersion | null;
  accepted: boolean;
  onAcceptedChange: (val: boolean) => void;
  digitalSignature: string;
  onDigitalSignatureChange: (val: string) => void;
  applicantNameHint?: string;
}

export function AdmissionRulesSection({
  lang,
  activeRules,
  accepted,
  onAcceptedChange,
  digitalSignature,
  onDigitalSignatureChange,
  applicantNameHint,
}: AdmissionRulesSectionProps) {
  if (!activeRules) {
    return (
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-500">
        {lang === 'bn'
          ? 'ভর্তি নিয়মাবলি লোড হচ্ছে...'
          : 'Loading official admission rules...'}
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
      <OfficialLogoWatermark docKey="admissionAgreement" sizeVariant="document" />
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-start gap-3">
          <ScrollText className="w-5 h-5 text-[#0B2447] dark:text-sky-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0B2447] dark:text-white leading-snug">
              {lang === 'bn' ? activeRules.titleBn : activeRules.titleEn}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
              <span className="font-mono tabular-nums">
                {lang === 'bn' ? `ভার্সন ${activeRules.version}` : `Version ${activeRules.version}`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {lang === 'bn'
                  ? `মোট ${activeRules.rules.length}টি বাধ্যতামূলক নিয়ম`
                  : `${activeRules.rules.length} Official Rules`}
              </span>
              {activeRules.createdAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{activeRules.createdAt.slice(0, 10)}</span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 10 Official Admission Rules Grid */}
      <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
        {activeRules.rules.map((rule) => (
          <div
            key={rule.ruleNo}
            className="pb-3.5 border-b border-slate-100 dark:border-slate-800/80 space-y-1"
          >
            <div className="text-sm font-bold text-[#0B2447] dark:text-sky-300 flex items-baseline gap-2">
              <span className="font-mono text-xs text-sky-700 dark:text-sky-400 tabular-nums shrink-0">
                {String(rule.ruleNo).padStart(2, '0')}.
              </span>
              <span>{lang === 'bn' ? rule.titleBn : rule.titleEn}</span>
            </div>
            <p className="text-xs sm:text-[13px] leading-relaxed text-slate-600 dark:text-slate-300 pl-6">
              {lang === 'bn' ? rule.textBn : rule.textEn}
            </p>
          </div>
        ))}
      </div>

      {/* Undertaking & Mandatory Agreement Box */}
      <div className="relative z-10 bg-slate-50/90 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#0B2447] dark:text-sky-300">
            <FileCheck2 className="w-4 h-4 shrink-0" />
            <span>
              {lang === 'bn' ? 'অঙ্গীকারনামা (Undertaking Statement)' : 'Undertaking Agreement'}
            </span>
          </div>
          <p className="text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-200">
            {lang === 'bn' ? activeRules.undertakingBn : activeRules.undertakingEn}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              {lang === 'bn'
                ? 'ডিজিটাল স্বাক্ষর (প্রশিক্ষণার্থীর পূর্ণ নাম) *'
                : 'Digital Signature (Applicant Full Name) *'}
            </label>
            <input
              type="text"
              value={digitalSignature}
              onChange={(e) => onDigitalSignatureChange(e.target.value)}
              placeholder={
                applicantNameHint?.trim() ||
                (lang === 'bn' ? 'স্বাক্ষর হিসেবে পূর্ণ নাম লিখুন' : 'Type full name as signature')
              }
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            />
          </div>

          <label className="flex items-start gap-3 p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer min-h-[44px] hover:border-sky-600 transition-colors">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(e) => onAcceptedChange(e.target.checked)}
              className="mt-0.5 w-5 h-5 rounded border-slate-400 text-[#0B2447] focus:ring-sky-600 shrink-0 cursor-pointer"
            />
            <span className="text-xs sm:text-[13px] font-medium text-slate-800 dark:text-slate-100 leading-snug">
              {lang === 'bn'
                ? 'আমি উপরের ১০টি ভর্তি নিয়মাবলি ও অঙ্গীকারনামা সম্পূর্ণভাবে পড়েছি এবং ভর্তি সম্পন্ন করতে বাধ্যতামূলকভাবে সম্মত আছি। *'
                : 'I have read all 10 Admission Rules & Undertaking Agreement and unconditionally agree to comply with them. *'}
            </span>
          </label>
        </div>
      </div>
    </div>
  );
}
