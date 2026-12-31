'use client';

import { useMemo, useState } from 'react';
import { Download, RotateCcw, Search, Trash2 } from 'lucide-react';
import { StarDisplay } from './StarRating';
import { buildReviewsCsv, formatDisplayDate, getYearMonth } from '@/lib/scoring';
import type { ReviewEntry } from '@/lib/types';

interface ReviewsLogViewProps {
  reviews: ReviewEntry[];
  staffList: string[];
  currentYearMonth: string;
  onDeleteReview: (id: string) => void;
  onClearAll: () => void;
  onToast: (msg: string) => void;
}

export function ReviewsLogView({
  reviews,
  staffList,
  currentYearMonth,
  onDeleteReview,
  onClearAll,
  onToast,
}: ReviewsLogViewProps) {
  const [search, setSearch] = useState('');
  const [staffFilter, setStaffFilter] = useState('ALL');
  const [periodFilter, setPeriodFilter] = useState<'ALL' | 'MONTH'>('ALL');
  const [ratingFilter, setRatingFilter] = useState<number | 'ALL'>('ALL');
  const [confirmReset, setConfirmReset] = useState(false);

  const uniqueStaff = useMemo(() => {
    const s = new Set<string>(staffList);
    reviews.forEach((r) => s.add(r.staffName));
    return Array.from(s);
  }, [staffList, reviews]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...reviews]
      .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))
      .filter((r) => {
        if (periodFilter === 'MONTH' && getYearMonth(r.date) !== currentYearMonth) return false;
        if (staffFilter !== 'ALL' && r.staffName !== staffFilter) return false;
        if (ratingFilter !== 'ALL' && r.rating !== ratingFilter) return false;
        if (q) {
          const hay = `${r.staffName} ${r.customerName} ${r.comment} ${r.date}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [reviews, search, staffFilter, periodFilter, ratingFilter, currentYearMonth]);

  function downloadCsv() {
    const csv = buildReviewsCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Reviews_Sheet1_${currentYearMonth}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast(`Exported ${filtered.length} rows to Reviews_Sheet1_${currentYearMonth}.csv.`);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1C1A17]">
            Reviews Log
          </h1>
          <p className="text-sm text-[#6C655A] mt-1">
            Mirrors Sheet 1 (&ldquo;Reviews&rdquo;) columns: Date, Staff_Name, Customer_Name,
            Rating, Comment.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {reviews.length > 0 &&
            (confirmReset ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmReset(false);
                  }}
                  className="px-3 py-2 text-xs font-semibold rounded-lg bg-[#8B1E1E] text-white hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                >
                  Confirm Delete All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-[#D6D0C4] bg-white text-[#5C564B] hover:bg-[#F5F2EC] cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E7E3DA] bg-white text-[#8B1E1E] hover:bg-[#FDF0F0] transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw size={13} />
                <span>Clear All Reviews</span>
              </button>
            ))}

          <button
            type="button"
            onClick={downloadCsv}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#1C1A17] text-[#FAF9F6] hover:bg-[#312D27] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A8275]"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search staff, customer, comment, or date..."
            className="w-full h-10 pl-9 pr-3.5 rounded-lg bg-white border border-[#E7E3DA] text-sm text-[#1C1A17] placeholder:text-[#9E978B] focus:outline-none focus:border-[#9A7426]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-lg bg-[#EFECE5]">
            <button
              type="button"
              onClick={() => setPeriodFilter('ALL')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                periodFilter === 'ALL'
                  ? 'bg-white text-[#1C1A17] shadow-sm'
                  : 'text-[#6C655A] hover:text-[#1C1A17]'
              }`}
            >
              All Time
            </button>
            <button
              type="button"
              onClick={() => setPeriodFilter('MONTH')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                periodFilter === 'MONTH'
                  ? 'bg-white text-[#1C1A17] shadow-sm'
                  : 'text-[#6C655A] hover:text-[#1C1A17]'
              }`}
            >
              Current Month
            </button>
          </div>

          <select
            aria-label="Filter by staff member"
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            className="h-10 px-3 rounded-lg bg-white border border-[#E7E3DA] text-xs font-medium text-[#1C1A17] focus:outline-none focus:border-[#9A7426]"
          >
            <option value="ALL">All Staff</option>
            {uniqueStaff.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by star rating"
            value={ratingFilter}
            onChange={(e) =>
              setRatingFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
            }
            className="h-10 px-3 rounded-lg bg-white border border-[#E7E3DA] text-xs font-medium text-[#1C1A17] focus:outline-none focus:border-[#9A7426]"
          >
            <option value="ALL">All Ratings</option>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n} Stars
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Reviews Data Table */}
      <div className="bg-white border border-[#E7E3DA] rounded-xl overflow-hidden">
        <div className="px-6 py-3 border-b border-[#EFECE5] text-xs text-[#6C655A] flex items-center justify-between">
          <span className="tabular-nums">
            Showing {filtered.length} of {reviews.length} reviews
          </span>
          <span className="font-mono text-[11px] text-[#8A8275]">Sheet 1: Reviews!A:E</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-[#6C655A] bg-[#FAF9F6] border-b border-[#E7E3DA]">
                <th className="py-3 pl-6 pr-3 text-left font-medium">Date</th>
                <th className="py-3 pr-3 text-left font-medium">Staff_Name</th>
                <th className="py-3 pr-3 text-left font-medium">Customer_Name</th>
                <th className="py-3 pr-3 text-left font-medium">Rating</th>
                <th className="py-3 pr-3 text-left font-medium">Comment</th>
                <th className="py-3 pr-6 text-right font-medium w-12">
                  <span className="sr-only">Delete</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0ECE3]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 px-6 text-center text-sm text-[#6C655A]">
                    No reviews match your current filters. Clear the search or submit a new review.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr key={row.id} className="hover:bg-[#FAF9F6] transition-colors">
                    <td className="py-3 pl-6 pr-3 font-mono text-xs text-[#5C564B] whitespace-nowrap tabular-nums">
                      {formatDisplayDate(row.date)}
                    </td>
                    <td className="py-3 pr-3 font-medium text-[#1C1A17] whitespace-nowrap">
                      {row.staffName}
                    </td>
                    <td className="py-3 pr-3 text-[#5C564B] whitespace-nowrap">
                      {row.customerName}
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <StarDisplay rating={row.rating} size={13} />
                        <span className="font-mono text-xs text-[#5C564B] tabular-nums">
                          {row.rating}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-xs text-[#5C564B] max-w-md">
                      {row.comment || <span className="text-[#9E978B]">—</span>}
                    </td>
                    <td className="py-3 pr-6 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteReview(row.id)}
                        aria-label={`Delete review for ${row.staffName}`}
                        className="p-1.5 rounded-md text-[#9E978B] hover:text-[#8B1E1E] hover:bg-[#FDF0F0] transition-colors cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
