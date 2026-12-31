'use client';

import { useState } from 'react';
import { Award, Download, Plus, Trash2 } from 'lucide-react';
import { StarDisplay } from './StarRating';
import { buildStaffSummaryCsv } from '@/lib/scoring';
import type { TrackerConfig, TrackerSummary } from '@/lib/types';

interface LeaderboardViewProps {
  config: TrackerConfig;
  summary: TrackerSummary;
  staffList: string[];
  onChangeWeightM: (m: number) => void;
  onAddStaff: (name: string) => void;
  onRemoveStaff: (name: string) => void;
  onToast: (msg: string) => void;
}

export function LeaderboardView({
  config,
  summary,
  staffList,
  onChangeWeightM,
  onAddStaff,
  onRemoveStaff,
  onToast,
}: LeaderboardViewProps) {
  const [newStaffName, setNewStaffName] = useState('');

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newStaffName.trim();
    if (!trimmed) return;
    if (staffList.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      onToast(`${trimmed} is already in your staff list.`);
      return;
    }
    onAddStaff(trimmed);
    setNewStaffName('');
    onToast(`Added ${trimmed} to showroom roster & Apps Script templates.`);
  }

  function downloadSummaryCsv() {
    const csv = buildStaffSummaryCsv(summary, config.minWeightM);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Staff_Summary_${summary.currentYearMonth}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast('Downloaded Staff_Summary CSV template.');
  }

  // Find a classic fairness example: someone with fewer reviews than champion yet equal/higher raw average
  const fairnessExample = summary.metrics.find(
    (m) =>
      !m.isRatingOfTheMonth &&
      m.monthReviews > 0 &&
      m.monthReviews <= 2 &&
      summary.champion &&
      (m.monthAvgRating ?? 0) >= (summary.champion.monthAvgRating ?? 0)
  );

  return (
    <div className="space-y-8">
      {/* Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1C1A17]">
            Staff Summary &amp; Leaderboard
          </h1>
          <p className="text-sm text-[#6C655A] mt-1">
            Mirrors Sheet 2 (&ldquo;Staff_Summary&rdquo;) live for {summary.currentMonthLabel}.
            Every change updates your formulas and Apps Script code.
          </p>
        </div>

        <button
          type="button"
          onClick={downloadSummaryCsv}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg border border-[#D6D0C4] bg-white text-[#1C1A17] hover:bg-[#F5F2EC] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <Download size={15} />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Live Rating of the Month Banner */}
      {summary.champion && (
        <section className="bg-[#1C1A17] text-[#FAF9F6] rounded-xl p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#D4AF5A]">
              <Award size={15} />
              <span>Automatic Rating of the Month</span>
              <span aria-hidden="true" className="text-[#8A7F6B]">·</span>
              <span className="text-[#CFC9BC]">{summary.currentMonthLabel}</span>
            </div>
            <div className="font-serif text-3xl sm:text-4xl font-semibold leading-tight">
              {summary.champion.staffName}
            </div>
            <div className="text-xs sm:text-sm text-[#CFC9BC] tabular-nums">
              {summary.champion.monthReviews} reviews this month ·{' '}
              {summary.champion.monthAvgRating?.toFixed(2)} avg stars ·{' '}
              {summary.champion.fiveStarCount} five-star reviews
            </div>
          </div>

          <div className="flex items-baseline gap-8 border-t md:border-t-0 pt-4 md:pt-0 border-white/10">
            <div>
              <div className="text-xs text-[#BEB7A9]">Weighted Monthly Score</div>
              <div className="font-mono text-3xl font-semibold text-[#D4AF5A] tabular-nums mt-0.5">
                {summary.champion.weightedMonthlyScore?.toFixed(3)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#BEB7A9]">Raw Avg</div>
              <div className="font-mono text-2xl font-medium text-[#FAF9F6] tabular-nums mt-0.5">
                {summary.champion.monthAvgRating?.toFixed(2)}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Sheet 2 Mirror Table */}
      <section className="bg-white border border-[#E7E3DA] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EFECE5] flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-semibold text-[#1C1A17]">
            Live Performance Matrix (All-Time vs. Current Month)
          </div>
          <div className="text-xs text-[#6C655A] font-mono tabular-nums">
            m = {config.minWeightM} · C ={' '}
            {summary.globalMonthAvg !== null ? summary.globalMonthAvg.toFixed(2) : '0.00'}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-[#6C655A] bg-[#FAF9F6] border-b border-[#E7E3DA]">
                <th className="py-3 pl-6 pr-3 text-left font-medium w-12">Rank</th>
                <th className="py-3 pr-4 text-left font-medium">Staff Name</th>
                <th className="py-3 px-3 text-right font-medium">All-Time Reviews</th>
                <th className="py-3 px-3 text-right font-medium">All-Time Avg</th>
                <th className="py-3 px-3 text-right font-medium">Month Reviews (v)</th>
                <th className="py-3 px-3 text-right font-medium">Month Avg (R)</th>
                <th className="py-3 px-3 text-right font-medium">Weighted Score</th>
                <th className="py-3 pl-3 pr-6 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0ECE3]">
              {summary.metrics.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 px-6 text-center text-xs text-[#7A7367]">
                    No staff data yet. Add your showroom staff below to start tracking monthly
                    ratings and weighted scores.
                  </td>
                </tr>
              ) : (
                summary.metrics.map((row) => (
                <tr
                  key={row.staffName}
                  className={
                    row.isRatingOfTheMonth
                      ? 'bg-[#FBF7EE]'
                      : 'hover:bg-[#FAF9F6] transition-colors'
                  }
                >
                  <td className="py-3.5 pl-6 pr-3 font-mono text-xs text-[#6C655A] tabular-nums">
                    {row.weightedRank ?? '—'}
                  </td>
                  <td className="py-3.5 pr-4">
                    <div className="font-semibold text-[#1C1A17] whitespace-nowrap">
                      {row.staffName}
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono text-xs text-[#5C564B] tabular-nums">
                    {row.totalReviews}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono text-xs text-[#5C564B] tabular-nums">
                    {row.avgRatingAllTime !== null ? row.avgRatingAllTime.toFixed(2) : '—'}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono text-xs font-medium text-[#1C1A17] tabular-nums">
                    {row.monthReviews}
                  </td>
                  <td className="py-3.5 px-3 text-right">
                    {row.monthAvgRating !== null ? (
                      <div className="inline-flex items-center justify-end gap-2">
                        <StarDisplay rating={row.monthAvgRating} size={12} className="hidden sm:inline-flex" />
                        <span className="font-mono text-xs text-[#5C564B] tabular-nums">
                          {row.monthAvgRating.toFixed(2)}
                        </span>
                      </div>
                    ) : (
                      <span className="font-mono text-xs text-[#9E978B]">—</span>
                    )}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono text-sm font-semibold text-[#1C1A17] tabular-nums">
                    {row.weightedMonthlyScore !== null
                      ? row.weightedMonthlyScore.toFixed(3)
                      : '—'}
                  </td>
                  <td className="py-3.5 pl-3 pr-6 text-right text-xs whitespace-nowrap">
                    {row.isRatingOfTheMonth ? (
                      <span className="font-semibold text-[#7E5C1B]">Rating of the Month</span>
                    ) : row.monthReviews === 0 ? (
                      <span className="text-[#9E978B]">No reviews this month</span>
                    ) : row.rawMonthRank &&
                      row.weightedRank &&
                      row.rawMonthRank < row.weightedRank ? (
                      <span className="text-[#6C655A]">
                        Raw #{row.rawMonthRank} → Weighted #{row.weightedRank}
                      </span>
                    ) : (
                      <span className="text-[#6C655A]">Active</span>
                    )}
                  </td>
                </tr>
              ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom Row: Interactive Bayesian Weight Tuner + Staff Roster Management */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Bayesian Weight Tuner */}
        <div className="lg:col-span-7 bg-white border border-[#E7E3DA] rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-[#1C1A17]">
              Fairness Weight Tuner (m = {config.minWeightM})
            </h2>
            <p className="text-xs text-[#6C655A] mt-1 leading-relaxed">
              The Weighted Monthly Score uses the industry-standard Bayesian average so a single
              5-star review cannot unfairly beat consistent monthly performers.
            </p>
          </div>

          <div className="py-3 px-4 rounded-lg bg-[#FAF9F6] border border-[#EFECE5] font-mono text-xs sm:text-sm text-[#1C1A17] overflow-x-auto">
            Weighted Score = (v × R + m × C) ÷ (v + m)
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-[#5C564B]">
              <label htmlFor="weight-slider">Minimum Review Weight (m)</label>
              <span className="font-mono text-[#1C1A17] tabular-nums">{config.minWeightM} reviews</span>
            </div>
            <input
              id="weight-slider"
              type="range"
              min={1}
              max={15}
              step={1}
              value={config.minWeightM}
              onChange={(e) => onChangeWeightM(Number(e.target.value))}
              className="w-full accent-[#9A7426] cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-[#7A7367]">
              <span>1 (favors raw rating)</span>
              <span>5 (balanced default)</span>
              <span>15 (strongly favors volume)</span>
            </div>
          </div>

          {fairnessExample && summary.champion && (
            <div className="pt-3 border-t border-[#EFECE5] text-xs text-[#5C564B] leading-relaxed">
              <strong className="text-[#1C1A17]">Why this matters right now:</strong>{' '}
              {fairnessExample.staffName} has {fairnessExample.monthReviews} review
              {fairnessExample.monthReviews > 1 ? 's' : ''} averaging{' '}
              <span className="font-mono tabular-nums">{fairnessExample.monthAvgRating?.toFixed(2)}</span>{' '}
              stars (Raw #{fairnessExample.rawMonthRank}), yet {summary.champion.staffName} leads
              with{' '}
              <span className="font-mono tabular-nums">{summary.champion.monthReviews}</span> reviews
              averaging{' '}
              <span className="font-mono tabular-nums">
                {summary.champion.monthAvgRating?.toFixed(2)}
              </span>{' '}
              stars because Weighted Score is{' '}
              <span className="font-mono font-semibold text-[#1C1A17] tabular-nums">
                {summary.champion.weightedMonthlyScore?.toFixed(3)}
              </span>{' '}
              vs{' '}
              <span className="font-mono tabular-nums">
                {fairnessExample.weightedMonthlyScore?.toFixed(3)}
              </span>
              .
            </div>
          )}
        </div>

        {/* Staff Roster Manager */}
        <div className="lg:col-span-5 bg-white border border-[#E7E3DA] rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-[#1C1A17]">Showroom Staff Roster</h2>
            <p className="text-xs text-[#6C655A] mt-0.5">
              Changes sync immediately to the form dropdown and generated Apps Script files.
            </p>
          </div>

          <form onSubmit={handleAdd} className="flex gap-2">
            <input
              type="text"
              value={newStaffName}
              onChange={(e) => setNewStaffName(e.target.value)}
              placeholder="Add staff member name..."
              maxLength={60}
              className="flex-1 min-w-0 h-10 px-3 rounded-lg bg-[#FAF9F6] border border-[#E7E3DA] text-sm text-[#1C1A17] placeholder:text-[#9E978B] focus:outline-none focus:border-[#9A7426] focus:bg-white"
            />
            <button
              type="submit"
              className="h-10 px-3.5 rounded-lg bg-[#1C1A17] text-[#FAF9F6] text-xs font-semibold hover:bg-[#312D27] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus size={14} />
              <span>Add</span>
            </button>
          </form>

          <ul className="divide-y divide-[#F0ECE3] max-h-60 overflow-y-auto">
            {staffList.length === 0 ? (
              <li className="py-5 text-center text-xs text-[#7A7367]">
                No staff members yet. Type a name above and click Add to create their review form
                and QR code.
              </li>
            ) : (
              staffList.map((name) => (
                <li key={name} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                  <span className="text-[#1C1A17] truncate">{name}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveStaff(name)}
                    aria-label={`Remove ${name}`}
                    className="p-1.5 rounded-md text-[#8A8275] hover:text-[#8B1E1E] hover:bg-[#FDF0F0] transition-colors cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      </section>
    </div>
  );
}
