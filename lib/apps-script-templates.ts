import type { TrackerConfig } from './types';

function resolveGoogleReviewUrl(config: TrackerConfig): string {
  const manual = (config.googleReviewUrl || '').trim();
  if (manual && !manual.includes('g_mp=') && !manual.includes('/data=!')) {
    return manual;
  }
  const pid = (config.googlePlaceId || '').trim();
  if (pid) {
    return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(pid)}`;
  }
  return manual;
}

export interface SheetFormulaItem {
  cell: string;
  label: string;
  formula: string;
  note: string;
}

export function generateSheetFormulas(
  config: TrackerConfig,
  staffList: string[]
): {
  reviewsHeaders: string;
  summaryHeaders: string;
  configCellM: SheetFormulaItem;
  configCellC: SheetFormulaItem;
  rowFormulas: SheetFormulaItem[];
  winnerFormulas: SheetFormulaItem[];
  notes: string[];
  staffSampleRows: string;
} {
  const m = Math.max(1, Number(config.minWeightM) || 5);
  const firstStaffRow = 6;
  const maxStaffRow = Math.max(30, firstStaffRow + staffList.length + 10);

  const reviewsHeaders = 'Date\tStaff_Name\tCustomer_Name\tRating\tComment';
  const summaryHeaders =
    'Staff_Name\tTotal_Reviews\tAverage_Rating\tCurrent_Month_Reviews\tCurrent_Month_Avg\tWeighted_Monthly_Score\tRank\tStatus';

  const configCellM: SheetFormulaItem = {
    cell: 'B2',
    label: 'Minimum Review Weight (m)',
    formula: `${m}`,
    note: 'Higher m pulls low-volume staff closer to showroom average so 1 review cannot unfairly win.',
  };

  const configCellC: SheetFormulaItem = {
    cell: 'B3',
    label: 'Showroom Monthly Average (C)',
    formula: `=IFERROR(AVERAGEIFS(Reviews!$D$2:$D, Reviews!$A$2:$A, ">="&EOMONTH(TODAY(),-1)+1, Reviews!$A$2:$A, "<="&EOMONTH(TODAY(),0)), 0)`,
    note: 'Auto-updates every month using EOMONTH(TODAY(),-1)+1 through EOMONTH(TODAY(),0).',
  };

  const rowFormulas: SheetFormulaItem[] = [
    {
      cell: `B${firstStaffRow}`,
      label: 'Total Reviews (All-Time)',
      formula: `=IF($A6="","",COUNTIF(Reviews!$B$2:$B, $A6))`,
      note: 'Counts all historical reviews matching the Staff_Name in A6.',
    },
    {
      cell: `C${firstStaffRow}`,
      label: 'Average Rating (All-Time)',
      formula: `=IF(B6=0,"",AVERAGEIF(Reviews!$B$2:$B, $A6, Reviews!$D$2:$D))`,
      note: 'Shows lifetime star average formatted as 0.00.',
    },
    {
      cell: `D${firstStaffRow}`,
      label: 'Current Month Reviews (v)',
      formula: `=IF($A6="","",COUNTIFS(Reviews!$B$2:$B, $A6, Reviews!$A$2:$A, ">="&EOMONTH(TODAY(),-1)+1, Reviews!$A$2:$A, "<="&EOMONTH(TODAY(),0)))`,
      note: 'Counts only reviews dated within the current calendar month.',
    },
    {
      cell: `E${firstStaffRow}`,
      label: 'Current Month Average Rating (R)',
      formula: `=IF(D6=0,"",AVERAGEIFS(Reviews!$D$2:$D, Reviews!$B$2:$B, $A6, Reviews!$A$2:$A, ">="&EOMONTH(TODAY(),-1)+1, Reviews!$A$2:$A, "<="&EOMONTH(TODAY(),0)))`,
      note: 'Unweighted monthly average rating for this staff member.',
    },
    {
      cell: `F${firstStaffRow}`,
      label: 'Weighted Monthly Score',
      formula: `=IF(D6=0,"",ROUND(((D6*E6)+($B$2*$B$3))/(D6+$B$2), 3))`,
      note: 'Bayesian formula: (v * R + m * C) / (v + m). Fairly balances count & rating.',
    },
    {
      cell: `G${firstStaffRow}`,
      label: 'Monthly Rank',
      formula: `=IF(F6="","",RANK(F6,$F$${firstStaffRow}:$F$${maxStaffRow},0)+COUNTIF($F$${firstStaffRow}:F6,F6)-1)`,
      note: 'Unique rank descending so exact ties break deterministically.',
    },
    {
      cell: `H${firstStaffRow}`,
      label: 'Rating of the Month Badge',
      formula: `=IF(G6=1,"RATING OF THE MONTH","")`,
      note: 'Automatically marks only the #1 staff member each month.',
    },
  ];

  const winnerFormulas: SheetFormulaItem[] = [
    {
      cell: 'E2',
      label: 'Rating of the Month — Winner Name',
      formula: `=IFERROR(INDEX(A${firstStaffRow}:A${maxStaffRow}, MATCH(1, G${firstStaffRow}:G${maxStaffRow}, 0)), "No reviews this month")`,
      note: 'Auto-displays the #1 staff member for the current month with zero manual selection.',
    },
    {
      cell: 'F2',
      label: 'Winner Weighted Score',
      formula: `=IFERROR(INDEX(F${firstStaffRow}:F${maxStaffRow}, MATCH(1, G${firstStaffRow}:G${maxStaffRow}, 0)), 0)`,
      note: 'Pulls the champion’s Bayesian weighted score.',
    },
    {
      cell: 'G2',
      label: 'Winner Monthly Reviews',
      formula: `=IFERROR(INDEX(D${firstStaffRow}:D${maxStaffRow}, MATCH(1, G${firstStaffRow}:G${maxStaffRow}, 0)), 0)`,
      note: 'Pulls the champion’s review count for the current month.',
    },
    {
      cell: 'H2',
      label: 'Winner Avg Rating',
      formula: `=IFERROR(INDEX(E${firstStaffRow}:E${maxStaffRow}, MATCH(1, G${firstStaffRow}:G${maxStaffRow}, 0)), 0)`,
      note: 'Pulls the champion’s actual monthly star average.',
    },
    {
      cell: 'E3',
      label: 'Active Month Label',
      formula: `=TEXT(TODAY(), "mmmm yyyy")`,
      note: 'Automatically rolls over on the 1st of every new month.',
    },
  ];

  const staffSampleRows = staffList.join('\n');

  const notes = [
    `Drag cells B6:H6 straight down to row ${maxStaffRow} after pasting your staff names into Column A.`,
    'Format Column C and E as Number (0.00), Column F as Number (0.000), and Column A of Reviews as Date (yyyy-mm-dd).',
    'Never type = in Reviews!E manually; Code.gs automatically sanitizes comments starting with =, +, -, or @.',
  ];

  return {
    reviewsHeaders,
    summaryHeaders,
    configCellM,
    configCellC,
    rowFormulas,
    winnerFormulas,
    notes,
    staffSampleRows,
  };
}

export function generateCodeGs(config: TrackerConfig, staffList: string[]): string {
  const safeStore = config.storeName.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const safeBranch = config.branchTag.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const safeGoogleUrl = resolveGoogleReviewUrl(config).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const m = Math.max(1, Number(config.minWeightM) || 5);
  const staffJson = JSON.stringify(staffList, null, 2);

  return `/**
 * ${config.storeName} — Staff Review Tracker (Google Apps Script)
 * Lifetime-free, fast Web App backend with LockService + CacheService.
 * Supports per-staff QR codes: append ?staff=Staff%20Name to the Web App URL!
 *
 * Sheet 1: "Reviews"       -> Date | Staff_Name | Customer_Name | Rating | Comment
 * Sheet 2: "Staff_Summary" -> Auto-calculated metrics + Rating of the Month
 */

const CONFIG = {
  STORE_NAME: '${safeStore}',
  BRANCH_TAG: '${safeBranch}',
  GOOGLE_REVIEW_URL: '${safeGoogleUrl}',
  REVIEWS_SHEET: 'Reviews',
  SUMMARY_SHEET: 'Staff_Summary',
  DEFAULT_STAFF: ${staffJson.replace(/\n/g, '\n  ')},
  MIN_WEIGHT_M: ${m},
  CACHE_KEY: 'SB_TRACKER_DASHBOARD_V1',
  CACHE_TTL_SECONDS: 30, // Fast repeated loads; cleared immediately on every new review
};

/**
 * Serves the fast standalone Web App UI (Index.html).
 * Add ?staff=Priya+Deshmukh for per-staff QR codes.
 * Add ?action=leaderboard to get raw JSON directly via HTTP GET.
 */
function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'leaderboard') {
    return jsonResponse_(getDashboardData(false));
  }
  try {
    const staffParam = (e && e.parameter && e.parameter.staff)
      ? String(e.parameter.staff).trim()
      : '';
    let htmlOutput;
    try {
      htmlOutput = HtmlService.createHtmlOutputFromFile('Index');
    } catch (missingIdx) {
      htmlOutput = HtmlService.createHtmlOutputFromFile('index');
    }
    let html = htmlOutput.getContent();
    html = html.replace('__SB_PRESELECTED_STAFF__', function () { return escapeAttr_(staffParam); });
    html = html.replace('__SB_GOOGLE_REVIEW_URL__', function () { return escapeAttr_(CONFIG.GOOGLE_REVIEW_URL || ''); });
    return HtmlService.createHtmlOutput(html)
      .setTitle(CONFIG.STORE_NAME + ' — Staff Review Tracker')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1');
  } catch (err) {
    return HtmlService.createHtmlOutput(
      '<div style="font-family:system-ui,sans-serif;padding:24px;max-width:480px;margin:40px auto;border:1px solid #E7E3DA;border-radius:12px;">' +
      '<h2 style="margin:0 0 8px;">Setup Required</h2>' +
      '<p style="color:#5C564B;font-size:14px;line-height:1.5;">' + escapeAttr_(String(err.message || err)) + '</p>' +
      '<p style="color:#7E5C1B;font-size:12px;margin-top:12px;">Make sure your HTML file is named exactly <strong>Index</strong> (capital I), then Deploy &rarr; Manage deployments &rarr; Edit &rarr; New version.</p>' +
      '</div>'
    );
  }
}

