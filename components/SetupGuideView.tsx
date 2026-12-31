'use client';

import { useState } from 'react';
import { CheckCircle2, Circle, ExternalLink, Link2 } from 'lucide-react';
import type { TabId, TrackerConfig } from '@/lib/types';

interface SetupGuideViewProps {
  config: TrackerConfig;
  completedSteps: number[];
  onToggleStep: (stepIndex: number) => void;
  onUpdateConfig: (patch: Partial<TrackerConfig>) => void;
  onNavigate: (tab: TabId) => void;
  onToast: (msg: string) => void;
}

const STEPS = [
  {
    title: '01. Create a blank Google Sheet',
    detail:
      'Go to sheets.google.com and create a new spreadsheet named "SB Jewellers Baramatikar — Staff Review Tracker". Keep your Google account signed in.',
    tip: 'Lifetime free: Google Sheets stores up to 10 million cells per file with zero hosting fee.',
  },
  {
    title: '02. Open Apps Script Editor',
    detail:
      'In the top menu of your Google Sheet, click Extensions → Apps Script. A new browser tab will open with a default file named Code.gs.',
    tip: 'If you are logged into multiple Gmail accounts, open this in a single-account browser window to avoid permission prompts.',
  },
  {
    title: '03. Paste Code.gs',
    detail:
      'Delete the placeholder function inside Code.gs, open the "Script Kit" tab here, copy Code.gs, and paste it in. Press Ctrl+S (or Cmd+S) to save.',
    tip: 'You can edit DEFAULT_STAFF names directly inside Code.gs or add new rows anytime inside Staff_Summary Column A.',
  },
  {
    title: '04. Add Index.html',
    detail:
      'In the left sidebar of Apps Script, click the + button next to Files → HTML. Name it exactly "Index" (Google adds .html automatically). Paste the Index.html code from Script Kit and save.',
    tip: 'The filename must match Capital "I" ("Index") because Code.gs loads HtmlService.createHtmlOutputFromFile("Index").',
  },
  {
    title: '05. Run One-Click setupSheets()',
    detail:
      'At the top toolbar in Apps Script, pick "setupSheets" from the function dropdown and click Run. Grant permission when prompted (Review Permissions → Advanced → Go to project → Allow).',
    tip: 'This automatically creates "Reviews" and "Staff_Summary" with all headers, dynamic monthly formulas, weighted scores, and Rating of the Month banner.',
  },
  {
    title: '06. Deploy as a Fast Web App',
    detail:
      'Click Deploy → New deployment → gear icon → Web app. Set "Execute as" to Me, and MUST set "Who has access" to Anyone (NOT "Only myself"). Click Deploy, authorize, and copy the URL ending in /exec (not /dev).',
    tip: 'If "Who has access" is left on "Only myself", customer phones will fail to open the QR code. Paste your /exec URL below and click Test Live to confirm!',
  },
];

