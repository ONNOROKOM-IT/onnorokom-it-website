import { INSTITUTION_INFO } from '../data/onnorokomData';
import {
  DevFeatureRecord,
  DevTestRecord,
  DevTrackerSummary,
} from '../types/onnorokom';

export type TrackerReportType =
  | 'progress'
  | 'missing'
  | 'bugs'
  | 'testing'
  | 'pending_integration';

export interface GeneratedReportDocument {
  type: TrackerReportType;
  title: string;
  generatedAt: string;
  summaryLines: string[];
  sections: {
    heading: string;
    rows: {
      key: string;
      title: string;
      status: string;
      detail: string;
    }[];
  }[];
}

export function buildStructuredReport(
  type: TrackerReportType,
  features: DevFeatureRecord[],
  tests: DevTestRecord[],
  summary: DevTrackerSummary,
): GeneratedReportDocument {
  const generatedAt = new Date().toISOString().slice(0, 19).replace('T', ' ');

  if (type === 'progress') {
    return {
      type,
      title: 'ONNOROKOM IT — Overall Project Progress Report',
      generatedAt,
      summaryLines: [
        `Total Master Features: ${summary.totalFeatures}`,
        `Completed & Tested (Strict Completion): ${summary.completedAndTested} (${summary.overallCompletionPct}%)`,
        `Completed But Not Tested: ${summary.completedNotTested}`,
        `Built Coverage (Tested + Untested): ${summary.implementationCoveragePct}%`,
        `In Progress / Partial: ${summary.inProgress}`,
        `Pending Integration: ${summary.pendingIntegration}`,
        `Not Started: ${summary.notStarted}`,
        `Failed / Bugs: ${summary.failedOrBugs}`,
        `Blocked by Config: ${summary.blockedByConfig}`,
        `QA Tests: ${summary.testSummary.passed}/${summary.testSummary.totalTests} PASS, ${summary.testSummary.notTested} NOT TESTED, ${summary.testSummary.failed} FAIL, ${summary.testSummary.blocked} BLOCKED`,
      ],
      sections: [
        {
          heading: 'All Master Feature Status Breakdown',
          rows: features.map((f) => ({
            key: f.featureKey,
            title: `${f.titleEn} (${f.categoryEn})`,
            status: `${f.status} | QA: ${f.testingStatus}`,
            detail: f.nextSteps || f.description,
          })),
        },
      ],
    };
  }

  if (type === 'missing') {
    const missingItems = features.filter((f) =>
      ['NOT STARTED', 'IN PROGRESS', 'UI COMPLETED', 'BACKEND COMPLETED', 'DATABASE CONNECTED'].includes(
        f.status,
      ),
    );
    return {
      type,
      title: 'ONNOROKOM IT — Missing & Incomplete Features Report',
      generatedAt,
      summaryLines: [
        `Total Incomplete / Missing Features: ${missingItems.length} of ${summary.totalFeatures}`,
        `Not Started: ${summary.notStarted} | In Progress / Partial: ${summary.inProgress}`,
      ],
      sections: [
        {
          heading: 'Features Requiring Build Completion',
          rows: missingItems.map((f) => ({
            key: f.featureKey,
            title: `${f.titleEn} [${f.categoryEn}]`,
            status: f.status,
            detail: `Missing: ${f.missingFunctionality || 'Full module'} | Next: ${f.nextSteps}`,
          })),
        },
      ],
    };
  }

  if (type === 'bugs') {
    const bugFeatures = features.filter(
      (f) =>
        f.status === 'FAILED / BUG' ||
        f.testingStatus === 'FAIL' ||
        (f.knownBugs && !f.knownBugs.toLowerCase().startsWith('none')),
    );
    const failedTests = tests.filter((t) => t.status === 'FAIL');

    return {
      type,
      title: 'ONNOROKOM IT — Known Bugs, Gaps & Failed Tests Report',
      generatedAt,
      summaryLines: [
        `Features with Documented Bugs or Gaps: ${bugFeatures.length}`,
        `Failed QA Tests: ${failedTests.length}`,
      ],
      sections: [
        {
          heading: 'Documented Known Bugs & Security/Functional Gaps',
          rows: bugFeatures.map((f) => ({
            key: f.featureKey,
            title: f.titleEn,
            status: `${f.status} (QA: ${f.testingStatus})`,
            detail: `Bug/Gap: ${f.knownBugs} | Fix: ${f.nextSteps}`,
          })),
        },
        {
          heading: 'Failed QA Test Cases',
          rows: failedTests.map((t) => ({
            key: t.testKey,
            title: t.titleEn,
            status: t.status,
            detail: t.evidence || t.expectedResult,
          })),
        },
      ],
    };
  }

  if (type === 'testing') {
    return {
      type,
      title: 'ONNOROKOM IT — QA Testing Verification Report',
      generatedAt,
      summaryLines: [
        `Total QA Test Cases: ${summary.testSummary.totalTests}`,
        `PASS: ${summary.testSummary.passed} | NOT TESTED: ${summary.testSummary.notTested} | FAIL: ${summary.testSummary.failed} | BLOCKED: ${summary.testSummary.blocked}`,
        `Built Features Still Awaiting Verification (COMPLETED BUT NOT TESTED): ${summary.completedNotTested}`,
      ],
      sections: [
        {
          heading: 'All QA Test Cases & Recorded Evidence',
          rows: tests.map((t) => ({
            key: t.testKey,
            title: `${t.titleEn} (${t.category})`,
            status: `${t.status}${t.testedAt ? ` · ${t.testedAt}` : ''}`,
            detail: t.evidence || t.expectedResult,
          })),
        },
      ],
    };
  }

  // pending_integration
  const pendingItems = features.filter(
    (f) =>
      f.status === 'PENDING INTEGRATION' ||
      f.status === 'BLOCKED / CONFIGURATION REQUIRED' ||
      (f.requiredConfiguration && !f.requiredConfiguration.toLowerCase().startsWith('none')),
  );

  return {
    type,
    title: 'ONNOROKOM IT — Pending Integration & Configuration Report',
    generatedAt,
    summaryLines: [
      `Pending Integration Features: ${summary.pendingIntegration}`,
      `Blocked by Missing Config: ${summary.blockedByConfig}`,
      `GEMINI_API_KEY: ${summary.environmentChecks.geminiApiKeyConfigured ? 'Configured' : 'MISSING'}`,
      `SESSION_SECRET: ${summary.environmentChecks.sessionSecretConfigured ? 'Configured' : 'Using DB Fallback Pepper'}`,
      `Admin Initial Setup: ${summary.environmentChecks.adminSetupCompleted ? 'Completed' : 'REQUIRED'}`,
    ],
    sections: [
      {
        heading: 'External Integrations & Required Environment Configurations',
        rows: pendingItems.map((f) => ({
          key: f.featureKey,
          title: `${f.titleEn} [${f.categoryEn}]`,
          status: f.status,
          detail: `Required Config: ${f.requiredConfiguration} | API Status: ${f.apiIntegrationStatus} | Next: ${f.nextSteps}`,
        })),
      },
    ],
  };
}