/**
 * Accepts JSON or form-encoded POST requests from external kiosks,
 * QR pages, or the preview dashboard to append directly to "Reviews".
 */
function doPost(e) {
  try {
    let payload = {};
    if (e && e.postData && e.postData.contents) {
      try {
        payload = JSON.parse(e.postData.contents);
      } catch (err) {
        payload = e.parameter || {};
      }
    } else if (e && e.parameter) {
      payload = e.parameter;
    }

    const action = String(payload.action || '').trim();
    if (action === 'addStaff') {
      return jsonResponse_(addStaffToSheet_(payload.staffName));
    }
    if (action === 'removeStaff') {
      return jsonResponse_(removeStaffFromSheet_(payload.staffName));
    }

    const result = submitReview(payload);
    return jsonResponse_(result);
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err.message || err) });
  }
}

/**
 * Ensures a staff member exists in Staff_Summary Column A (first empty row from row 6)
 * with all dynamic formulas populated. Caller should hold LockService.
 */
function ensureStaffRow_(ss, staffName) {
  let summary = ss.getSheetByName(CONFIG.SUMMARY_SHEET);
  if (!summary) {
    setupSheets();
    summary = ss.getSheetByName(CONFIG.SUMMARY_SHEET);
  }

  const maxCheck = Math.max(35, summary.getLastRow() + 1);
  const values = summary.getRange(6, 1, maxCheck - 5, 1).getValues().flat();

  let firstEmptyRow = -1;
  for (let i = 0; i < values.length; i++) {
    const existing = String(values[i] || '').trim();
    if (existing.toLowerCase() === staffName.toLowerCase()) {
      return { alreadyExists: true, staffName: existing, row: 6 + i };
    }
    if (!existing && firstEmptyRow === -1) {
      firstEmptyRow = 6 + i;
    }
  }

  const targetRow = firstEmptyRow !== -1 ? firstEmptyRow : maxCheck + 1;
  summary.getRange(targetRow, 1).setValue(staffName);

  // Ensure formulas exist on the target row
  summary.getRange(targetRow, 2).setFormula('=IF($A' + targetRow + '="","",COUNTIF(Reviews!$B$2:$B, $A' + targetRow + '))');
  summary.getRange(targetRow, 3).setFormula('=IF(B' + targetRow + '=0,"",AVERAGEIF(Reviews!$B$2:$B, $A' + targetRow + ', Reviews!$D$2:$D))');
  summary.getRange(targetRow, 4).setFormula('=IF($A' + targetRow + '="","",COUNTIFS(Reviews!$B$2:$B, $A' + targetRow + ', Reviews!$A$2:$A, ">="&EOMONTH(TODAY(),-1)+1, Reviews!$A$2:$A, "<="&EOMONTH(TODAY(),0)))');
  summary.getRange(targetRow, 5).setFormula('=IF(D' + targetRow + '=0,"",AVERAGEIFS(Reviews!$D$2:$D, Reviews!$B$2:$B, $A' + targetRow + ', Reviews!$A$2:$A, ">="&EOMONTH(TODAY(),-1)+1, Reviews!$A$2:$A, "<="&EOMONTH(TODAY(),0)))');
  summary.getRange(targetRow, 6).setFormula('=IF(D' + targetRow + '=0,"",ROUND(((D' + targetRow + '*E' + targetRow + ')+($B$2*$B$3))/(D' + targetRow + '+$B$2), 3))');
  summary.getRange(targetRow, 7).setFormula('=IF(F' + targetRow + '="","",RANK(F' + targetRow + ',$F$6:$F$35,0)+COUNTIF($F$6:F' + targetRow + ',F' + targetRow + ')-1)');
  summary.getRange(targetRow, 8).setFormula('=IF(G' + targetRow + '=1,"RATING OF THE MONTH","")');

  return { alreadyExists: false, staffName: staffName, row: targetRow };
}