export function SetupGuideView({
  config,
  completedSteps,
  onToggleStep,
  onUpdateConfig,
  onNavigate,
  onToast,
}: SetupGuideViewProps) {
  const [urlDraft, setUrlDraft] = useState(config.webAppUrl);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const progressPct = Math.round((completedSteps.length / STEPS.length) * 100);

  function isValidExecUrl(val: string): boolean {
    return /^https:\/\/script\.google\.com\/(?:a\/[^/]+\/)?macros\/s\/[A-Za-z0-9_-]+\/exec$/i.test(
      val
    );
  }

  function saveWebhookUrl(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = urlDraft.trim();
    if (cleaned && !isValidExecUrl(cleaned)) {
      const msg = cleaned.includes('/dev')
        ? 'That is a /dev test link. Copy the deployed /exec URL from Deploy → New deployment → Web app.'
        : 'URL should start with https://script.google.com/macros/s/ and end with /exec';
      setTestResult({ ok: false, message: msg });
      onToast(msg);
      return;
    }
    onUpdateConfig({ webAppUrl: cleaned });
    setTestResult(null);
    onToast(cleaned ? 'Live Google Sheet sync URL saved.' : 'Disconnected external Web App URL.');
  }

  async function handleTestConnection() {
    const cleaned = urlDraft.trim();
    if (!cleaned) {
      setTestResult({ ok: false, message: 'Paste your /exec Web App URL first.' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/apps-script/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: cleaned }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string };
      setTestResult({
        ok: Boolean(data.ok),
        message: data.message || 'Could not verify this URL.',
      });
      if (data.ok && isValidExecUrl(cleaned)) {
        onUpdateConfig({ webAppUrl: cleaned });
      }
    } catch {
      setTestResult({ ok: false, message: 'Network error while testing URL.' });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1C1A17]">
            Deployment Guide
          </h1>
          <p className="text-sm text-[#6C655A] mt-1">
            6 simple steps to publish {config.storeName}&rsquo;s lifetime-free Google Sheets + Apps
            Script Web App in under 5 minutes.
          </p>
        </div>
        <div className="text-xs font-mono text-[#5C564B] tabular-nums">
          {completedSteps.length} / {STEPS.length} steps checked ({progressPct}%)
        </div>
      </div>

      {/* Checklist Progress Bar */}
      <div className="h-1.5 w-full rounded-full bg-[#EFECE5] overflow-hidden">
        <div
          className="h-full bg-[#9A7426] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Step Cards (Clean Hairline Divided List) */}
      <section className="bg-white border border-[#E7E3DA] rounded-xl divide-y divide-[#EFECE5]">
        {STEPS.map((step, idx) => {
          const done = completedSteps.includes(idx);
          return (
            <div key={step.title} className="p-5 sm:p-6 flex items-start gap-4">
              <button
                type="button"
                onClick={() => onToggleStep(idx)}
                aria-label={`Mark ${step.title} as ${done ? 'incomplete' : 'complete'}`}
                className="mt-0.5 shrink-0 cursor-pointer text-[#9A7426] hover:opacity-80 transition-opacity"
              >
                {done ? (
                  <CheckCircle2 size={20} strokeWidth={1.8} />
                ) : (
                  <Circle size={20} strokeWidth={1.6} className="text-[#C7BFA9]" />
                )}
              </button>
              <div className="min-w-0 flex-1 space-y-1.5">
                <h2
                  className={`text-base font-semibold ${
                    done ? 'text-[#7A7367] line-through' : 'text-[#1C1A17]'
                  }`}
                >
                  {step.title}
                </h2>
                <p className="text-sm text-[#5C564B] leading-relaxed">{step.detail}</p>
                <p className="text-xs text-[#7E5C1B]">{step.tip}</p>
              </div>
            </div>
          );
        })}
      </section>

      {/* Optional Direct Sync Connector */}
      <section className="bg-white border border-[#E7E3DA] rounded-xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-lg font-semibold text-[#1C1A17] flex items-center gap-2">
              <Link2 size={17} className="text-[#9A7426]" />
              <span>Connect &amp; Test Your Deployed Web App URL</span>
            </h2>
            <p className="text-xs text-[#6C655A] mt-1 max-w-xl">
              After deploying in Step 6, paste your <span className="font-mono">/exec</span> URL
              here and click <strong>Test Live</strong> to verify customer phones can open it and
              submit reviews straight into your Google Sheet.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('kit')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7E5C1B] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Open Script Kit</span>
            <ExternalLink size={13} />
          </button>
        </div>

        <form onSubmit={saveWebhookUrl} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="url"
            value={urlDraft}
            onChange={(e) => {
              setUrlDraft(e.target.value);
              setTestResult(null);
            }}
            placeholder="https://script.google.com/macros/s/AKfycb.../exec"
            className="flex-1 min-w-0 h-11 px-3.5 rounded-lg bg-[#FAF9F6] border border-[#E7E3DA] text-xs font-mono text-[#1C1A17] placeholder:text-[#9E978B] focus:outline-none focus:border-[#9A7426] focus:bg-white"
          />
          <button
            type="button"
            disabled={testing}
            onClick={handleTestConnection}
            className="h-11 px-4 rounded-lg border border-[#D6D0C4] bg-white text-[#1C1A17] text-xs font-semibold hover:bg-[#F5F2EC] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {testing ? 'Testing...' : 'Test Live'}
          </button>
          <button
            type="submit"
            className="h-11 px-5 rounded-lg bg-[#1C1A17] text-[#FAF9F6] text-xs font-semibold hover:bg-[#312D27] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Save Sync URL
          </button>
        </form>

        {testResult && (
          <div
            className={`px-4 py-3 rounded-lg border text-xs leading-relaxed ${
              testResult.ok
                ? 'bg-[#EEF6F0] border-[#B7D8C1] text-[#165B2F]'
                : 'bg-[#FDF0F0] border-[#ECC7C7] text-[#8B1E1E]'
            }`}
          >
            {testResult.message}
          </div>
        )}
      </section>

      {/* Common Tips */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-[#E7E3DA] pt-6 text-xs text-[#5C564B] leading-relaxed">
        <div className="space-y-1">
          <div className="font-semibold text-[#1C1A17]">How Monthly Rollover Works</div>
          <p>
            Every formula uses <span className="font-mono text-[#1C1A17]">EOMONTH(TODAY(),-1)+1</span>{' '}
            and <span className="font-mono text-[#1C1A17]">EOMONTH(TODAY(),0)</span>. On the 1st of
            every new month, Current Month Reviews and Rating of the Month reset automatically with
            zero manual editing.
          </p>
        </div>
        <div className="space-y-1">
          <div className="font-semibold text-[#1C1A17]">Why We Added LockService</div>
          <p>
            During busy festive days at {config.storeName}, two counters might tap Submit at the
            exact same second. <span className="font-mono text-[#1C1A17]">LockService</span> queues
            writes cleanly so no customer review is ever overwritten.
          </p>
        </div>
        <div className="space-y-1">
          <div className="font-semibold text-[#1C1A17]">Updating After Code Changes</div>
          <p>
            Whenever you update <span className="font-mono text-[#1C1A17]">Code.gs</span> or{' '}
            <span className="font-mono text-[#1C1A17]">Index.html</span>, click Deploy → Manage
            deployments → Edit (pencil) → New version → Deploy so your existing QR code link keeps
            working.
          </p>
        </div>
      </section>
    </div>
  );
}
