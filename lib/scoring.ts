import type { ReviewEntry, StaffMetrics, TrackerSummary } from './types';

export function getYearMonth(dateStr: string): string {
  return (dateStr || '').slice(0, 7);
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentYearMonth(): string {
  return getTodayISO().slice(0, 7);
}

export function formatMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m) return yearMonth;
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function formatDisplayDate(dateStr: string): string {
  const [y, m, d] = (dateStr || '').split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Exact same Bayesian Weighted Monthly Score formula used in Sheet 2 ("Staff_Summary")
 * and Google Apps Script Code.gs:
 *   Weighted_Score = (v * R + m * C) / (v + m)
 * where:
 *   v = current month review count for this staff member
 *   R = current month average rating for this staff member
 *   m = confidence weight (minimum reviews threshold, e.g. 5)
 *   C = showroom-wide current month average rating across all reviews
 */
export function computeTrackerSummary(
  staffList: string[],
  reviews: ReviewEntry[],
  minWeightM: number,
  targetYearMonth: string = getCurrentYearMonth()
): TrackerSummary {
  const m = Math.max(1, Number(minWeightM) || 5);
  const monthReviewsAll = reviews.filter((r) => getYearMonth(r.date) === targetYearMonth);

  const globalAllTimeAvg =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : null;

  const globalMonthAvg =
    monthReviewsAll.length > 0
      ? monthReviewsAll.reduce((sum, r) => sum + r.rating, 0) / monthReviewsAll.length
      : null;

  const allStaffSet = new Set<string>(staffList.map((s) => s.trim()).filter(Boolean));
  reviews.forEach((r) => {
    if (r.staffName.trim()) allStaffSet.add(r.staffName.trim());
  });

  const baseMetrics: StaffMetrics[] = Array.from(allStaffSet).map((staffName) => {
    const staffAll = reviews.filter((r) => r.staffName === staffName);
    const staffMonth = monthReviewsAll.filter((r) => r.staffName === staffName);

    const totalReviews = staffAll.length;
    const avgRatingAllTime =
      totalReviews > 0
        ? staffAll.reduce((sum, r) => sum + r.rating, 0) / totalReviews
        : null;

    const monthReviews = staffMonth.length;
    const monthAvgRating =
      monthReviews > 0
        ? staffMonth.reduce((sum, r) => sum + r.rating, 0) / monthReviews
        : null;

    const fiveStarCount = staffMonth.filter((r) => r.rating === 5).length;

    const weightedMonthlyScore =
      monthReviews > 0 && monthAvgRating !== null && globalMonthAvg !== null
        ? (monthReviews * monthAvgRating + m * globalMonthAvg) / (monthReviews + m)
        : null;

    return {
      staffName,
      totalReviews,
      avgRatingAllTime,
      monthReviews,
      monthAvgRating,
      weightedMonthlyScore,
      rawMonthRank: null,
      weightedRank: null,
      isRatingOfTheMonth: false,
      fiveStarCount,
    };
  });

  // Compute raw average monthly rank (for side-by-side comparison)
  const rawSorted = [...baseMetrics]
    .filter((s) => s.monthReviews > 0)
    .sort((a, b) => {
      const diff = (b.monthAvgRating ?? 0) - (a.monthAvgRating ?? 0);
      if (Math.abs(diff) > 1e-9) return diff;
      return b.monthReviews - a.monthReviews;
    });
  rawSorted.forEach((s, idx) => {
    const target = baseMetrics.find((x) => x.staffName === s.staffName);
    if (target) target.rawMonthRank = idx + 1;
  });

  // Compute weighted monthly rank (official leaderboard & Rating of the Month)
  const weightedSorted = [...baseMetrics].sort((a, b) => {
    const aHas = a.weightedMonthlyScore !== null;
    const bHas = b.weightedMonthlyScore !== null;
    if (aHas && !bHas) return -1;
    if (!aHas && bHas) return 1;
    if (aHas && bHas) {
      const diff = (b.weightedMonthlyScore ?? 0) - (a.weightedMonthlyScore ?? 0);
      if (Math.abs(diff) > 1e-9) return diff;
      if (b.monthReviews !== a.monthReviews) return b.monthReviews - a.monthReviews;
      return (b.monthAvgRating ?? 0) - (a.monthAvgRating ?? 0);
    }
    return b.totalReviews - a.totalReviews;
  });

  let rankCursor = 1;
  weightedSorted.forEach((s) => {
    if (s.weightedMonthlyScore !== null) {
      s.weightedRank = rankCursor;
      if (rankCursor === 1) {
        s.isRatingOfTheMonth = true;
      }
      rankCursor += 1;
    }
  });

  const champion = weightedSorted.find((s) => s.isRatingOfTheMonth) ?? null;

  return {
    metrics: weightedSorted,
    champion,
    totalAllTimeReviews: reviews.length,
    totalMonthReviews: monthReviewsAll.length,
    globalMonthAvg,
    globalAllTimeAvg,
    currentMonthLabel: formatMonthLabel(targetYearMonth),
    currentYearMonth: targetYearMonth,
  };
}

/**
 * Neutralize spreadsheet formula injection when exporting CSV or appending user text
 */
export function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildReviewsCsv(reviews: ReviewEntry[]): string {
  const header = ['Date', 'Staff_Name', 'Customer_Name', 'Rating', 'Comment'];
  const rows = [...reviews]
    .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))
    .map((r) =>
      [r.date, r.staffName, r.customerName, r.rating, r.comment]
        .map(escapeCsvCell)
        .join(',')
    );
  return [header.join(','), ...rows].join('\n');
}

export function buildStaffSummaryCsv(summary: TrackerSummary, minWeightM: number): string {
  const header = [
    'Staff_Name',
    'Total_Reviews',
    'Average_Rating',
    'Current_Month_Reviews',
    'Current_Month_Avg',
    'Weighted_Monthly_Score',
    'Monthly_Rank',
    'Rating_Of_The_Month',
  ];
  const rows = summary.metrics.map((m) =>
    [
      m.staffName,
      m.totalReviews,
      m.avgRatingAllTime !== null ? m.avgRatingAllTime.toFixed(2) : '',
      m.monthReviews,
      m.monthAvgRating !== null ? m.monthAvgRating.toFixed(2) : '',
      m.weightedMonthlyScore !== null ? m.weightedMonthlyScore.toFixed(3) : '',
      m.weightedRank ?? '',
      m.isRatingOfTheMonth ? `WINNER (m=${minWeightM})` : '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return [header.join(','), ...rows].join('\n');
}
