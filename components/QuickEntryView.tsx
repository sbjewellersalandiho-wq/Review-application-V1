'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Award, ArrowRight, Check, Send } from 'lucide-react';
import { StarDisplay, StarSelector } from './StarRating';
import { formatDisplayDate } from '@/lib/scoring';
import type { ReviewEntry, TabId, TrackerConfig, TrackerSummary } from '@/lib/types';

interface QuickEntryViewProps {
  config: TrackerConfig;
  staffList: string[];
  summary: TrackerSummary;
  reviews: ReviewEntry[];
  onAddReview: (entry: {
    staffName: string;
    customerName: string;
    rating: number;
    comment: string;
  }) => Promise<void>;
  onNavigate: (tab: TabId) => void;
}

export function QuickEntryView({
  config,
  staffList,
  summary,
  reviews,
  onAddReview,
  onNavigate,
}: QuickEntryViewProps) {
  const [staffName, setStaffName] = useState(staffList[0] ?? '');
  const [customerName, setCustomerName] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const recentReviews = [...reviews]
    .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))
    .slice(0, 5);

  const activeStaffValue = staffList.includes(staffName) ? staffName : staffList[0] ?? '';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSavedNotice(null);

    if (!activeStaffValue) {
      setFormError('Please select a staff member before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      await onAddReview({
        staffName: activeStaffValue,
        customerName: customerName.trim() || 'Walk-in Guest',
        rating,
        comment: comment.trim(),
      });
      setSavedNotice(`Saved ${rating}/5 review for ${activeStaffValue}. Leaderboard updated.`);
      setCustomerName('');
      setComment('');
      setRating(5);
      setTimeout(() => setSavedNotice(null), 4000);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save review.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Split Showroom Focal Hero: Dynamic Rating of the Month */}
      <section className="grid grid-cols-1 lg:grid-cols-12 items-stretch rounded-xl overflow-hidden border border-[#E7E3DA] bg-[#1C1A17]">
        <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-between gap-8 text-[#FAF9F6]">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#D4AF5A]">
              <Award size={15} strokeWidth={1.8} />
              <span>Rating of the Month</span>
              <span aria-hidden="true" className="text-[#8A7F6B]">·</span>
              <span className="text-[#D4CFC4]">{summary.currentMonthLabel}</span>
            </div>

            {summary.champion ? (
              <div className="space-y-2.5">
                <h1
                  className="font-serif text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.08] text-[#FAF9F6]"
                  style={{ textWrap: 'balance' }}
                >
                  {summary.champion.staffName}
                </h1>
                <p className="text-sm sm:text-[15px] text-[#CFC9BC] max-w-xl leading-relaxed">
                  Leading {config.storeName} automatically via Bayesian weighted scoring, balancing{' '}
                  <span className="text-[#FAF9F6] font-medium tabular-nums">
                    {summary.champion.monthReviews}
                  </span>{' '}
                  customer reviews and a{' '}
                  <span className="text-[#FAF9F6] font-medium tabular-nums">
                    {summary.champion.monthAvgRating?.toFixed(2) ?? '0.00'}
                  </span>{' '}
                  monthly star average.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                <h1
                  className="font-serif text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.08] text-[#FAF9F6]"
                  style={{ textWrap: 'balance' }}
                >
                  Ready for the first review
                </h1>
                <p className="text-sm sm:text-[15px] text-[#CFC9BC] max-w-xl leading-relaxed">
                  Log a customer rating below to automatically calculate the weighted monthly leader for{' '}
                  {config.storeName}.
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-end justify-between gap-6 pt-5 border-t border-white/10">
            <div className="flex items-baseline gap-6">
              <div>
                <div className="text-xs text-[#BEB7A9]">Weighted Score</div>
                <div className="font-mono text-3xl font-semibold text-[#D4AF5A] tabular-nums mt-0.5">
                  {summary.champion?.weightedMonthlyScore !== null &&
                  summary.champion?.weightedMonthlyScore !== undefined
                    ? summary.champion.weightedMonthlyScore.toFixed(3)
                    : '—'}
                </div>
              </div>
              <div className="h-9 w-px bg-white/12" aria-hidden="true" />
              <div>
                <div className="text-xs text-[#BEB7A9]">Monthly Reviews</div>
                <div className="font-mono text-2xl font-medium text-[#FAF9F6] tabular-nums mt-0.5">
                  {summary.champion?.monthReviews ?? 0}
                </div>
              </div>
              <div className="h-9 w-px bg-white/12 hidden sm:block" aria-hidden="true" />
              <div className="hidden sm:block">
                <div className="text-xs text-[#BEB7A9]">Weight Threshold</div>
                <div className="font-mono text-2xl font-medium text-[#FAF9F6] tabular-nums mt-0.5">
                  m={config.minWeightM}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('kit')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#D4AF5A] text-[#1C1A17] hover:bg-[#E1BF72] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Copy Apps Script</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[220px] lg:min-h-full bg-[#2C2822]">
          {!imgFailed ? (
            <Image
              src="/images/sb-showroom.jpg"
              alt="SB Jewellers Baramatikar minimalist gold jewellery showroom"
              fill
              priority
              referrerPolicy="no-referrer"
              sizes="(max-width: 1024px) 100vw, 42vw"
              className="object-cover object-center"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center p-8 bg-gradient-to-br from-[#2B2721] to-[#1C1A17] text-[#D4AF5A]">
              <div className="text-center space-y-1">
                <div className="font-serif text-3xl font-semibold">{config.storeName}</div>
                <div className="text-xs text-[#CFC9BC]">{config.branchTag}</div>
              </div>
            </div>
          )}
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#1C1A17]/60 via-transparent to-transparent"
            aria-hidden="true"
          />
          <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between text-xs text-[#FAF9F6]/90">
            <span>{config.storeName}</span>
            <span>{config.branchTag}</span>
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column Summary Strip (Zero Nested Boxes) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-y-5 border-y border-[#E7E3DA] py-5">
        <div className="lg:pr-6">
          <div className="text-xs text-[#6C655A]">Current Month Reviews</div>
          <div className="font-mono text-2xl font-semibold text-[#1C1A17] tabular-nums mt-1">
            {summary.totalMonthReviews}
          </div>
          <div className="text-xs text-[#7A7367] mt-0.5">{summary.currentMonthLabel}</div>
        </div>
        <div className="lg:px-6 lg:border-l border-[#E7E3DA]">
          <div className="text-xs text-[#6C655A]">Showroom Monthly Avg</div>
          <div className="font-mono text-2xl font-semibold text-[#1C1A17] tabular-nums mt-1">
            {summary.globalMonthAvg !== null ? summary.globalMonthAvg.toFixed(2) : '—'}
          </div>
          <div className="text-xs text-[#7A7367] mt-0.5">Baseline (C) in formula</div>
        </div>
        <div className="lg:px-6 lg:border-l border-[#E7E3DA]">
          <div className="text-xs text-[#6C655A]">All-Time Reviews</div>
          <div className="font-mono text-2xl font-semibold text-[#1C1A17] tabular-nums mt-1">
            {summary.totalAllTimeReviews}
          </div>
          <div className="text-xs text-[#7A7367] mt-0.5">
            Avg {summary.globalAllTimeAvg !== null ? summary.globalAllTimeAvg.toFixed(2) : '—'} stars
          </div>
        </div>
        <div className="lg:pl-6 lg:border-l border-[#E7E3DA]">
          <div className="text-xs text-[#6C655A]">Active Staff Members</div>
          <div className="font-mono text-2xl font-semibold text-[#1C1A17] tabular-nums mt-1">
            {summary.metrics.length}
          </div>
          <div className="text-xs text-[#7A7367] mt-0.5">Zero-cost Google Sheets sync</div>
        </div>
      </section>

      {/* Main 2-Column Workspace: Instant Entry Form + Live Standings */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Quick Entry Form (Matches Apps Script Index.html) */}
        <div className="lg:col-span-6 bg-white border border-[#E7E3DA] rounded-xl p-6 sm:p-7">
          <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-[#EFECE5] mb-5">
            <div>
              <h2 className="text-lg font-semibold text-[#1C1A17]">Quick Review Entry</h2>
              <p className="text-xs text-[#6C655A] mt-0.5">
                Appends instantly to Sheet 1 (&ldquo;Reviews&rdquo;) with zero reload lag.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reviews')}
              className="text-xs font-medium text-[#7E5C1B] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View Sheet 1
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="quick-staff"
                className="block text-xs font-semibold text-[#1C1A17] mb-1.5"
              >
                Staff Member
              </label>
              {staffList.length === 0 ? (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#FAF9F6] border border-[#E7E3DA] text-xs text-[#6C655A]">
                  <span>No staff members added yet.</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('leaderboard')}
                    className="font-semibold text-[#7E5C1B] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Add Staff →
                  </button>
                </div>
              ) : (
                <select
                  id="quick-staff"
                  value={activeStaffValue}
                  onChange={(e) => setStaffName(e.target.value)}
                  required
                  className="w-full h-11 px-3.5 rounded-lg bg-[#FAF9F6] border border-[#E7E3DA] text-sm text-[#1C1A17] focus:outline-none focus:border-[#9A7426] focus:bg-white transition-colors"
                >
                  {staffList.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1C1A17] mb-2">
                Rating (1 to 5)
              </label>
              <StarSelector value={rating} onChange={setRating} />
            </div>

            <div>
              <label
                htmlFor="quick-customer"
                className="block text-xs font-semibold text-[#1C1A17] mb-1.5"
              >
                Customer Name <span className="font-normal text-[#7A7367]">(optional)</span>
              </label>
              <input
                id="quick-customer"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Sunita Kale"
                maxLength={80}
                className="w-full h-11 px-3.5 rounded-lg bg-[#FAF9F6] border border-[#E7E3DA] text-sm text-[#1C1A17] placeholder:text-[#9E978B] focus:outline-none focus:border-[#9A7426] focus:bg-white transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="quick-comment"
                className="block text-xs font-semibold text-[#1C1A17] mb-1.5"
              >
                Customer Comment <span className="font-normal text-[#7A7367]">(optional)</span>
              </label>
              <textarea
                id="quick-comment"
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Polite service, clear hallmark explanation, smooth billing..."
                maxLength={400}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF9F6] border border-[#E7E3DA] text-sm text-[#1C1A17] placeholder:text-[#9E978B] focus:outline-none focus:border-[#9A7426] focus:bg-white transition-colors resize-none"
              />
            </div>

            {formError && (
              <div className="px-3.5 py-2.5 rounded-lg bg-[#FDF0F0] border border-[#ECC7C7] text-xs font-medium text-[#8B1E1E]">
                {formError}
              </div>
            )}

            {savedNotice && (
              <div className="px-3.5 py-2.5 rounded-lg bg-[#EEF6F0] border border-[#C5DFCD] text-xs font-medium text-[#165B2F] flex items-center gap-2">
                <Check size={14} className="shrink-0" />
                <span>{savedNotice}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 px-5 rounded-lg bg-[#1C1A17] text-[#FAF9F6] text-sm font-semibold hover:bg-[#312D27] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send size={15} />
              <span>{submitting ? 'Saving Review...' : 'Submit Review'}</span>
            </button>

            {config.webAppUrl.trim() && (
              <p className="text-xs text-[#6C655A] text-center">
                Live sync enabled: submissions also POST to your configured Apps Script URL.
              </p>
            )}
          </form>
        </div>

        {/* Right: Current Standings Snapshot + Recent Feedback */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white border border-[#E7E3DA] rounded-xl p-6">
            <div className="flex items-baseline justify-between gap-4 pb-3 border-b border-[#EFECE5]">
              <h2 className="text-lg font-semibold text-[#1C1A17]">Live Monthly Standings</h2>
              <button
                type="button"
                onClick={() => onNavigate('leaderboard')}
                className="text-xs font-medium text-[#7E5C1B] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Full Summary
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-[#6C655A] border-b border-[#EFECE5]">
                    <th className="py-2.5 pr-2 text-left font-medium w-8">#</th>
                    <th className="py-2.5 pr-3 text-left font-medium">Staff</th>
                    <th className="py-2.5 px-2 text-right font-medium">Reviews</th>
                    <th className="py-2.5 px-2 text-right font-medium">Avg</th>
                    <th className="py-2.5 pl-2 text-right font-medium">Weighted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EFE8]">
                  {summary.metrics.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-[#7A7367]">
                        Add your showroom staff in the Leaderboard tab to track standings here.
                      </td>
                    </tr>
                  ) : (
                    summary.metrics.map((row) => (
                      <tr
                        key={row.staffName}
                        className={row.isRatingOfTheMonth ? 'bg-[#FBF7EE]' : 'hover:bg-[#FAF9F6]'}
                      >
                        <td className="py-3 pr-2 font-mono text-xs text-[#6C655A] tabular-nums">
                          {row.weightedRank ?? '—'}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-medium text-[#1C1A17] truncate">
                              {row.staffName}
                            </span>
                            {row.isRatingOfTheMonth && (
                              <span className="text-xs font-semibold text-[#7E5C1B] whitespace-nowrap shrink-0">
                                · #1 Month
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-xs text-[#5C564B] tabular-nums">
                          {row.monthReviews}
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-xs text-[#5C564B] tabular-nums">
                          {row.monthAvgRating !== null ? row.monthAvgRating.toFixed(2) : '—'}
                        </td>
                        <td className="py-3 pl-2 text-right font-mono text-xs font-semibold text-[#1C1A17] tabular-nums">
                          {row.weightedMonthlyScore !== null
                            ? row.weightedMonthlyScore.toFixed(3)
                            : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-[#E7E3DA] rounded-xl p-6">
            <div className="flex items-baseline justify-between gap-4 pb-3 border-b border-[#EFECE5]">
              <h2 className="text-lg font-semibold text-[#1C1A17]">Recent Customer Feedback</h2>
              <span className="text-xs text-[#7A7367]">Latest {recentReviews.length}</span>
            </div>

            {recentReviews.length === 0 ? (
              <p className="text-sm text-[#6C655A] py-6 text-center">
                No reviews recorded yet. Submit your first review using the form.
              </p>
            ) : (
              <ul className="divide-y divide-[#F2EFE8]">
                {recentReviews.map((item) => (
                  <li key={item.id} className="py-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-sm min-w-0 truncate">
                        <span className="font-semibold text-[#1C1A17]">{item.staffName}</span>
                        <span className="text-[#9E978B] mx-1.5" aria-hidden="true">·</span>
                        <span className="text-[#5C564B]">{item.customerName}</span>
                      </div>
                      <StarDisplay rating={item.rating} size={13} />
                    </div>
                    {item.comment && (
                      <p className="text-xs text-[#5C564B] leading-relaxed">{item.comment}</p>
                    )}
                    <div className="text-[11px] text-[#8A8275] tabular-nums">
                      {formatDisplayDate(item.date)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