function escapeCsvCell(val: string): string {
  const safe = String(val ?? '').replace(/"/g, '""');
  return `"${safe}"`;
}

export function exportChecklistAsCsv(
  features: DevFeatureRecord[],
  tests: DevTestRecord[],
): void {
  const header = [
    'Type',
    'Key',
    'Category (EN)',
    'Category (BN)',
    'Title (EN)',
    'Title (BN)',
    'Status',
    'Testing Status',
    'Critical',
    'Frontend Status',
    'Backend Status',
    'Database Status',
    'API Integration',
    'Permissions',
    'Test Results / Evidence',
    'Known Bugs',
    'Missing Functionality',
    'Dependencies',
    'Required Configuration',
    'Next Steps',
    'Dev Notes',
    'Last Updated',
  ];

  const rows: string[][] = [header];

  for (const f of features) {
    rows.push([
      'FEATURE',
      f.featureKey,
      f.categoryEn,
      f.categoryBn,
      f.titleEn,
      f.titleBn,
      f.status,
      f.testingStatus,
      f.isCritical ? 'YES' : 'NO',
      f.frontendStatus,
      f.backendStatus,
      f.databaseStatus,
      f.apiIntegrationStatus,
      f.permissionsStatus,
      f.testResults,
      f.knownBugs,
      f.missingFunctionality,
      f.dependencies,
      f.requiredConfiguration,
      f.nextSteps,
      f.devNotes,
      f.lastUpdated,
    ]);
  }

  for (const t of tests) {
    rows.push([
      'QA_TEST',
      t.testKey,
      t.category,
      t.category,
      t.titleEn,
      t.titleBn,
      t.status,
      t.status,
      'YES',
      '',
      '',
      '',
      '',
      '',
      t.evidence,
      '',
      t.expectedResult,
      t.linkedFeatureKeys.join(', '),
      '',
      '',
      `Tested by: ${t.testedBy}`,
      t.testedAt,
    ]);
  }

  const csvBody = '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ONNOROKOM-IT-Feature-QA-Checklist-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportChecklistPdf(
  report: GeneratedReportDocument,
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const margin = 14;
  const maxWidth = pageWidth - margin * 2;
  let y = 16;

  const ensureSpace = (needed: number) => {
    if (y + needed > 280) {
      doc.addPage();
      y = 16;
    }
  };

  // Header Band
  doc.setFillColor(11, 36, 71);
  doc.rect(margin, y - 4, maxWidth, 20, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(INSTITUTION_INFO.nameEn, margin + 4, y + 3);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(186, 230, 253);
  doc.text(`${report.title}  |  Generated: ${report.generatedAt}`, margin + 4, y + 10);
  y += 22;

  // Summary Block
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Executive Summary (Strict Database Facts)', margin, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  for (const line of report.summaryLines) {
    ensureSpace(6);
    const wrapped = doc.splitTextToSize(`• ${line}`, maxWidth - 4);
    doc.text(wrapped, margin + 2, y);
    y += wrapped.length * 4.2;
  }
  y += 4;

  // Sections
  for (const sec of report.sections) {
    ensureSpace(14);
    doc.setFillColor(224, 242, 254);
    doc.rect(margin, y - 3.5, maxWidth, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(11, 36, 71);
    doc.text(`${sec.heading} (${sec.rows.length})`, margin + 2, y + 1);
    y += 7;

    if (sec.rows.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text('No records match this section.', margin + 2, y);
      y += 6;
      continue;
    }

    for (const row of sec.rows) {
      const titleLines = doc.splitTextToSize(`[${row.key}] ${row.title} — ${row.status}`, maxWidth - 4);
      const detailLines = doc.splitTextToSize(row.detail || '', maxWidth - 6);
      const blockHeight = titleLines.length * 4 + detailLines.length * 3.8 + 3;
      ensureSpace(blockHeight + 2);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(11, 36, 71);
      doc.text(titleLines, margin + 2, y);
      y += titleLines.length * 4;

      if (row.detail) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.6);
        doc.setTextColor(71, 85, 105);
        doc.text(detailLines, margin + 4, y);
        y += detailLines.length * 3.8;
      }

      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + 0.5, pageWidth - margin, y + 0.5);
      y += 3;
    }
  }

  doc.save(`ONNOROKOM-IT-${report.type}-report-${new Date().toISOString().slice(0, 10)}.pdf`);
}
