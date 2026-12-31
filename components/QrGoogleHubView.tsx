'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Image from 'next/image';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Printer,
  RefreshCw,
  Search,
  Unlink,
  UserPlus,
} from 'lucide-react';
import { StarDisplay } from './StarRating';
import {
  buildStaffQrUrl,
  downloadStaffStandeePng,
  generateQrDataUrl,
  getCleanGoogleReviewUrl,
  isPrivatePreviewOrigin,
  suggestStaffForGoogleReview,
} from '@/lib/qr-card';
import type {
  GooglePlaceCandidate,
  GoogleReviewItem,
  QrMode,
  ReviewEntry,
  TrackerConfig,
  TrackerSummary,
} from '@/lib/types';

interface QrGoogleHubViewProps {
  config: TrackerConfig;
  staffList: string[];
  reviews: ReviewEntry[];
  summary: TrackerSummary;
  isOwner: boolean;
  onUpdateConfig: (patch: Partial<TrackerConfig>) => void;
  onImportGoogleReview: (entry: {
    staffName: string;
    customerName: string;
    rating: number;
    comment: string;
    date: string;
    googleReviewId: string;
  }) => void;
  onQuotaExceeded: () => void;
  onToast: (msg: string) => void;
}

export function QrGoogleHubView({
  config,
  staffList,
  reviews,
  summary,
  isOwner,
  onUpdateConfig,
  onImportGoogleReview,
  onQuotaExceeded,
  onToast,
}: QrGoogleHubViewProps) {
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => ''
  );
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [copiedStaff, setCopiedStaff] = useState<string | null>(null);

  // Easy Google connection state
  const [searchQuery, setSearchQuery] = useState(
    config.googlePlaceName || config.storeName || 'SB Jewellers Baramatikar'
  );
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<GooglePlaceCandidate[]>([]);
  const [manualUrl, setManualUrl] = useState(config.googleReviewUrl);

  // Live Google reviews fetch state
  const [fetchingReviews, setFetchingReviews] = useState(false);
  const [reviewsError, setReviewsError] = useState<string | null>(null);
  const [googleReviews, setGoogleReviews] = useState<GoogleReviewItem[]>([]);
  const [googleStats, setGoogleStats] = useState<{
    rating: number | null;
    count: number;
    fetchedAt: string;
  } | null>(null);
  const [assignedMap, setAssignedMap] = useState<Record<string, string>>({});

  // Inline Apps Script /exec URL tester state
  const [webAppDraft, setWebAppDraft] = useState(config.webAppUrl);
  const [testingScript, setTestingScript] = useState(false);
  const [scriptTestResult, setScriptTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Generate local QR data URLs whenever staff list, mode, or URLs change
  useEffect(() => {
    if (!origin) return;
    let cancelled = false;
    (async () => {
      const next: Record<string, string> = {};
      for (const name of staffList) {
        try {
          const target = buildStaffQrUrl(name, config, origin);
          next[name] = await generateQrDataUrl(target, 480);
        } catch {
          next[name] = '';
        }
      }
      if (!cancelled) setQrMap(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [origin, staffList, config]);

  const importedGoogleIds = new Set(
    reviews.map((r) => r.googleReviewId).filter(Boolean) as string[]
  );
  const recentQrScans = reviews
    .filter((r) => r.source === 'qr_scan')
    .map((r) => ({ staffName: r.staffName, createdAt: r.createdAt }));

  async function handleFindBusiness(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) return;
    setSearching(true);
    setSearchError(null);
    setCandidates([]);
    try {
      const res = await fetch('/api/google-place/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.quotaExceeded || res.status === 429) {
          onQuotaExceeded();
        }
        setSearchError(data.error || 'Could not search Google Places.');
        return;
      }
      const list = Array.isArray(data.places) ? data.places : [];
      setCandidates(list);
      if (list.length === 0) {
        setSearchError('No matching showroom found. Try adding "Baramati" to your search.');
      }
    } catch {
      setSearchError('Network error while searching Google Places.');
    } finally {
      setSearching(false);
    }
  }

  function handleConnectPlace(place: GooglePlaceCandidate) {
    onUpdateConfig({
      googlePlaceId: place.placeId,
      googlePlaceName: place.name,
      googlePlaceAddress: place.address,
      googleReviewUrl: place.writeAReviewUri,
      googleMapsReviewsUrl: place.reviewsUri || place.googleMapsUri,
    });
    setManualUrl(place.writeAReviewUri);
    setCandidates([]);
    setGoogleStats({
      rating: place.rating,
      count: place.userRatingCount,
      fetchedAt: '',
    });
    onToast(`Connected ${place.name}. Click "Fetch Google Reviews" to load live reviews.`);
  }

  function handleSaveManualUrl(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = manualUrl.trim();
    if (cleaned && !/^https?:\/\//i.test(cleaned)) {
      onToast('Please enter a full Google Review link starting with https://');
      return;
    }
    onUpdateConfig({ googleReviewUrl: cleaned });
    onToast(cleaned ? 'Saved Google Review link for all staff QR codes.' : 'Cleared link.');
  }

  async function handleFetchGoogleReviews() {
    if (!config.googlePlaceId) {
      onToast('First connect your showroom above using "Find on Google".');
      return;
    }
    setFetchingReviews(true);
    setReviewsError(null);
    try {
      const res = await fetch(
        `/api/google-place/reviews?placeId=${encodeURIComponent(config.googlePlaceId)}`
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.quotaExceeded || res.status === 429) {
          onQuotaExceeded();
        }
        setReviewsError(data.error || 'Could not load Google Reviews right now.');
        return;
      }

      const items: GoogleReviewItem[] = Array.isArray(data.reviews) ? data.reviews : [];
      setGoogleReviews(items);
      setGoogleStats({
        rating: data.place?.rating ?? null,
        count: data.place?.userRatingCount ?? 0,
        fetchedAt: new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });

      // Pre-fill smart attribution suggestions
      const nextAssign: Record<string, string> = {};
      for (const item of items) {
        const match = suggestStaffForGoogleReview({
          reviewText: item.text,
          publishTime: item.publishTime,
          staffList,
          recentQrScans,
        });
        if (match.staffName) nextAssign[item.googleReviewId] = match.staffName;
      }
      setAssignedMap(nextAssign);

      onToast(
        items.length
          ? `Fetched ${items.length} live Google Reviews.`
          : 'No public reviews returned by Google for this place yet.'
      );
    } catch {
      setReviewsError('Network error fetching Google Reviews.');
    } finally {
      setFetchingReviews(false);
    }
  }

  function handleCreditReview(item: GoogleReviewItem) {
    const chosenStaff = assignedMap[item.googleReviewId];
    if (!chosenStaff) {
      onToast('Select which staff member assisted this customer first.');
      return;
    }
    const isoDate = item.publishTime
      ? item.publishTime.slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    onImportGoogleReview({
      staffName: chosenStaff,
      customerName: item.authorName,
      rating: item.rating,
      comment: item.text,
      date: isoDate,
      googleReviewId: item.googleReviewId,
    });
    onToast(`Added Google Review by ${item.authorName} under ${chosenStaff}.`);
  }

  async function handleCopyStaffLink(staffName: string) {
    const url = buildStaffQrUrl(staffName, config, origin);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedStaff(staffName);
      onToast(`Copied QR link for ${staffName}.`);
      setTimeout(() => setCopiedStaff((prev) => (prev === staffName ? null : prev)), 2000);
    } catch {
      onToast('Clipboard blocked — copy the link manually.');
    }
  }

  async function handleDownloadStandee(staffName: string) {
    const url = buildStaffQrUrl(staffName, config, origin);
    try {
      await downloadStaffStandeePng({
        storeName: config.storeName,
        branchTag: config.branchTag,
        staffName,
        qrUrl: url,
        hasGoogleLink: Boolean(cleanGoogleUrl),
      });
      onToast(`Downloaded printable QR standee PNG for ${staffName}.`);
    } catch {
      onToast('Could not generate standee PNG.');
    }
  }

  async function handleTestWebApp() {
    const cleaned = webAppDraft.trim();
    if (!cleaned) {
      setScriptTestResult({ ok: false, message: 'Paste your Apps Script /exec URL first.' });
      return;
    }
    setTestingScript(true);
    setScriptTestResult(null);
    try {
      const res = await fetch('/api/apps-script/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: cleaned }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string };
      setScriptTestResult({
        ok: Boolean(data.ok),
        message: data.message || 'Could not verify this URL.',
      });
      if (data.ok) {
        onUpdateConfig({ webAppUrl: cleaned });
        onToast('Apps Script URL verified & connected!');
      }
    } catch {
      setScriptTestResult({ ok: false, message: 'Network error while testing Apps Script URL.' });
    } finally {
      setTestingScript(false);
    }
  }

  function handleSaveWebAppInline(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = webAppDraft.trim();
    if (
      cleaned &&
      !/^https:\/\/script\.google\.com\/(?:a\/[^/]+\/)?macros\/s\/[A-Za-z0-9_-]+\/exec$/i.test(
        cleaned
      )
    ) {
      const msg = cleaned.includes('/dev')
        ? 'Do not use the /dev link. Copy the /exec link from Deploy → New deployment → Web app.'
        : 'Link must start with https://script.google.com/macros/s/ and end with /exec';
      setScriptTestResult({ ok: false, message: msg });
      onToast(msg);
      return;
    }
    onUpdateConfig({ webAppUrl: cleaned });
    setScriptTestResult(null);
    onToast(cleaned ? 'Saved Apps Script /exec URL.' : 'Cleared Apps Script URL.');
  }

  const cleanGoogleUrl = getCleanGoogleReviewUrl(config);

  const qrModes: Array<{ id: QrMode; label: string; hint: string }> = [
    {
      id: 'smart_app',
      label: 'Cloud QR (Best — Zero Setup)',
      hint: 'Every phone scans & saves the review directly under that staff member’s name in your live leaderboard, then opens Google Reviews automatically.',
    },
    {
      id: 'direct_google',
      label: 'Direct Google QR',
      hint: cleanGoogleUrl
        ? 'Opens Google’s review popup directly on every phone (does not auto-count staff name in leaderboard).'
        : 'Connect your showroom above first to enable Direct Google QR.',
    },
    {
      id: 'apps_script',
      label: 'Apps Script QR (Optional)',
      hint: config.webAppUrl
        ? 'Routes QR scans through your custom Google Apps Script /exec link.'
        : 'Optional: paste your deployed Apps Script /exec URL below if you prefer Google Sheets Web App.',
    },
  ];

  const activeModeObj = qrModes.find((m) => m.id === config.qrMode) || qrModes[0];
  const sampleQrUrl = staffList[0] && origin ? buildStaffQrUrl(staffList[0], config, origin) : '';
  const usesPrivatePreview = Boolean(sampleQrUrl && isPrivatePreviewOrigin(sampleQrUrl));

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 print:hidden">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1C1A17]">
            Staff QR Codes &amp; Google Reviews
          </h1>
          <p className="text-sm text-[#6C655A] mt-1 max-w-2xl">
            Give every staff member their own printable Google Review QR code, connect{' '}
            <strong className="text-[#1C1A17]">{config.storeName}</strong> in 1 click, and pull
            live Google Reviews directly into your staff leaderboard.
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#1C1A17] text-[#FAF9F6] hover:bg-[#312D27] transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Printer size={14} />
          <span>Print All QR Cards</span>
        </button>
      </div>

      {/* Section 1: Easy 1-Click Google Business Connection */}
      <section className="bg-white border border-[#E7E3DA] rounded-xl p-6 space-y-5 print:hidden">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#EFECE5]">
          <div>
            <h2 className="text-lg font-semibold text-[#1C1A17]">
              Step 1. Connect Your Google Business Listing
            </h2>
            <p className="text-xs text-[#6C655A] mt-0.5">
              Search your showroom name below to automatically grab your verified Google Review link
              and fetch live customer reviews.
            </p>
          </div>
          {config.googlePlaceId && (
            <button
              type="button"
              onClick={() => {
                onUpdateConfig({
                  googlePlaceId: '',
                  googlePlaceName: '',
                  googlePlaceAddress: '',
                  googleMapsReviewsUrl: '',
                });
                setGoogleReviews([]);
                setGoogleStats(null);
                onToast('Disconnected Google Business Place ID.');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8B1E1E] hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              <Unlink size={13} />
              <span>Disconnect</span>
            </button>
          )}
        </div>

        {/* Connected Showroom Banner */}
        {config.googlePlaceId ? (
          <div className="rounded-lg bg-[#1C1A17] text-[#FAF9F6] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-semibold text-[#D4AF5A]">
                Connected to Google Maps
              </div>
              <div className="font-serif text-2xl font-semibold leading-tight truncate">
                {config.googlePlaceName}
              </div>
              <div className="text-xs text-[#CFC9BC] truncate">{config.googlePlaceAddress}</div>
              {googleStats && (
                <div className="flex items-center gap-2 pt-1 text-xs text-[#E8DFCB] tabular-nums">
                  {googleStats.rating !== null && (
                    <span className="font-mono font-semibold text-[#D4AF5A]">
                      {googleStats.rating.toFixed(1)} ★
                    </span>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{googleStats.count} total Google reviews</span>
                  {googleStats.fetchedAt && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#BEB7A9]">Synced {googleStats.fetchedAt}</span>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={fetchingReviews}
                onClick={handleFetchGoogleReviews}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#D4AF5A] text-[#1C1A17] hover:bg-[#E1BF72] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw size={13} className={fetchingReviews ? 'animate-spin' : ''} />
                <span>{fetchingReviews ? 'Syncing...' : 'Fetch Google Reviews'}</span>
              </button>
              {cleanGoogleUrl && (
                <a
                  href={cleanGoogleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium rounded-lg border border-white/20 text-[#FAF9F6] hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  <span>Open Review Form</span>
                  <ExternalLink size={12} />
                </a>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleFindBusiness} className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1 min-w-0">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A8275]"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Type showroom name, e.g. SB Jewellers Baramatikar Baramati"
                  className="w-full h-11 pl-9 pr-3.5 rounded-lg bg-[#FAF9F6] border border-[#E7E3DA] text-sm text-[#1C1A17] focus:outline-none focus:border-[#9A7426] focus:bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="h-11 px-5 rounded-lg bg-[#1C1A17] text-[#FAF9F6] text-xs font-semibold hover:bg-[#312D27] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {searching ? 'Searching...' : 'Find on Google'}
              </button>
            </div>

            {searchError && (
              <div className="px-3.5 py-2.5 rounded-lg bg-[#FDF0F0] border border-[#ECC7C7] text-xs text-[#8B1E1E]">
                {searchError}
              </div>
            )}

            {candidates.length > 0 && (
              <ul className="divide-y divide-[#EFECE5] border border-[#E7E3DA] rounded-lg overflow-hidden">
                {candidates.map((place) => (
                  <li
                    key={place.placeId}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF9F6]"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-semibold text-[#1C1A17]">{place.name}</div>
                      <div className="text-xs text-[#6C655A] truncate">{place.address}</div>
                      {place.rating !== null && (
                        <div className="flex items-center gap-1.5 text-xs text-[#5C564B] pt-0.5 tabular-nums">
                          <StarDisplay rating={place.rating} size={12} />
                          <span className="font-mono">{place.rating.toFixed(1)}</span>
                          <span>({place.userRatingCount} Google reviews)</span>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleConnectPlace(place)}
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#9A7426] text-white hover:bg-[#7E5C1B] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
                    >
                      Connect This Listing
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </form>
        )}

        {/* Direct Google Review Link Override */}
        <form
          onSubmit={handleSaveManualUrl}
          className="pt-4 border-t border-[#EFECE5] flex flex-col sm:flex-row sm:items-end gap-2.5"
        >
          <div className="flex-1 min-w-0">
            <label
              htmlFor="manual-google-url"
              className="block text-xs font-semibold text-[#5C564B] mb-1.5"
            >
              Direct Google Review Link (auto-filled when connected, or paste your g.page/r/.../review link)
            </label>
            <input
              id="manual-google-url"
              type="url"
              value={manualUrl}
              onChange={(e) => setManualUrl(e.target.value)}
              placeholder="https://g.page/r/YOUR_CODE/review"
              className="w-full h-10 px-3 rounded-lg bg-[#FAF9F6] border border-[#E7E3DA] text-xs font-mono text-[#1C1A17] focus:outline-none focus:border-[#9A7426] focus:bg-white"
            />
          </div>
          <button
            type="submit"
            className="h-10 px-4 rounded-lg border border-[#D6D0C4] bg-white text-xs font-semibold text-[#1C1A17] hover:bg-[#F5F2EC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Save Link
          </button>
        </form>
      </section>

      {/* Section 2: Fetched Live Google Reviews + Staff Attribution */}
      {(googleReviews.length > 0 || reviewsError) && (
        <section className="bg-white border border-[#E7E3DA] rounded-xl overflow-hidden print:hidden">
          <div className="px-6 py-4 border-b border-[#EFECE5] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#1C1A17]">
                Live Google Reviews — Assign to Staff
              </h2>
              <p className="text-xs text-[#6C655A] mt-0.5">
                Auto-matches by staff name mentions and recent QR scan times. Google&rsquo;s public
                API returns up to 5 latest/most relevant reviews per sync.
              </p>
            </div>
            {config.googleMapsReviewsUrl && (
              <a
                href={config.googleMapsReviewsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-medium text-[#7E5C1B] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>View all on Google</span>
                <ExternalLink size={12} />
              </a>
            )}
          </div>

          {reviewsError && (
            <div className="m-5 px-4 py-3 rounded-lg bg-[#FDF0F0] border border-[#ECC7C7] text-xs text-[#8B1E1E]">
              {reviewsError}
            </div>
          )}

          {googleReviews.length > 0 && (
            <ul className="divide-y divide-[#EFECE5]">
              {googleReviews.map((item) => {
                const alreadyAdded = importedGoogleIds.has(item.googleReviewId);
                const match = suggestStaffForGoogleReview({
                  reviewText: item.text,
                  publishTime: item.publishTime,
                  staffList,
                  recentQrScans,
                });
                const selectedStaff = assignedMap[item.googleReviewId] ?? match.staffName ?? '';

                return (
                  <li
                    key={item.googleReviewId}
                    className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-semibold text-[#1C1A17]">{item.authorName}</span>
                        <span aria-hidden="true" className="text-[#C7BFA9]">·</span>
                        <StarDisplay rating={item.rating} size={13} />
                        {item.relativeTime && (
                          <>
                            <span aria-hidden="true" className="text-[#C7BFA9]">·</span>
                            <span className="text-xs text-[#7A7367]">{item.relativeTime}</span>
                          </>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-[#5C564B] leading-relaxed">
                        {item.text || '(Rating submitted without comment text)'}
                      </p>
                      {match.reason && !alreadyAdded && (
                        <div className="text-xs font-medium text-[#7E5C1B]">
                          Auto-suggested: {match.staffName} — {match.reason}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {alreadyAdded ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#165B2F]">
                          <Check size={14} />
                          <span>Credited in Tracker</span>
                        </span>
                      ) : (
                        <>
                          <select
                            aria-label={`Assign staff for review by ${item.authorName}`}
                            value={selectedStaff}
                            onChange={(e) =>
                              setAssignedMap((prev) => ({
                                ...prev,
                                [item.googleReviewId]: e.target.value,
                              }))
                            }
                            className="h-9 px-2.5 rounded-lg bg-[#FAF9F6] border border-[#E7E3DA] text-xs font-medium text-[#1C1A17] focus:outline-none focus:border-[#9A7426]"
                          >
                            <option value="">Select staff...</option>
                            {staffList.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => handleCreditReview(item)}
                            className="h-9 px-3.5 rounded-lg bg-[#1C1A17] text-[#FAF9F6] text-xs font-semibold hover:bg-[#312D27] transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <UserPlus size={13} />
                            <span>Credit Staff</span>
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Section 3: Separate Printable QR Code Card for Each Staff Member */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 print:hidden">
          <div>
            <h2 className="text-lg font-semibold text-[#1C1A17]">
              Step 2. Individual Staff QR Codes ({staffList.length})
            </h2>
            <p className="text-xs text-[#6C655A] mt-0.5">{activeModeObj.hint}</p>
          </div>

          <div className="inline-flex flex-wrap items-center p-1 rounded-lg bg-[#EFECE5] shrink-0">
            {qrModes.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onUpdateConfig({ qrMode: m.id })}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  config.qrMode === m.id
                    ? 'bg-white text-[#1C1A17] shadow-sm'
                    : 'text-[#6C655A] hover:text-[#1C1A17]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {config.qrMode === 'smart_app' && (
          <div
            className={`px-4 py-3 rounded-lg border text-xs leading-relaxed print:hidden ${
              isOwner && origin && !isPrivatePreviewOrigin(origin)
                ? 'bg-[#EEF6F0] border-[#B7D8C1] text-[#165B2F]'
                : 'bg-[#FDF6E7] border-[#E6D0A1] text-[#6B4E12]'
            }`}
          >
            {!isOwner ? (
              <>
                <strong>Sign in first:</strong> Click <strong>Owner Sign In</strong> at the top
                right so your staff list and Google Review link are saved to Live Cloud before
                printing these QR codes.
              </>
            ) : origin && isPrivatePreviewOrigin(origin) ? (
              <>
                <strong>Publish before printing QR codes:</strong> You are inside the private
                preview, so <span className="font-mono">ais-pre</span> returns <strong>404</strong>{' '}
                until the app is published. Click <strong>Publish</strong>, open your live
                published link, and download/print each staff QR from there — it will open cleanly
                on every customer phone.
              </>
            ) : (
              <>
                <strong>Live Cloud QR Active!</strong> No Google Apps Script needed. When any
                customer scans a staff member&rsquo;s QR code, their review saves{' '}
                <strong>directly under that staff member&rsquo;s name</strong> in real time and
                then shows the <strong>Post Review on Google</strong> button with their comment
                already copied.
              </>
            )}
          </div>
        )}

        {config.qrMode === 'direct_google' && (
          <div className="px-4 py-3 rounded-lg bg-[#FAF9F6] border border-[#E7E3DA] text-xs text-[#5C564B] leading-relaxed print:hidden">
            <strong className="text-[#1C1A17]">Note about Direct Google QR:</strong> Direct Google
            QR opens Google&rsquo;s review popup directly — Google does <strong>not</strong> send
            which staff member&rsquo;s QR was scanned back to your leaderboard. For automatic
            staff-wise counting, switch to{' '}
            <strong className="text-[#1C1A17]">Cloud QR (Best — Zero Setup)</strong>.
          </div>
        )}

        {config.qrMode === 'apps_script' && (
          <div className="bg-white border border-[#E7E3DA] rounded-xl p-4 space-y-3 print:hidden">
            <form
              onSubmit={handleSaveWebAppInline}
              className="flex flex-col sm:flex-row sm:items-end gap-2.5"
            >
              <div className="flex-1 min-w-0">
                <label
                  htmlFor="qr-webapp-url"
                  className="block text-xs font-semibold text-[#1C1A17] mb-1"
                >
                  Apps Script Web App URL (<span className="font-mono">/exec</span> — must be
                  deployed with &ldquo;Who has access: Anyone&rdquo;)
                </label>
                <input
                  id="qr-webapp-url"
                  type="url"
                  value={webAppDraft}
                  onChange={(e) => {
                    setWebAppDraft(e.target.value);
                    setScriptTestResult(null);
                  }}
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  className="w-full h-10 px-3 rounded-lg bg-[#FAF9F6] border border-[#E7E3DA] text-xs font-mono text-[#1C1A17] focus:outline-none focus:border-[#9A7426] focus:bg-white"
                />
              </div>
              <button
                type="button"
                disabled={testingScript}
                onClick={handleTestWebApp}
                className="h-10 px-4 rounded-lg border border-[#D6D0C4] bg-white text-xs font-semibold text-[#1C1A17] hover:bg-[#F5F2EC] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {testingScript ? 'Testing...' : 'Test Live'}
              </button>
              <button
                type="submit"
                className="h-10 px-4 rounded-lg bg-[#1C1A17] text-[#FAF9F6] text-xs font-semibold hover:bg-[#312D27] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Save URL
              </button>
            </form>
            {scriptTestResult && (
              <div
                className={`px-3.5 py-2.5 rounded-lg border text-xs leading-relaxed ${
                  scriptTestResult.ok
                    ? 'bg-[#EEF6F0] border-[#B7D8C1] text-[#165B2F]'
                    : 'bg-[#FDF0F0] border-[#ECC7C7] text-[#8B1E1E]'
                }`}
              >
                {scriptTestResult.message}
              </div>
            )}
          </div>
        )}

        {usesPrivatePreview && (
          <div className="px-4 py-3 rounded-lg bg-[#FDF6E7] border border-[#E6D0A1] text-xs text-[#6B4E12] leading-relaxed print:hidden">
            <strong>Important for phone scanning:</strong> This QR currently points to a private
            preview link (<span className="font-mono">ais-dev</span> / localhost) that customer
            phones cannot open directly. Paste your public Apps Script{' '}
            <span className="font-mono">/exec</span> URL above and click{' '}
            <strong>Test Live</strong> (with <strong>Who has access: Anyone</strong>) so every phone
            saves under the staff member&rsquo;s name and then opens Google Reviews.
          </div>
        )}

        {staffList.length === 0 ? (
          <div className="bg-white border border-[#E7E3DA] rounded-xl p-10 text-center space-y-2 print:hidden">
            <div className="text-base font-semibold text-[#1C1A17]">
              No staff QR codes yet
            </div>
            <p className="text-xs text-[#6C655A] max-w-md mx-auto">
              Add your real showroom staff names in the <strong>Leaderboard</strong> tab and each
              staff member&rsquo;s printable QR standee card will appear right here automatically.
            </p>
          </div>
        ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 print:grid-cols-2 print:gap-4">
          {staffList.map((staffName) => {
            const metric = summary.metrics.find((m) => m.staffName === staffName);
            const qrSrc = qrMap[staffName];
            const scanUrl = origin ? buildStaffQrUrl(staffName, config, origin) : '';

            return (
              <article
                key={staffName}
                className="bg-white border border-[#E7E3DA] rounded-xl overflow-hidden flex flex-col break-inside-avoid print:border-[#1C1A17]"
              >
                {/* Luxury Mini Standee Header */}
                <div className="bg-[#1C1A17] px-5 py-3.5 flex items-center justify-center gap-3 text-left">
                  <div className="w-11 h-11 rounded-lg bg-white p-1 shrink-0 flex items-center justify-center">
                    <Image
                      src="/images/sb-logo-google.png"
                      alt="SB Jewellers Baramatikar logo"
                      width={36}
                      height={36}
                      className="w-full h-full object-contain"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="font-serif text-lg font-semibold text-[#D4AF5A] leading-tight truncate">
                      {config.storeName}
                    </div>
                    <div className="text-[11px] text-[#CFC9BC] mt-0.5 truncate">
                      {config.branchTag}
                    </div>
                  </div>
                </div>

                {/* Staff Name & QR */}
                <div className="p-5 flex-1 flex flex-col items-center text-center gap-3">
                  <div>
                    <div className="text-[11px] text-[#7A7367]">Assisted by</div>
                    <h3 className="font-serif text-2xl font-semibold text-[#1C1A17] leading-tight">
                      {staffName}
                    </h3>
                  </div>

                  <div className="p-2 rounded-lg border border-[#EFECE5] bg-white">
                    {qrSrc ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={qrSrc}
                        alt={`QR Code for ${staffName} at ${config.storeName}`}
                        width={208}
                        height={208}
                        className="w-52 h-52 block"
                      />
                    ) : (
                      <div className="w-52 h-52 bg-[#FAF9F6] animate-pulse rounded" />
                    )}
                  </div>

                  <div className="text-xs text-[#5C564B] tabular-nums">
                    {metric?.monthReviews ?? 0} reviews this month
                    {metric?.monthAvgRating !== null && metric?.monthAvgRating !== undefined
                      ? ` · ${metric.monthAvgRating.toFixed(2)} avg`
                      : ''}
                    {metric?.isRatingOfTheMonth ? ' · #1 Month' : ''}
                  </div>

                  {scanUrl && (
                    <div
                      title={scanUrl}
                      className="w-full max-w-[230px] text-[10px] font-mono text-[#8A8275] truncate print:hidden"
                    >
                      {scanUrl}
                    </div>
                  )}

                  <div className="text-[11px] text-[#7E5C1B] font-medium">
                    Scan to rate service &amp; post on Google
                  </div>
                </div>

                {/* Actions (hidden when printing) */}
                <div className="px-4 py-3 bg-[#FAF9F6] border-t border-[#EFECE5] flex items-center justify-between gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={() => handleDownloadStandee(staffName)}
                    className="flex-1 h-9 px-3 rounded-lg bg-[#1C1A17] text-[#FAF9F6] text-xs font-semibold hover:bg-[#312D27] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Download size={13} />
                    <span>PNG Card</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyStaffLink(staffName)}
                    aria-label={`Copy QR link for ${staffName}`}
                    className="h-9 px-3 rounded-lg border border-[#D6D0C4] bg-white text-[#1C1A17] hover:bg-[#F5F2EC] transition-colors inline-flex items-center gap-1 text-xs font-medium cursor-pointer whitespace-nowrap"
                  >
                    {copiedStaff === staffName ? <Check size={13} /> : <Copy size={13} />}
                    <span>Link</span>
                  </button>
                  {scanUrl && (
                    <a
                      href={scanUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Test scan page for ${staffName}`}
                      className="h-9 px-2.5 rounded-lg border border-[#D6D0C4] bg-white text-[#1C1A17] hover:bg-[#F5F2EC] transition-colors inline-flex items-center justify-center"
                    >
                      <ExternalLink size={13} />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
        )}
      </section>
    </div>
  );
}
