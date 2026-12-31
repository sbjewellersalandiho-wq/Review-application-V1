'use client';

import { useMemo, useState } from 'react';
import { Check, Copy, Download, Eye, Code2, Table2 } from 'lucide-react';
import {
  generateCodeGs,
  generateIndexHtml,
  generateSheetFormulas,
} from '@/lib/apps-script-templates';
import { buildReviewsCsv, buildStaffSummaryCsv } from '@/lib/scoring';
import type { ReviewEntry, TrackerConfig, TrackerSummary } from '@/lib/types';

type KitSubTab = 'formulas' | 'codegs' | 'indexhtml' | 'preview';

interface ScriptKitViewProps {
  config: TrackerConfig;
  staffList: string[];
  reviews: ReviewEntry[];
  summary: TrackerSummary;
  onUpdateConfig: (patch: Partial<TrackerConfig>) => void;
  onToast: (msg: string) => void;
}

export function ScriptKitView({
  config,
  staffList,
  reviews,
  summary,
  onUpdateConfig,
  onToast,
}: ScriptKitViewProps) {
  const [subTab, setSubTab] = useState<KitSubTab>('formulas');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const formulas = useMemo(
    () => generateSheetFormulas(config, staffList),
    [config, staffList]
  );
  const codeGs = useMemo(
    () => generateCodeGs(config, staffList),
    [config, staffList]
  );
  const indexHtml = useMemo(
    () => generateIndexHtml(config, staffList),
    [config, staffList]
  );

  async function copyText(key: string, text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onToast(`Copied ${label} to clipboard.`);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      onToast('Clipboard blocked by browser — select text and press Ctrl+C.');
    }
  }

  function downloadFile(filename: string, content: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast(`Downloaded ${filename}.`);
  }

  const allFormulasText = [
    `=== ${config.storeName} — Google Sheets Exact Copy-Paste Formulas ===`,
    '',
    'SHEET 1: Rename tab to "Reviews"',
    'Paste Row 1 headers (A1:E1):',
    formulas.reviewsHeaders,
    '',
    'SHEET 2: Rename tab to "Staff_Summary"',
    `Cell ${formulas.configCellM.cell} (${formulas.configCellM.label}): ${formulas.configCellM.formula}`,
    `Cell ${formulas.configCellC.cell} (${formulas.configCellC.label}): ${formulas.configCellC.formula}`,
    '',
    'Paste Row 5 headers (A5:H5):',
    formulas.summaryHeaders,
    '',
    'Paste Staff Names into A6 onward:',
    formulas.staffSampleRows,
    '',
    'Paste Row 6 formulas (then drag B6:H6 down to row 35):',
    ...formulas.rowFormulas.map((f) => `${f.cell} (${f.label}): ${f.formula}`),
    '',
    'Rating of the Month dynamic banner cells:',
    ...formulas.winnerFormulas.map((f) => `${f.cell} (${f.label}): ${f.formula}`),
  ].join('\n');

  return (
    <div className="space-y-7">
      {/* Title */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1C1A17]">
            Copy-Paste Google Sheets &amp; Apps Script Kit
          </h1>
          <p className="text-sm text-[#6C655A] mt-1 max-w-2xl">
            Every formula, <span className="font-mono text-xs text-[#1C1A17]">Code.gs</span>, and{' '}
            <span className="font-mono text-xs text-[#1C1A17]">Index.html</span> is generated live
            for <strong className="text-[#1C1A17]">{config.storeName}</strong> with your{' '}
            {staffList.length} staff members and Bayesian weight{' '}
            <span className="font-mono text-xs text-[#1C1A17]">m={config.minWeightM}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadFile('Code.gs', codeGs, 'text/plain;charset=utf-8')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#D6D0C4] bg-white text-[#1C1A17] hover:bg-[#F5F2EC] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download size={13} />
            <span>Code.gs</span>
          </button>
          <button
            type="button"
            onClick={() => downloadFile('Index.html', indexHtml, 'text/html;charset=utf-8')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#D6D0C4] bg-white text-[#1C1A17] hover:bg-[#F5F2EC] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download size={13} />
            <span>Index.html</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadFile(
                'Reviews_Starter.csv',
                buildReviewsCsv(reviews),
                'text/csv;charset=utf-8'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#1C1A17] text-[#FAF9F6] hover:bg-[#312D27] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download size={13} />
            <span>Reviews CSV</span>
          </button>
        </div>
      </div>

      {/* Live Customizer Bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 py-5 border-y border-[#E7E3DA]">
        <div>
          <label
            htmlFor="kit-store-name"
            className="block text-xs font-semibold text-[#5C564B] mb-1.5"
          >
            Showroom / Brand Name
          </label>
          <input
            id="kit-store-name"
            type="text"
            value={config.storeName}
            onChange={(e) => onUpdateConfig({ storeName: e.target.value })}
            className="w-full h-10 px-3 rounded-lg bg-white border border-[#E7E3DA] text-sm text-[#1C1A17] focus:outline-none focus:border-[#9A7426]"
          />
        </div>
        <div>
          <label
            htmlFor="kit-branch-tag"
            className="block text-xs font-semibold text-[#5C564B] mb-1.5"
          >
            Branch / Counter Subtitle
          </label>
          <input
            id="kit-branch-tag"
            type="text"
            value={config.branchTag}
            onChange={(e) => onUpdateConfig({ branchTag: e.target.value })}
            className="w-full h-10 px-3 rounded-lg bg-white border border-[#E7E3DA] text-sm text-[#1C1A17] focus:outline-none focus:border-[#9A7426]"
          />
        </div>
        <div>
          <label
            htmlFor="kit-weight-m"
            className="block text-xs font-semibold text-[#5C564B] mb-1.5"
          >
            Weighted Formula Threshold (m)
          </label>
          <input
            id="kit-weight-m"
            type="number"
            min={1}
            max={50}
            value={config.minWeightM}
            onChange={(e) =>
              onUpdateConfig({
                minWeightM: Math.max(1, Math.min(50, Number(e.target.value) || 5)),
              })
            }
            className="w-full h-10 px-3 rounded-lg bg-white border border-[#E7E3DA] text-sm font-mono text-[#1C1A17] tabular-nums focus:outline-none focus:border-[#9A7426]"
          />
        </div>
      </div>

      {/* Sub-navigation Segmented Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#EFECE5]">
        {(
          [
            { id: 'formulas', label: 'Sheet Formulas', icon: Table2 },
            { id: 'codegs', label: 'Code.gs', icon: Code2 },
            { id: 'indexhtml', label: 'Index.html', icon: Code2 },
            { id: 'preview', label: 'Mobile Preview', icon: Eye },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-white text-[#1C1A17] shadow-sm'
                  : 'text-[#6C655A] hover:text-[#1C1A17]'
              }`}
            >
              <Icon size={13} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Exact Copy-Paste Sheet Formulas */}
      {subTab === 'formulas' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#6C655A]">
              Tip: Running <span className="font-mono text-[#1C1A17]">setupSheets()</span> inside
              Apps Script writes all of these formulas automatically in 1 click. Or paste them
              manually below.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    'Staff_Summary_Starter.csv',
                    buildStaffSummaryCsv(summary, config.minWeightM),
                    'text/csv;charset=utf-8'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D6D0C4] bg-white text-[#1C1A17] hover:bg-[#F5F2EC] cursor-pointer whitespace-nowrap"
              >
                <Download size={13} />
                <span>Summary CSV</span>
              </button>
              <button
                type="button"
                onClick={() => copyText('all-formulas', allFormulasText, 'all Sheet formulas')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1C1A17] text-[#FAF9F6] hover:bg-[#312D27] cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'all-formulas' ? <Check size={13} /> : <Copy size={13} />}
                <span>Copy All Formulas</span>
              </button>
            </div>
          </div>

          {/* Headers Table */}
          <div className="bg-white border border-[#E7E3DA] rounded-xl divide-y divide-[#EFECE5]">
            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#1C1A17]">
                  Sheet 1: Rename tab to &ldquo;Reviews&rdquo; (Paste into A1:E1)
                </div>
                <code className="block mt-2 text-xs font-mono text-[#1C1A17] bg-[#FAF9F6] px-3 py-2 rounded-lg border border-[#EFECE5] overflow-x-auto">
                  Date | Staff_Name | Customer_Name | Rating | Comment
                </code>
              </div>
              <button
                type="button"
                onClick={() => copyText('h1', formulas.reviewsHeaders, 'Sheet 1 headers')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E7E3DA] bg-white text-[#1C1A17] hover:bg-[#FAF9F6] cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                {copiedKey === 'h1' ? <Check size={13} /> : <Copy size={13} />}
                <span>Copy Row</span>
              </button>
            </div>

            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#1C1A17]">
                  Sheet 2: Rename tab to &ldquo;Staff_Summary&rdquo; (Paste into A5:H5)
                </div>
                <code className="block mt-2 text-xs font-mono text-[#1C1A17] bg-[#FAF9F6] px-3 py-2 rounded-lg border border-[#EFECE5] overflow-x-auto">
                  Staff_Name | Total_Reviews | Average_Rating | Current_Month_Reviews |
                  Current_Month_Avg | Weighted_Monthly_Score | Rank | Status
                </code>
              </div>
              <button
                type="button"
                onClick={() => copyText('h2', formulas.summaryHeaders, 'Sheet 2 headers')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E7E3DA] bg-white text-[#1C1A17] hover:bg-[#FAF9F6] cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                {copiedKey === 'h2' ? <Check size={13} /> : <Copy size={13} />}
                <span>Copy Row</span>
              </button>
            </div>
          </div>

          {/* Per-Cell Formulas */}
          <div className="bg-white border border-[#E7E3DA] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#FAF9F6] border-b border-[#E7E3DA] text-xs font-semibold text-[#1C1A17]">
              Staff_Summary Dynamic Formulas (Config + Row 6 — drag B6:H6 down)
            </div>
            <div className="divide-y divide-[#F0ECE3]">
              {[formulas.configCellM, formulas.configCellC, ...formulas.rowFormulas].map((item) => (
                <div
                  key={item.cell}
                  className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#7E5C1B]">{item.cell}</span>
                      <span aria-hidden="true" className="text-[#C7BFA9]">·</span>
                      <span className="font-semibold text-[#1C1A17]">{item.label}</span>
                    </div>
                    <code className="block font-mono text-[12px] text-[#1C1A17] bg-[#FAF9F6] px-3 py-2 rounded-md border border-[#EFECE5] overflow-x-auto whitespace-pre">
                      {item.formula}
                    </code>
                    <p className="text-[11px] text-[#7A7367]">{item.note}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(item.cell, item.formula, `cell ${item.cell} formula`)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E7E3DA] bg-white text-[#1C1A17] hover:bg-[#FAF9F6] cursor-pointer whitespace-nowrap shrink-0 self-start lg:self-center"
                  >
                    {copiedKey === item.cell ? <Check size={13} /> : <Copy size={13} />}
                    <span>Copy</span>
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Rating of the Month Dynamic Banner Formulas */}
          <div className="bg-white border border-[#E7E3DA] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#1C1A17] text-[#D4AF5A] text-xs font-semibold">
              Rating of the Month — Dynamic Auto-Winner Cells (Zero Manual Selection)
            </div>
            <div className="divide-y divide-[#F0ECE3]">
              {formulas.winnerFormulas.map((item) => (
                <div
                  key={item.cell}
                  className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#7E5C1B]">{item.cell}</span>
                      <span aria-hidden="true" className="text-[#C7BFA9]">·</span>
                      <span className="font-semibold text-[#1C1A17]">{item.label}</span>
                    </div>
                    <code className="block font-mono text-[12px] text-[#1C1A17] bg-[#FAF9F6] px-3 py-2 rounded-md border border-[#EFECE5] overflow-x-auto whitespace-pre">
                      {item.formula}
                    </code>
                    <p className="text-[11px] text-[#7A7367]">{item.note}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(item.cell, item.formula, `cell ${item.cell} formula`)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E7E3DA] bg-white text-[#1C1A17] hover:bg-[#FAF9F6] cursor-pointer whitespace-nowrap shrink-0 self-start lg:self-center"
                  >
                    {copiedKey === item.cell ? <Check size={13} /> : <Copy size={13} />}
                    <span>Copy</span>
                  </button>
                </div>
              ))}
            </div>
          </div>

          <ul className="space-y-1.5 text-xs text-[#5C564B] list-disc pl-5">
            {formulas.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Tab 2: Complete Code.gs */}
      {subTab === 'codegs' && (
        <div className="rounded-xl overflow-hidden border border-[#2D2A24] bg-[#1C1A17]">
          <div className="px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#D4CFC4]">
              <span className="font-mono font-semibold text-[#D4AF5A]">Code.gs</span>
              <span className="mx-2 text-[#6C655A]" aria-hidden="true">·</span>
              <span>doGet, doPost, LockService, CacheService, one-click setupSheets()</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => copyText('codegs', codeGs, 'Code.gs')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#D4AF5A] text-[#1C1A17] hover:bg-[#E1BF72] transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'codegs' ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedKey === 'codegs' ? 'Copied' : 'Copy Code.gs'}</span>
              </button>
              <button
                type="button"
                onClick={() => downloadFile('Code.gs', codeGs, 'text/plain;charset=utf-8')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-white/20 text-[#FAF9F6] hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download size={13} />
                <span>Download</span>
              </button>
            </div>
          </div>
          <pre className="p-5 overflow-x-auto max-h-[620px] text-[12px] leading-relaxed font-mono text-[#EAE5DA]">
            <code>{codeGs}</code>
          </pre>
        </div>
      )}

      {/* Tab 3: Complete Index.html */}
      {subTab === 'indexhtml' && (
        <div className="rounded-xl overflow-hidden border border-[#2D2A24] bg-[#1C1A17]">
          <div className="px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#D4CFC4]">
              <span className="font-mono font-semibold text-[#D4AF5A]">Index.html</span>
              <span className="mx-2 text-[#6C655A]" aria-hidden="true">·</span>
              <span>Fast zero-reload Web App UI (Quick Entry + Live Leaderboard)</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => copyText('indexhtml', indexHtml, 'Index.html')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#D4AF5A] text-[#1C1A17] hover:bg-[#E1BF72] transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'indexhtml' ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedKey === 'indexhtml' ? 'Copied' : 'Copy Index.html'}</span>
              </button>
              <button
                type="button"
                onClick={() => downloadFile('Index.html', indexHtml, 'text/html;charset=utf-8')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-white/20 text-[#FAF9F6] hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download size={13} />
                <span>Download</span>
              </button>
            </div>
          </div>
          <pre className="p-5 overflow-x-auto max-h-[620px] text-[12px] leading-relaxed font-mono text-[#EAE5DA]">
            <code>{indexHtml}</code>
          </pre>
        </div>
      )}

      {/* Tab 4: Live Preview of Standalone Apps Script Index.html */}
      {subTab === 'preview' && (
        <div className="space-y-4">
          <div className="text-xs text-[#6C655A]">
            This iframe renders the exact standalone <span className="font-mono text-[#1C1A17]">Index.html</span>{' '}
            file you will paste into Google Apps Script. After deployment it connects straight to
            your Google Sheet via <span className="font-mono text-[#1C1A17]">google.script.run</span>.
          </div>
          <div className="mx-auto max-w-[440px] rounded-2xl border border-[#D6D0C4] bg-white overflow-hidden shadow-sm">
            <iframe
              title="Apps Script Index.html Live Preview"
              srcDoc={indexHtml}
              sandbox="allow-scripts"
              className="w-full h-[680px] border-0"
            />
          </div>
        </div>
      )}
    </div>
  );
}