function addStaffToSheet_(rawName) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const staffName = sanitizeText_(String(rawName || '').trim(), 80);
    if (!staffName) {
      throw new Error('Staff name is required.');
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const res = ensureStaffRow_(ss, staffName);
    CacheService.getScriptCache().remove(CONFIG.CACHE_KEY);
    return {
      ok: true,
      alreadyExists: res.alreadyExists,
      added: !res.alreadyExists,
      staffName: res.staffName,
      row: res.row,
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Removes a staff member's name from Staff_Summary Column A (preserves past Reviews history).
 */
function removeStaffFromSheet_(rawName) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const staffName = String(rawName || '').trim().toLowerCase();
    if (!staffName) {
      throw new Error('Staff name is required.');
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const summary = ss.getSheetByName(CONFIG.SUMMARY_SHEET);
    if (!summary) return { ok: true, removed: false };

    const maxCheck = Math.max(35, summary.getLastRow());
    const values = summary.getRange(6, 1, maxCheck - 5, 1).getValues().flat();
    let removed = false;
    for (let i = 0; i < values.length; i++) {
      if (String(values[i] || '').trim().toLowerCase() === staffName) {
        summary.getRange(6 + i, 1).clearContent();
        removed = true;
      }
    }

    CacheService.getScriptCache().remove(CONFIG.CACHE_KEY);
    return { ok: true, removed: removed };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Called via google.script.run.submitReview(payload) from Index.html
 * Uses LockService so simultaneous showroom submissions never collide.
 */
function submitReview(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(CONFIG.REVIEWS_SHEET);
    if (!sheet) {
      setupSheets();
      sheet = ss.getSheetByName(CONFIG.REVIEWS_SHEET);
    }

    const staffName = sanitizeText_(String(payload.staffName || '').trim(), 80);
    const customerName = sanitizeText_(String(payload.customerName || 'Walk-in Guest').trim() || 'Walk-in Guest', 80);
    const comment = sanitizeText_(String(payload.comment || '').trim(), 400);
    const rating = Number(payload.rating);

    if (!staffName) {
      throw new Error('Please select a staff member.');
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new Error('Rating must be a whole number from 1 to 5.');
    }

    // Store true Date object in Column A so EOMONTH / COUNTIFS formulas work reliably
    const today = new Date();
    const rowDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    // Ensure staff member exists in Staff_Summary so formulas always count this review
    const ensured = ensureStaffRow_(ss, staffName);
    const canonicalStaff = ensured.staffName || staffName;

    sheet.appendRow([rowDate, canonicalStaff, customerName, rating, comment]);

    const lastRow = sheet.getLastRow();
    sheet.getRange(lastRow, 1).setNumberFormat('yyyy-mm-dd');

    // Clear short cache so leaderboard updates immediately
    CacheService.getScriptCache().remove(CONFIG.CACHE_KEY);

    return {
      ok: true,
      message: 'Review saved for ' + canonicalStaff + ' (' + rating + '/5)',
      dashboard: getDashboardData(true),
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Fast cached read of Staff_Summary, current month Rating of the Month,
 * and the latest 8 reviews.
 */
function getDashboardData(bypassCache) {
  const cache = CacheService.getScriptCache();
  if (!bypassCache) {
    const cached = cache.get(CONFIG.CACHE_KEY);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch (err) {
        // Fallback to fresh read
      }
    }
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let reviewsSheet = ss.getSheetByName(CONFIG.REVIEWS_SHEET);
  let summarySheet = ss.getSheetByName(CONFIG.SUMMARY_SHEET);

  if (!reviewsSheet || !summarySheet) {
    setupSheets();
    reviewsSheet = ss.getSheetByName(CONFIG.REVIEWS_SHEET);
    summarySheet = ss.getSheetByName(CONFIG.SUMMARY_SHEET);
  }

  const tz = ss.getSpreadsheetTimeZone() || 'Asia/Kolkata';
  const now = new Date();
  const currentYearMonth = Utilities.formatDate(now, tz, 'yyyy-MM');
  const monthLabel = Utilities.formatDate(now, tz, 'MMMM yyyy');

  // Read minWeightM from Staff_Summary!B2 if customized in the sheet
  const sheetM = Number(summarySheet.getRange('B2').getValue());
  const minWeightM = sheetM > 0 ? sheetM : CONFIG.MIN_WEIGHT_M;

  // Seed staff list from Staff_Summary Column A (row 6 onward)
  const summaryLastRow = Math.max(6, summarySheet.getLastRow());
  const summaryStaffValues = summarySheet
    .getRange(6, 1, summaryLastRow - 5, 1)
    .getValues()
    .flat()
    .map(function (v) { return String(v || '').trim(); })
    .filter(Boolean);

  const staffSet = {};
  (summaryStaffValues.length ? summaryStaffValues : CONFIG.DEFAULT_STAFF).forEach(function (name) {
    staffSet[name] = true;
  });

  // Read all reviews in one fast batch call
  const revLastRow = reviewsSheet.getLastRow();
  const rawReviews = revLastRow > 1
    ? reviewsSheet.getRange(2, 1, revLastRow - 1, 5).getValues()
    : [];

  let monthSum = 0;
  let monthCount = 0;
  const stats = {};
  const recent = [];

  for (let i = 0; i < rawReviews.length; i++) {
    const row = rawReviews[i];
    const staffName = String(row[1] || '').trim();
    const rating = Number(row[3]);
    if (!staffName || isNaN(rating) || rating < 1 || rating > 5) continue;

    staffSet[staffName] = true;
    if (!stats[staffName]) {
      stats[staffName] = { total: 0, sumAll: 0, monthCount: 0, monthSum: 0 };
    }
    stats[staffName].total += 1;
    stats[staffName].sumAll += rating;

    let dateStr = '';
    if (row[0] instanceof Date) {
      dateStr = Utilities.formatDate(row[0], tz, 'yyyy-MM-dd');
    } else {
      dateStr = String(row[0] || '').slice(0, 10);
    }

    if (dateStr.slice(0, 7) === currentYearMonth) {
      stats[staffName].monthCount += 1;
      stats[staffName].monthSum += rating;
      monthCount += 1;
      monthSum += rating;
    }

    recent.push({
      date: dateStr,
      staffName: staffName,
      customerName: String(row[2] || 'Walk-in Guest'),
      rating: rating,
      comment: String(row[4] || ''),
    });
  }

  const globalMonthAvg = monthCount > 0 ? monthSum / monthCount : 0;

  const leaderboard = Object.keys(staffSet).map(function (name) {
    const s = stats[name] || { total: 0, sumAll: 0, monthCount: 0, monthSum: 0 };
    const avgAll = s.total > 0 ? Number((s.sumAll / s.total).toFixed(2)) : null;
    const avgMonth = s.monthCount > 0 ? Number((s.monthSum / s.monthCount).toFixed(2)) : null;
    const weighted = s.monthCount > 0
      ? Number((((s.monthCount * (s.monthSum / s.monthCount)) + (minWeightM * globalMonthAvg)) / (s.monthCount + minWeightM)).toFixed(3))
      : null;

    return {
      staffName: name,
      totalReviews: s.total,
      avgRating: avgAll,
      monthReviews: s.monthCount,
      monthAvg: avgMonth,
      weightedScore: weighted,
      rank: null,
      isChampion: false,
    };
  });

  leaderboard.sort(function (a, b) {
    const aHas = a.weightedScore !== null;
    const bHas = b.weightedScore !== null;
    if (aHas && !bHas) return -1;
    if (!aHas && bHas) return 1;
    if (aHas && bHas) {
      if (Math.abs(b.weightedScore - a.weightedScore) > 1e-9) {
        return b.weightedScore - a.weightedScore;
      }
      if (b.monthReviews !== a.monthReviews) return b.monthReviews - a.monthReviews;
      return (b.monthAvg || 0) - (a.monthAvg || 0);
    }
    return b.totalReviews - a.totalReviews;
  });

  let rank = 1;
  leaderboard.forEach(function (item) {
    if (item.weightedScore !== null) {
      item.rank = rank;
      if (rank === 1) item.isChampion = true;
      rank += 1;
    }
  });

  const payload = {
    ok: true,
    storeName: CONFIG.STORE_NAME,
    branchTag: CONFIG.BRANCH_TAG,
    monthLabel: monthLabel,
    minWeightM: minWeightM,
    globalMonthAvg: monthCount > 0 ? Number(globalMonthAvg.toFixed(2)) : 0,
    totalMonthReviews: monthCount,
    totalAllReviews: rawReviews.length,
    staffList: Object.keys(staffSet).sort(),
    champion: leaderboard.find(function (x) { return x.isChampion; }) || null,
    leaderboard: leaderboard,
    recentReviews: recent.slice(-8).reverse(),
    updatedAt: Utilities.formatDate(now, tz, 'dd MMM, hh:mm a'),
  };

  try {
    cache.put(CONFIG.CACHE_KEY, JSON.stringify(payload), CONFIG.CACHE_TTL_SECONDS);
  } catch (err) {
    // Ignore cache size limits safely
  }

  return payload;
}

/**
 * ONE-CLICK SETUP: Run this function once from the Apps Script Editor!
 * Creates "Reviews" and "Staff_Summary" with all dynamic formulas & formatting.
 */
function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  // --- Sheet 1: Reviews ---
  let reviews = ss.getSheetByName(CONFIG.REVIEWS_SHEET);
  if (!reviews) {
    reviews = ss.insertSheet(CONFIG.REVIEWS_SHEET);
  }
  if (reviews.getLastRow() === 0) {
    reviews.getRange(1, 1, 1, 5).setValues([
      ['Date', 'Staff_Name', 'Customer_Name', 'Rating', 'Comment']
    ]);
    reviews.getRange('A1:E1')
      .setFontWeight('bold')
      .setBackground('#1C1A17')
      .setFontColor('#FAF9F6');
    reviews.setFrozenRows(1);
    reviews.setColumnWidth(1, 120);
    reviews.setColumnWidth(2, 180);
    reviews.setColumnWidth(3, 180);
    reviews.setColumnWidth(4, 90);
    reviews.setColumnWidth(5, 360);
    reviews.getRange('A2:A').setNumberFormat('yyyy-mm-dd');
  }

  // --- Sheet 2: Staff_Summary ---
  let summary = ss.getSheetByName(CONFIG.SUMMARY_SHEET);
  if (!summary) {
    summary = ss.insertSheet(CONFIG.SUMMARY_SHEET);
  }
  summary.clearContents();

  // Title & Config block
  summary.getRange('A1:H1').merge().setValue(CONFIG.STORE_NAME + ' — Staff Performance & Rating of the Month');
  summary.getRange('A1')
    .setFontWeight('bold')
    .setFontSize(13)
    .setBackground('#1C1A17')
    .setFontColor('#D4AF5A');

  summary.getRange('A2').setValue('Min Review Weight (m)').setFontWeight('bold');
  summary.getRange('B2').setValue(CONFIG.MIN_WEIGHT_M).setNumberFormat('0');
  summary.getRange('A3').setValue('Showroom Monthly Avg (C)').setFontWeight('bold');
  summary.getRange('B3').setFormula(
    '=IFERROR(AVERAGEIFS(Reviews!$D$2:$D, Reviews!$A$2:$A, ">="&EOMONTH(TODAY(),-1)+1, Reviews!$A$2:$A, "<="&EOMONTH(TODAY(),0)), 0)'
  ).setNumberFormat('0.00');

  // Dynamic Rating of the Month Banner
  summary.getRange('D2').setValue('RATING OF THE MONTH:').setFontWeight('bold');
  summary.getRange('E2').setFormula('=IFERROR(INDEX(A6:A35, MATCH(1, G6:G35, 0)), "No reviews this month")')
    .setFontWeight('bold')
    .setBackground('#F6EFE0');
  summary.getRange('F2').setFormula('=IFERROR(INDEX(F6:F35, MATCH(1, G6:G35, 0)), 0)').setNumberFormat('0.000');
  summary.getRange('G2').setFormula('=IFERROR(INDEX(D6:D35, MATCH(1, G6:G35, 0)), 0)').setNumberFormat('0" reviews"');
  summary.getRange('H2').setFormula('=IFERROR(INDEX(E6:E35, MATCH(1, G6:G35, 0)), 0)').setNumberFormat('0.00" ★"');
  summary.getRange('D3').setValue('Active Month:').setFontWeight('bold');
  summary.getRange('E3').setFormula('=TEXT(TODAY(),"mmmm yyyy")');

  // Table Headers (Row 5)
  summary.getRange('A5:H5').setValues([[
    'Staff_Name',
    'Total Reviews',
    'Avg Rating (All-Time)',
    'Current Month Reviews',
    'Current Month Avg',
    'Weighted Monthly Score',
    'Rank',
    'Award Status',
  ]]);
  summary.getRange('A5:H5')
    .setFontWeight('bold')
    .setBackground('#2D2A24')
    .setFontColor('#FAF9F6');
  summary.setFrozenRows(5);

  // Staff names & dynamic formulas (Rows 6..35)
  const startRow = 6;
  const maxRow = 35;
  for (let i = 0; i < CONFIG.DEFAULT_STAFF.length; i++) {
    summary.getRange(startRow + i, 1).setValue(CONFIG.DEFAULT_STAFF[i]);
  }

  for (let r = startRow; r <= maxRow; r++) {
    summary.getRange(r, 2).setFormula('=IF($A' + r + '="","",COUNTIF(Reviews!$B$2:$B, $A' + r + '))');
    summary.getRange(r, 3).setFormula('=IF(B' + r + '=0,"",AVERAGEIF(Reviews!$B$2:$B, $A' + r + ', Reviews!$D$2:$D))');
    summary.getRange(r, 4).setFormula('=IF($A' + r + '="","",COUNTIFS(Reviews!$B$2:$B, $A' + r + ', Reviews!$A$2:$A, ">="&EOMONTH(TODAY(),-1)+1, Reviews!$A$2:$A, "<="&EOMONTH(TODAY(),0)))');
    summary.getRange(r, 5).setFormula('=IF(D' + r + '=0,"",AVERAGEIFS(Reviews!$D$2:$D, Reviews!$B$2:$B, $A' + r + ', Reviews!$A$2:$A, ">="&EOMONTH(TODAY(),-1)+1, Reviews!$A$2:$A, "<="&EOMONTH(TODAY(),0)))');
    summary.getRange(r, 6).setFormula('=IF(D' + r + '=0,"",ROUND(((D' + r + '*E' + r + ')+($B$2*$B$3))/(D' + r + '+$B$2), 3))');
    summary.getRange(r, 7).setFormula('=IF(F' + r + '="","",RANK(F' + r + ',$F$6:$F$35,0)+COUNTIF($F$6:F' + r + ',F' + r + ')-1)');
    summary.getRange(r, 8).setFormula('=IF(G' + r + '=1,"RATING OF THE MONTH","")');
  }

  summary.getRange('C6:C35').setNumberFormat('0.00');
  summary.getRange('E6:E35').setNumberFormat('0.00');
  summary.getRange('F6:F35').setNumberFormat('0.000');
  summary.autoResizeColumns(1, 8);
}

/**
 * Prevents spreadsheet formula injection from customer comments/names.
 */
function sanitizeText_(value, maxLen) {
  let clean = String(value || '').replace(/[\\r\\n]+/g, ' ').slice(0, maxLen);
  if (/^[=+\\-@\\t]/.test(clean)) {
    clean = "'" + clean;
  }
  return clean;
}

function escapeAttr_(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function jsonResponse_(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
}

export function generateIndexHtml(config: TrackerConfig, staffList: string[]): string {
  const safeStore = config.storeName.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const safeBranch = config.branchTag.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const fallbackStaffJson = JSON.stringify(staffList);
  const safeGoogleUrlJson = JSON.stringify(resolveGoogleReviewUrl(config));

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
  <title>${safeStore} — Staff Review Tracker</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #FAF9F6;
      --surface: #FFFFFF;
      --ink: #1C1A17;
      --muted: #6C655A;
      --border: #E7E3DA;
      --gold: #9A7426;
      --gold-soft: #F6EFE0;
      --gold-bright: #D4AF5A;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
      background: var(--bg);
      color: var(--ink);
      line-height: 1.5;
      padding: 20px 16px 48px;
      -webkit-font-smoothing: antialiased;
    }
    .wrap { max-width: 720px; margin: 0 auto; }
    header {
      text-align: center;
      padding: 12px 0 20px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 20px;
    }
    .brand {
      font-family: 'Cormorant Garamond', Georgia, serif;
      font-size: 32px;
      font-weight: 700;
      letter-spacing: -0.01em;
      line-height: 1.1;
    }
    .sub { font-size: 13px; color: var(--muted); margin-top: 4px; }
    .tabs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
      background: #EFECE5;
      padding: 4px;
      border-radius: 10px;
      margin-bottom: 20px;
    }
    .tab-btn {
      border: 0;
      background: transparent;
      padding: 11px 14px;
      font-size: 14px;
      font-weight: 600;
      color: var(--muted);
      border-radius: 7px;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .tab-btn.active {
      background: var(--surface);
      color: var(--ink);
      box-shadow: 0 1px 3px rgba(28, 26, 23, 0.08);
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 22px;
    }
    .champion {
      background: var(--ink);
      color: #FAF9F6;
      border-radius: 12px;
      padding: 20px 22px;
      margin-bottom: 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      flex-wrap: wrap;
    }
    .champ-kicker {
      font-size: 12px;
      color: var(--gold-bright);
      font-weight: 600;
      letter-spacing: 0.02em;
    }
    .champ-name {
      font-family: 'Cormorant Garamond', Georgia, serif;
      font-size: 30px;
      font-weight: 600;
      line-height: 1.15;
      margin-top: 2px;
    }
    .champ-meta { font-size: 13px; color: #C9C3B8; margin-top: 4px; }
    .champ-score { text-align: right; }
    .champ-score strong {
      display: block;
      font-size: 28px;
      font-variant-numeric: tabular-nums;
      color: var(--gold-bright);
      line-height: 1.1;
    }
    .champ-score span { font-size: 12px; color: #C9C3B8; }
    .field { margin-bottom: 18px; }
    label {
      display: block;
      font-size: 13px;
      font-weight: 600;
      margin-bottom: 7px;
      color: var(--ink);
    }
    select, input[type="text"], textarea {
      width: 100%;
      font-family: inherit;
      font-size: 15px;
      color: var(--ink);
      background: #FCFBF9;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 12px 14px;
      outline: none;
      transition: border-color 0.15s ease;
    }
    select:focus, input[type="text"]:focus, textarea:focus {
      border-color: var(--gold);
      background: #FFFFFF;
    }
    textarea { min-height: 84px; resize: vertical; }
    .stars {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 8px;
    }
    .star-btn {
      height: 54px;
      border: 1px solid var(--border);
      background: #FCFBF9;
      border-radius: 8px;
      font-size: 15px;
      font-weight: 700;
      color: var(--muted);
      cursor: pointer;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1px;
      transition: all 0.15s ease;
    }
    .star-btn .glyph { font-size: 17px; line-height: 1; color: #C6B9A0; }
    .star-btn.selected {
      background: var(--gold-soft);
      border-color: var(--gold);
      color: var(--ink);
    }
    .star-btn.selected .glyph { color: var(--gold); }
    .submit-btn {
      width: 100%;
      padding: 14px 18px;
      background: var(--ink);
      color: #FAF9F6;
      border: 0;
      border-radius: 8px;
      font-size: 15px;
      font-weight: 600;
      cursor: pointer;
      transition: opacity 0.15s ease, transform 0.1s ease;
    }
    .submit-btn:hover { opacity: 0.92; }
    .submit-btn:active { transform: scale(0.99); }
    .submit-btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .toast {
      margin-top: 14px;
      padding: 12px 14px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 500;
      display: none;
    }
    .toast.ok { display: block; background: #EEF6F0; color: #165B2F; border: 1px solid #C5DFCD; }
    .toast.err { display: block; background: #FDF0F0; color: #8B1E1E; border: 1px solid #ECC7C7; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th {
      text-align: left;
      font-size: 12px;
      color: var(--muted);
      font-weight: 600;
      padding: 10px 8px;
      border-bottom: 1px solid var(--border);
    }
    th.num, td.num { text-align: right; font-variant-numeric: tabular-nums; }
    td { padding: 13px 8px; border-bottom: 1px solid #F0ECE3; }
    tr:last-child td { border-bottom: 0; }
    .winner-label {
      display: inline-block;
      margin-left: 6px;
      font-size: 11px;
      font-weight: 700;
      color: var(--gold);
    }
    .hide { display: none; }
    .recent { margin-top: 18px; }
    .recent-title { font-size: 13px; font-weight: 600; color: var(--muted); margin-bottom: 10px; }
    .rev-item {
      padding: 11px 0;
      border-bottom: 1px solid #EFECE5;
      font-size: 13px;
    }
    .rev-item:last-child { border-bottom: 0; }
    .rev-head { display: flex; justify-content: space-between; font-weight: 600; }
    .rev-note { color: var(--muted); margin-top: 3px; }
    footer {
      text-align: center;
      margin-top: 24px;
      font-size: 12px;
      color: var(--muted);
    }
  </style>
</head>
<body data-preselected-staff="__SB_PRESELECTED_STAFF__" data-google-review-url="__SB_GOOGLE_REVIEW_URL__">
  <div class="wrap">
    <header>
      <div class="brand">${safeStore}</div>
      <div class="sub">${safeBranch} · Staff Review Tracker · <span id="monthLabel">Current Month</span></div>
    </header>

    <div class="tabs">
      <button type="button" id="tabEntry" class="tab-btn active" onclick="switchTab('entry')">Quick Review</button>
      <button type="button" id="tabBoard" class="tab-btn" onclick="switchTab('board')">Live Leaderboard</button>
    </div>

    <div id="championBox" class="champion hide">
      <div>
        <div class="champ-kicker">Rating of the Month</div>
        <div class="champ-name" id="champName">—</div>
        <div class="champ-meta" id="champMeta">0 reviews</div>
      </div>
      <div class="champ-score">
        <strong id="champScore">0.000</strong>
        <span>Weighted Score</span>
      </div>
    </div>

    <section id="viewEntry" class="card">
      <div id="qrBanner" class="hide" style="margin-bottom:14px;padding:10px 12px;border-radius:8px;background:var(--gold-soft);color:var(--ink);font-size:13px;font-weight:600;text-align:center;"></div>
      <form id="reviewForm" onsubmit="handleSubmit(event)">
        <div class="field">
          <label for="staffName">Staff Member</label>
          <select id="staffName" required>
            <option value="">Select staff member...</option>
          </select>
        </div>

        <div class="field">
          <label>Service Rating (1 to 5)</label>
          <div class="stars" id="starRow">
            <button type="button" class="star-btn" data-val="1" onclick="setRating(1)"><span class="glyph">★</span><span>1</span></button>
            <button type="button" class="star-btn" data-val="2" onclick="setRating(2)"><span class="glyph">★</span><span>2</span></button>
            <button type="button" class="star-btn" data-val="3" onclick="setRating(3)"><span class="glyph">★</span><span>3</span></button>
            <button type="button" class="star-btn" data-val="4" onclick="setRating(4)"><span class="glyph">★</span><span>4</span></button>
            <button type="button" class="star-btn selected" data-val="5" onclick="setRating(5)"><span class="glyph">★</span><span>5</span></button>
          </div>
        </div>

        <div class="field">
          <label for="customerName">Customer Name (Optional)</label>
          <input type="text" id="customerName" placeholder="Your name" maxlength="80" />
        </div>

        <div class="field">
          <label for="comment">Short Feedback (Optional)</label>
          <textarea id="comment" placeholder="How was your showroom experience?" maxlength="400"></textarea>
        </div>

        <button type="submit" id="submitBtn" class="submit-btn">Submit Review</button>
        <div id="toast" class="toast"></div>
        <a id="googleBtn" class="submit-btn hide" target="_top" rel="noopener noreferrer" style="display:none;text-align:center;text-decoration:none;margin-top:10px;background:var(--gold);color:#FFFFFF;">Also Post This Review on Google →</a>
        <button type="button" id="copyGoogleBtn" class="hide" onclick="copyGoogleLink()" style="display:none;width:100%;margin-top:8px;padding:10px;border-radius:10px;border:1px solid var(--border);background:var(--bg);color:var(--muted);font-size:12px;font-weight:600;cursor:pointer;">Copy Google Review Link</button>
      </form>
    </section>

    <section id="viewBoard" class="hide">
      <div class="card">
        <div style="overflow-x:auto;">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Staff</th>
                <th class="num">Month</th>
                <th class="num">Avg</th>
                <th class="num">Weighted</th>
                <th class="num">All-Time</th>
              </tr>
            </thead>
            <tbody id="boardBody">
              <tr><td colspan="6" style="text-align:center;color:var(--muted);padding:24px;">Loading leaderboard...</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card recent">
        <div class="recent-title">Latest Reviews</div>
        <div id="recentList"></div>
      </div>
    </section>

    <footer>
      <span id="metaLine">Weighted monthly formula active (fair count + rating balance)</span>
    </footer>
  </div>

  <script>
    const FALLBACK_STAFF = ${fallbackStaffJson};
    const rawPreStaff = document.body.getAttribute('data-preselected-staff') || '';
    const PRESELECTED_STAFF = rawPreStaff === '__SB_PRESELECTED_STAFF__' ? '' : rawPreStaff;
    const rawGoogleUrl = document.body.getAttribute('data-google-review-url') || '';
    const GOOGLE_REVIEW_URL = (rawGoogleUrl && rawGoogleUrl !== '__SB_GOOGLE_REVIEW_URL__')
      ? rawGoogleUrl
      : ${safeGoogleUrlJson};
    let selectedRating = 5;
    let latestData = null;

    function populateStaff(list) {
      const sel = document.getElementById('staffName');
      const current = sel.value || PRESELECTED_STAFF;
      const items = Array.isArray(list) ? list.slice() : FALLBACK_STAFF.slice();
      sel.innerHTML = '<option value="">Select staff member...</option>';
      let matchedValue = '';
      items.forEach(function (name) {
        const opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        sel.appendChild(opt);
        if (current && name.toLowerCase() === current.toLowerCase()) {
          matchedValue = name;
        }
      });
      if (current && !matchedValue) {
        const extra = document.createElement('option');
        extra.value = current;
        extra.textContent = current;
        sel.appendChild(extra);
        matchedValue = current;
      }
      if (matchedValue) sel.value = matchedValue;
      const banner = document.getElementById('qrBanner');
      if (banner && PRESELECTED_STAFF) {
        banner.textContent = 'Assisted by ' + (matchedValue || PRESELECTED_STAFF);
        banner.classList.remove('hide');
      }
    }

    function setRating(val) {
      selectedRating = val;
      document.querySelectorAll('.star-btn').forEach(function (btn) {
        const n = Number(btn.getAttribute('data-val'));
        btn.classList.toggle('selected', n <= val);
      });
    }

    function switchTab(tab) {
      const isEntry = tab === 'entry';
      document.getElementById('viewEntry').classList.toggle('hide', !isEntry);
      document.getElementById('viewBoard').classList.toggle('hide', isEntry);
      document.getElementById('tabEntry').classList.toggle('active', isEntry);
      document.getElementById('tabBoard').classList.toggle('active', !isEntry);
      if (!isEntry) refreshData(false);
    }

    function showToast(msg, ok) {
      const el = document.getElementById('toast');
      el.className = 'toast ' + (ok ? 'ok' : 'err');
      el.textContent = msg;
      setTimeout(function () { el.className = 'toast'; }, 4000);
    }

    function renderDashboard(data) {
      if (!data || !data.ok) return;
      latestData = data;
      document.getElementById('monthLabel').textContent = data.monthLabel;
      populateStaff(data.staffList);

      const champBox = document.getElementById('championBox');
      if (data.champion) {
        champBox.classList.remove('hide');
        document.getElementById('champName').textContent = data.champion.staffName;
        document.getElementById('champMeta').textContent =
          data.champion.monthReviews + ' reviews · ' + (data.champion.monthAvg || 0).toFixed(2) + ' avg stars · ' + data.monthLabel;
        document.getElementById('champScore').textContent = data.champion.weightedScore.toFixed(3);
      } else {
        champBox.classList.add('hide');
      }

      const tbody = document.getElementById('boardBody');
      if (!data.leaderboard || !data.leaderboard.length) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:20px;">No reviews yet.</td></tr>';
      } else {
        tbody.innerHTML = data.leaderboard.map(function (row) {
          const badge = row.isChampion ? '<span class="winner-label">★ #1</span>' : '';
          return '<tr>' +
            '<td class="num">' + (row.rank || '—') + '</td>' +
            '<td><strong>' + escapeHtml(row.staffName) + '</strong>' + badge + '</td>' +
            '<td class="num">' + row.monthReviews + '</td>' +
            '<td class="num">' + (row.monthAvg !== null ? row.monthAvg.toFixed(2) : '—') + '</td>' +
            '<td class="num"><strong>' + (row.weightedScore !== null ? row.weightedScore.toFixed(3) : '—') + '</strong></td>' +
            '<td class="num">' + row.totalReviews + (row.avgRating !== null ? ' (' + row.avgRating.toFixed(1) + ')' : '') + '</td>' +
          '</tr>';
        }).join('');
      }

      const rec = document.getElementById('recentList');
      if (!data.recentReviews || !data.recentReviews.length) {
        rec.innerHTML = '<div style="color:var(--muted);font-size:13px;">No reviews recorded yet.</div>';
      } else {
        rec.innerHTML = data.recentReviews.map(function (r) {
          return '<div class="rev-item">' +
            '<div class="rev-head"><span>' + escapeHtml(r.staffName) + ' · ' + escapeHtml(r.customerName) + '</span><span>' + r.rating + ' / 5 ★</span></div>' +
            (r.comment ? '<div class="rev-note">' + escapeHtml(r.comment) + '</div>' : '') +
          '</div>';
        }).join('');
      }

      document.getElementById('metaLine').textContent =
        'Updated ' + data.updatedAt + ' · Weight m=' + data.minWeightM + ' · ' + data.totalMonthReviews + ' reviews this month';
    }

    function escapeHtml(s) {
      return String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function refreshData(bypass) {
      if (typeof google === 'undefined' || !google.script || !google.script.run) return;
      google.script.run
        .withSuccessHandler(renderDashboard)
        .getDashboardData(Boolean(bypass));
    }

    function handleSubmit(e) {
      e.preventDefault();
      const staffName = document.getElementById('staffName').value;
      const customerName = document.getElementById('customerName').value.trim();
      const comment = document.getElementById('comment').value.trim();
      if (!staffName) {
        showToast('Please select a staff member.', false);
        return;
      }

      const btn = document.getElementById('submitBtn');
      btn.disabled = true;
      btn.textContent = 'Saving...';

      const payload = { staffName: staffName, customerName: customerName, rating: selectedRating, comment: comment };

      if (typeof google === 'undefined' || !google.script || !google.script.run) {
        setTimeout(function () {
          btn.disabled = false;
          btn.textContent = 'Submit Review';
          showToast('Preview mode: Deploy in Google Apps Script to write directly to Google Sheets.', true);
        }, 300);
        return;
      }

      google.script.run
        .withSuccessHandler(function (res) {
          btn.disabled = false;
          btn.textContent = 'Submit Review';
          if (res && res.ok) {
            if (comment && navigator.clipboard) {
              try { navigator.clipboard.writeText(comment); } catch (clipErr) {}
            }
            document.getElementById('customerName').value = '';
            document.getElementById('comment').value = '';
            setRating(5);
            showToast((res.message || 'Review saved!') + (comment && GOOGLE_REVIEW_URL ? ' Comment copied for Google.' : ''), true);
            if (GOOGLE_REVIEW_URL) {
              const gBtn = document.getElementById('googleBtn');
              gBtn.href = GOOGLE_REVIEW_URL;
              gBtn.style.display = 'block';
              gBtn.classList.remove('hide');
              const cBtn = document.getElementById('copyGoogleBtn');
              cBtn.style.display = 'block';
              cBtn.classList.remove('hide');
            }
            if (res.dashboard) renderDashboard(res.dashboard);
          } else {
            showToast((res && res.error) || 'Could not save review.', false);
          }
        })
        .withFailureHandler(function (err) {
          btn.disabled = false;
          btn.textContent = 'Submit Review';
          showToast(String(err.message || err), false);
        })
        .submitReview(payload);
    }

    function copyGoogleLink() {
      if (!GOOGLE_REVIEW_URL) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(GOOGLE_REVIEW_URL).then(function () {
          showToast('Google Review link copied!', true);
        }).catch(function () {
          showToast(GOOGLE_REVIEW_URL, true);
        });
      } else {
        showToast(GOOGLE_REVIEW_URL, true);
      }
    }

    // Initial instant render
    populateStaff(FALLBACK_STAFF);
    setRating(5);
    refreshData(false);
  </script>
</body>
</html>`;
}
