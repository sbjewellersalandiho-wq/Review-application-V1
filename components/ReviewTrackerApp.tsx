'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Cloud, LogIn, LogOut } from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { QuickEntryView } from './QuickEntryView';
import { QrGoogleHubView } from './QrGoogleHubView';
import { LeaderboardView } from './LeaderboardView';
import { ReviewsLogView } from './ReviewsLogView';
import { ScriptKitView } from './ScriptKitView';
import { SetupGuideView } from './SetupGuideView';
import { useFirebaseAuth } from './FirebaseProvider';
import { db, logOut, OWNER_EMAIL, signInWithGoogle } from '@/lib/firebase';
import {
  handleFirestoreError,
  isQuotaExceededError,
  OperationType,
} from '@/lib/firestore-errors';
import { makeStaffId } from '@/lib/staff-id';
import { computeTrackerSummary, getTodayISO } from '@/lib/scoring';
import { DEFAULT_CONFIG, INITIAL_STAFF_LIST, LEGACY_SAMPLE_STAFF } from '@/lib/seed-data';
import type { QrMode, ReviewEntry, ReviewSource, TabId, TrackerConfig } from '@/lib/types';

const STORAGE_KEY = 'sb_jewellers_baramatikar_tracker_v1';

interface StoredState {
  config: TrackerConfig;
  staffList: string[];
  reviews: ReviewEntry[];
  completedSteps: number[];
}

const NAV_ITEMS: Array<{ id: TabId; label: string }> = [
  { id: 'entry', label: 'Quick Entry' },
  { id: 'qr', label: 'QR & Google' },
  { id: 'leaderboard', label: 'Leaderboard' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'setup', label: 'Setup Guide' },
];

function toConfigPayload(cfg: TrackerConfig) {
  const mode: QrMode =
    cfg.qrMode === 'direct_google' || cfg.qrMode === 'apps_script' ? cfg.qrMode : 'smart_app';
  return {
    storeName: (cfg.storeName || 'SB Jewellers Baramatikar').slice(0, 100),
    branchTag: (cfg.branchTag || '').slice(0, 60),
    minWeightM: Math.max(1, Math.min(50, Number(cfg.minWeightM) || 5)),
    googlePlaceId: (cfg.googlePlaceId || '').slice(0, 120),
    googlePlaceName: (cfg.googlePlaceName || '').slice(0, 120),
    googlePlaceAddress: (cfg.googlePlaceAddress || '').slice(0, 200),
    googleReviewUrl: (cfg.googleReviewUrl || '').slice(0, 300),
    googleMapsReviewsUrl: (cfg.googleMapsReviewsUrl || '').slice(0, 300),
    qrMode: mode,
    webAppUrl: (cfg.webAppUrl || '').slice(0, 300),
    updatedAt: serverTimestamp(),
  };
}

export function ReviewTrackerApp() {
  const { user, authReady, isOwner } = useFirebaseAuth();
  const [activeTab, setActiveTab] = useState<TabId>('entry');
  const [hydrated, setHydrated] = useState(false);
  const [config, setConfig] = useState<TrackerConfig>(DEFAULT_CONFIG);
  const [staffList, setStaffList] = useState<string[]>(INITIAL_STAFF_LIST);
  const [reviews, setReviews] = useState<ReviewEntry[]>([]);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [cloudReady, setCloudReady] = useState(false);
  const [cloudHasConfig, setCloudHasConfig] = useState(true);
  const [syncingLocal, setSyncingLocal] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const [localBackup, setLocalBackup] = useState<{
    config: TrackerConfig;
    staffList: string[];
    reviews: ReviewEntry[];
  }>({ config: DEFAULT_CONFIG, staffList: [], reviews: [] });

  // 1) Hydrate local preferences & pre-login draft from localStorage
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<StoredState>;
          let mergedConfig = DEFAULT_CONFIG;
          if (parsed.config) {
            mergedConfig = { ...DEFAULT_CONFIG, ...parsed.config };
            if (
              mergedConfig.googlePlaceId &&
              mergedConfig.googleReviewUrl &&
              (mergedConfig.googleReviewUrl.includes('g_mp=') ||
                mergedConfig.googleReviewUrl.includes('/data=!'))
            ) {
              mergedConfig.googleReviewUrl = `https://search.google.com/local/writereview?placeid=${encodeURIComponent(
                mergedConfig.googlePlaceId
              )}`;
            }
            setConfig(mergedConfig);
          }

          const realReviews = Array.isArray(parsed.reviews)
            ? parsed.reviews.filter((r) => !String(r.id || '').startsWith('seed-'))
            : [];
          setReviews(realReviews);

          let cleanedStaff = INITIAL_STAFF_LIST;
          if (Array.isArray(parsed.staffList)) {
            const hasOnlySeedReviews =
              Array.isArray(parsed.reviews) &&
              parsed.reviews.length > 0 &&
              realReviews.length === 0;
            const realReviewStaff = new Set(realReviews.map((r) => r.staffName));
            cleanedStaff = hasOnlySeedReviews
              ? parsed.staffList.filter((name) => !LEGACY_SAMPLE_STAFF.has(name))
              : parsed.staffList.filter(
                  (name) => !LEGACY_SAMPLE_STAFF.has(name) || realReviewStaff.has(name)
                );
            setStaffList(cleanedStaff);
          } else {
            setStaffList(INITIAL_STAFF_LIST);
          }

          setLocalBackup({
            config: mergedConfig,
            staffList: cleanedStaff,
            reviews: realReviews,
          });

          if (Array.isArray(parsed.completedSteps)) {
            setCompletedSteps(parsed.completedSteps);
          }
        }
      } catch {
        setStaffList(INITIAL_STAFF_LIST);
        setReviews([]);
      } finally {
        setHydrated(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // 2) Live Firestore sync when verified owner is signed in
  useEffect(() => {
    if (!authReady || !isOwner || !hydrated) {
      return;
    }

    let cancelled = false;

    // One-time config read
    getDoc(doc(db, 'store_config', 'main'))
      .then((snap) => {
        if (cancelled) return;
        if (snap.exists()) {
          const d = snap.data();
          setCloudHasConfig(true);
          setConfig((prev) => ({
            ...prev,
            storeName: String(d.storeName || prev.storeName),
            branchTag: String(d.branchTag ?? prev.branchTag),
            minWeightM: Number(d.minWeightM) || prev.minWeightM,
            googlePlaceId: String(d.googlePlaceId ?? ''),
            googlePlaceName: String(d.googlePlaceName ?? ''),
            googlePlaceAddress: String(d.googlePlaceAddress ?? ''),
            googleReviewUrl: String(d.googleReviewUrl ?? ''),
            googleMapsReviewsUrl: String(d.googleMapsReviewsUrl ?? ''),
            qrMode:
              d.qrMode === 'direct_google' || d.qrMode === 'apps_script'
                ? d.qrMode
                : 'smart_app',
            webAppUrl: String(d.webAppUrl ?? ''),
          }));
        } else {
          setCloudHasConfig(false);
        }
      })
      .catch((err) => {
        if (isQuotaExceededError(err)) {
          setQuotaExceeded(true);
          return;
        }
        handleFirestoreError(err, OperationType.GET, 'store_config/main');
      });

    // Live staff listener (bounded)
    const staffQuery = query(collection(db, 'staff'), limit(100));
    const unsubStaff = onSnapshot(
      staffQuery,
      (snap) => {
        const names: string[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data();
          if (data.active !== false && typeof data.name === 'string' && data.name.trim()) {
            names.push(data.name.trim());
          }
        });
        names.sort((a, b) => a.localeCompare(b));
        setStaffList(names);
        setCloudReady(true);
      },
      (error) => {
        if (isQuotaExceededError(error)) {
          setQuotaExceeded(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'staff');
      }
    );

    // Live reviews listener (bounded)
    const reviewsQuery = query(
      collection(db, 'reviews'),
      orderBy('createdAt', 'desc'),
      limit(500)
    );
    const unsubReviews = onSnapshot(
      reviewsQuery,
      (snap) => {
        const items: ReviewEntry[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          const ts =
            d.createdAt && typeof d.createdAt.toMillis === 'function'
              ? d.createdAt.toMillis()
              : Date.now();
          items.push({
            id: docSnap.id,
            date: String(d.date || getTodayISO()),
            staffName: String(d.staffName || ''),
            customerName: String(d.customerName || 'Walk-in Guest'),
            rating: Number(d.rating) || 5,
            comment: String(d.comment || ''),
            createdAt: ts,
            source: (d.source as ReviewSource) || 'manual',
            googleReviewId: d.googleReviewId ? String(d.googleReviewId) : undefined,
          });
        });
        setReviews(items);
      },
      (error) => {
        if (isQuotaExceededError(error)) {
          setQuotaExceeded(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'reviews');
      }
    );

    return () => {
      cancelled = true;
      unsubStaff();
      unsubReviews();
    };
  }, [authReady, isOwner, hydrated]);

  // 3) Persist localStorage mirror safely
  useEffect(() => {
    if (!hydrated) return;
    try {
      const payload: StoredState = { config, staffList, reviews, completedSteps };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors cleanly
    }
  }, [hydrated, config, staffList, reviews, completedSteps]);

  const summary = useMemo(
    () => computeTrackerSummary(staffList, reviews, config.minWeightM),
    [staffList, reviews, config.minWeightM]
  );

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }

  async function persistCloudConfig(nextConfig: TrackerConfig) {
    if (!isOwner) return;
    try {
      await setDoc(doc(db, 'store_config', 'main'), toConfigPayload(nextConfig));
      setCloudHasConfig(true);
    } catch (error) {
      if (isQuotaExceededError(error)) {
        setQuotaExceeded(true);
        showToast('Cloud quota reached. Changes saved locally.');
        return;
      }
      handleFirestoreError(error, OperationType.WRITE, 'store_config/main');
    }
  }

  function handleUpdateConfig(patch: Partial<TrackerConfig>) {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      if (isOwner) {
        void persistCloudConfig(next);
      }
      return next;
    });
  }

  async function handleSignIn() {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch {
      showToast('Sign-in cancelled or blocked by popup blocker.');
    } finally {
      setSigningIn(false);
    }
  }

  async function handleSyncLocalToCloud() {
    if (!isOwner) return;
    setSyncingLocal(true);
    try {
      const backup = localBackup;
      await setDoc(doc(db, 'store_config', 'main'), toConfigPayload(backup.config));
      setCloudHasConfig(true);

      if (backup.staffList.length > 0) {
        const batch = writeBatch(db);
        for (const name of backup.staffList.slice(0, 50)) {
          const staffId = makeStaffId(name);
          batch.set(doc(db, 'staff', staffId), {
            name: name.slice(0, 80),
            active: true,
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      showToast('Synced showroom setup & staff roster to live Cloud!');
    } catch (error) {
      if (isQuotaExceededError(error)) {
        setQuotaExceeded(true);
        return;
      }
      handleFirestoreError(error, OperationType.WRITE, 'store_config/main');
    } finally {
      setSyncingLocal(false);
    }
  }

  async function handleAddReview(entry: {
    staffName: string;
    customerName: string;
    rating: number;
    comment: string;
  }) {
    const safeCustomer = (entry.customerName || 'Walk-in Guest').slice(0, 80);
    const safeComment = (entry.comment || '').slice(0, 400);
    const safeRating = Math.max(1, Math.min(5, Math.round(entry.rating)));
    const today = getTodayISO();

    if (isOwner) {
      const staffId = makeStaffId(entry.staffName);
      const revRef = doc(collection(db, 'reviews'));
      try {
        // Ensure staff exists in Cloud first
        const staffSnap = await getDoc(doc(db, 'staff', staffId));
        if (!staffSnap.exists()) {
          await setDoc(doc(db, 'staff', staffId), {
            name: entry.staffName.slice(0, 80),
            active: true,
            createdAt: serverTimestamp(),
          });
        }
        await setDoc(revRef, {
          staffId,
          staffName: entry.staffName.slice(0, 80),
          customerName: safeCustomer,
          rating: safeRating,
          comment: safeComment,
          date: today,
          source: 'manual',
          createdAt: serverTimestamp(),
        });
        showToast('Saved live to Cloud leaderboard.');
      } catch (error) {
        if (isQuotaExceededError(error)) {
          setQuotaExceeded(true);
          return;
        }
        handleFirestoreError(error, OperationType.CREATE, `reviews/${revRef.id}`);
      }
    } else {
      const newEntry: ReviewEntry = {
        id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        date: today,
        staffName: entry.staffName,
        customerName: safeCustomer,
        rating: safeRating,
        comment: safeComment,
        createdAt: Date.now(),
        source: 'manual',
      };
      setReviews((prev) => [newEntry, ...prev]);
    }

    // Optional mirror to user's Google Apps Script Web App URL if configured
    const endpoint = config.webAppUrl.trim();
    if (endpoint) {
      try {
        await fetch(endpoint, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(entry),
        });
      } catch {
        // Non-blocking
      }
    }
  }

  async function handleImportGoogleReview(entry: {
    staffName: string;
    customerName: string;
    rating: number;
    comment: string;
    date: string;
    googleReviewId: string;
  }) {
    if (reviews.some((r) => r.googleReviewId === entry.googleReviewId)) {
      return;
    }

    if (isOwner) {
      const staffId = makeStaffId(entry.staffName);
      const revRef = doc(collection(db, 'reviews'));
      try {
        const staffSnap = await getDoc(doc(db, 'staff', staffId));
        if (!staffSnap.exists()) {
          await setDoc(doc(db, 'staff', staffId), {
            name: entry.staffName.slice(0, 80),
            active: true,
            createdAt: serverTimestamp(),
          });
        }
        await setDoc(revRef, {
          staffId,
          staffName: entry.staffName.slice(0, 80),
          customerName: (entry.customerName || 'Google Reviewer').slice(0, 80),
          rating: Math.max(1, Math.min(5, Math.round(entry.rating))),
          comment: (entry.comment || '').slice(0, 400),
          date: entry.date,
          source: 'google_import',
          googleReviewId: entry.googleReviewId.slice(0, 160),
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        if (isQuotaExceededError(error)) {
          setQuotaExceeded(true);
          return;
        }
        handleFirestoreError(error, OperationType.CREATE, `reviews/${revRef.id}`);
      }
      return;
    }

    const imported: ReviewEntry = {
      id: `goog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: entry.date,
      staffName: entry.staffName,
      customerName: entry.customerName,
      rating: entry.rating,
      comment: entry.comment,
      createdAt: Date.now(),
      source: 'google_import',
      googleReviewId: entry.googleReviewId,
    };
    setReviews((prev) => [imported, ...prev]);
  }

  async function handleDeleteReview(id: string) {
    if (isOwner) {
      try {
        await deleteDoc(doc(db, 'reviews', id));
        showToast('Deleted review from Cloud.');
      } catch (error) {
        if (isQuotaExceededError(error)) {
          setQuotaExceeded(true);
          return;
        }
        handleFirestoreError(error, OperationType.DELETE, `reviews/${id}`);
      }
      return;
    }
    setReviews((prev) => prev.filter((r) => r.id !== id));
    showToast('Removed review entry.');
  }

  async function syncStaffAction(action: 'addStaff' | 'removeStaff', name: string) {
    const endpoint = config.webAppUrl.trim();
    if (!endpoint) return;
    try {
      await fetch(endpoint, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, staffName: name }),
      });
    } catch {
      // Non-blocking optional Google Sheet mirror
    }
  }

  async function handleAddStaff(name: string) {
    const clean = name.trim().slice(0, 80);
    if (!clean) return;

    if (isOwner) {
      const staffId = makeStaffId(clean);
      try {
        if (!cloudHasConfig) {
          await setDoc(doc(db, 'store_config', 'main'), toConfigPayload(config));
          setCloudHasConfig(true);
        }
        await setDoc(doc(db, 'staff', staffId), {
          name: clean,
          active: true,
          createdAt: serverTimestamp(),
        });
        showToast(`Added ${clean} — Cloud QR code is live & ready!`);
      } catch (error) {
        if (isQuotaExceededError(error)) {
          setQuotaExceeded(true);
          return;
        }
        handleFirestoreError(error, OperationType.CREATE, `staff/${staffId}`);
      }
    } else {
      setStaffList((prev) => [...prev, clean]);
    }
    void syncStaffAction('addStaff', clean);
  }

  async function handleRemoveStaff(name: string) {
    if (isOwner) {
      const staffId = makeStaffId(name);
      try {
        await deleteDoc(doc(db, 'staff', staffId));
        showToast(`Removed ${name} from Cloud roster.`);
      } catch (error) {
        if (isQuotaExceededError(error)) {
          setQuotaExceeded(true);
          return;
        }
        handleFirestoreError(error, OperationType.DELETE, `staff/${staffId}`);
      }
    } else {
      setStaffList((prev) => prev.filter((s) => s !== name));
      showToast(`Removed ${name} from active roster.`);
    }
    void syncStaffAction('removeStaff', name);
  }

  async function handleClearAllReviews() {
    if (isOwner) {
      try {
        const batch = writeBatch(db);
        for (const r of reviews) {
          batch.delete(doc(db, 'reviews', r.id));
        }
        await batch.commit();
        showToast('All reviews deleted from Cloud.');
      } catch (error) {
        if (isQuotaExceededError(error)) {
          setQuotaExceeded(true);
          return;
        }
        handleFirestoreError(error, OperationType.DELETE, 'reviews');
      }
      return;
    }
    setReviews([]);
    showToast('All reviews deleted.');
  }

  function handleToggleStep(idx: number) {
    setCompletedSteps((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#1C1A17]">
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm print:hidden">
          <span>
            Cloud daily free quota reached. It resets automatically at midnight Pacific time.
          </span>
        </div>
      )}

      {/* Top Bar Contract: 3 zones, gap-8, single-line wordmark + nav links + auth/CTA */}
      <header className="sticky top-0 z-30 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-[#E7E3DA] print:hidden">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Google-colored SB logo + brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('entry')}
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer text-left min-w-0"
          >
            <span className="w-9 h-9 rounded-lg bg-white border border-[#E7E3DA] p-0.5 shrink-0 flex items-center justify-center overflow-hidden">
              <Image
                src="/images/sb-logo-google.png"
                alt="SB Jewellers Baramatikar logo"
                width={32}
                height={32}
                className="w-full h-full object-contain"
                referrerPolicy="no-referrer"
              />
            </span>
            <span className="font-serif text-lg sm:text-2xl font-bold tracking-tight text-[#1C1A17] truncate max-w-[175px] sm:max-w-none">
              {config.storeName || 'SB Jewellers Baramatikar'}
            </span>
          </button>

          {/* Zone 2: Clean single-line text nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                    active
                      ? 'text-[#1C1A17] border-[#9A7426]'
                      : 'text-[#6C655A] border-transparent hover:text-[#1C1A17]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Owner Sign-In / Sign-Out */}
          <div className="flex items-center gap-2 shrink-0">
            {isOwner ? (
              <button
                type="button"
                onClick={() => void logOut()}
                title={`Signed in as ${user?.email || OWNER_EMAIL}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#D6D0C4] bg-white text-[#1C1A17] hover:bg-[#F5F2EC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Cloud size={13} className="text-[#165B2F]" />
                <span className="hidden sm:inline">Live</span>
                <LogOut size={12} className="text-[#6C655A]" />
              </button>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={handleSignIn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1C1A17] text-[#FAF9F6] hover:bg-[#312D27] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn size={13} />
                <span>{signingIn ? 'Signing in...' : 'Owner Sign In'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Compact mobile tab strip */}
        <div className="md:hidden border-t border-[#EFECE5] overflow-x-auto">
          <div className="flex items-center gap-5 px-5 h-10 text-xs font-medium">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`h-full whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#1C1A17] border-[#9A7426]'
                      : 'text-[#6C655A] border-transparent'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Subtle Owner Sign-In / Sync Banner */}
      {hydrated && authReady && !isOwner && (
        <div className="max-w-[1280px] w-full mx-auto px-5 sm:px-6 pt-5 print:hidden">
          <div className="rounded-xl bg-[#FDF6E7] border border-[#E6D0A1] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#6B4E12]">
            <div>
              <strong>One-click Live Cloud Sync:</strong> Sign in with{' '}
              <span className="font-mono">{OWNER_EMAIL}</span> so every customer QR scan saves
              straight to your live leaderboard automatically (no Apps Script needed).
              {user && !isOwner && (
                <span className="block text-[#8B1E1E] mt-0.5">
                  Currently signed in as {user.email}. Please switch to {OWNER_EMAIL}.
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={signingIn}
              onClick={handleSignIn}
              className="px-4 py-2 rounded-lg bg-[#1C1A17] text-[#FAF9F6] text-xs font-semibold hover:bg-[#312D27] whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
            >
              {signingIn ? 'Opening...' : 'Sign in with Google'}
            </button>
          </div>
        </div>
      )}

      {hydrated &&
        isOwner &&
        cloudReady &&
        !cloudHasConfig &&
        (localBackup.staffList.length > 0 ||
          Boolean(localBackup.config.googlePlaceId)) && (
          <div className="max-w-[1280px] w-full mx-auto px-5 sm:px-6 pt-5 print:hidden">
            <div className="rounded-xl bg-[#EEF6F0] border border-[#B7D8C1] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#165B2F]">
              <div>
                <strong>Sync your existing setup to Live Cloud:</strong> Save your{' '}
                {localBackup.staffList.length} staff member(s) and Google listing so
                their QR codes work immediately on every customer phone.
              </div>
              <button
                type="button"
                disabled={syncingLocal}
                onClick={handleSyncLocalToCloud}
                className="px-4 py-2 rounded-lg bg-[#165B2F] text-white text-xs font-semibold hover:bg-[#114824] whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
              >
                {syncingLocal ? 'Syncing...' : 'Sync to Cloud Now'}
              </button>
            </div>
          </div>
        )}

      {/* Main Content */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-5 sm:px-6 py-8 sm:py-10">
        {!hydrated ? (
          <div className="space-y-6 animate-pulse">
            <div className="h-64 rounded-xl bg-[#EFECE5]" />
            <div className="h-20 rounded-xl bg-[#EFECE5]" />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="h-96 rounded-xl bg-[#EFECE5]" />
              <div className="h-96 rounded-xl bg-[#EFECE5]" />
            </div>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === 'entry' && (
                <QuickEntryView
                  config={config}
                  staffList={staffList}
                  summary={summary}
                  reviews={reviews}
                  onAddReview={handleAddReview}
                  onNavigate={setActiveTab}
                />
              )}
              {activeTab === 'qr' && (
                <QrGoogleHubView
                  config={config}
                  staffList={staffList}
                  reviews={reviews}
                  summary={summary}
                  isOwner={isOwner}
                  onUpdateConfig={handleUpdateConfig}
                  onImportGoogleReview={handleImportGoogleReview}
                  onQuotaExceeded={() => setQuotaExceeded(true)}
                  onToast={showToast}
                />
              )}
              {activeTab === 'leaderboard' && (
                <LeaderboardView
                  config={config}
                  summary={summary}
                  staffList={staffList}
                  onChangeWeightM={(m) => handleUpdateConfig({ minWeightM: m })}
                  onAddStaff={handleAddStaff}
                  onRemoveStaff={handleRemoveStaff}
                  onToast={showToast}
                />
              )}
              {activeTab === 'reviews' && (
                <ReviewsLogView
                  reviews={reviews}
                  staffList={staffList}
                  currentYearMonth={summary.currentYearMonth}
                  onDeleteReview={handleDeleteReview}
                  onClearAll={handleClearAllReviews}
                  onToast={showToast}
                />
              )}
              {activeTab === 'kit' && (
                <ScriptKitView
                  config={config}
                  staffList={staffList}
                  reviews={reviews}
                  summary={summary}
                  onUpdateConfig={handleUpdateConfig}
                  onToast={showToast}
                />
              )}
              {activeTab === 'setup' && (
                <SetupGuideView
                  config={config}
                  completedSteps={completedSteps}
                  onToggleStep={handleToggleStep}
                  onUpdateConfig={handleUpdateConfig}
                  onNavigate={setActiveTab}
                  onToast={showToast}
                />
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E7E3DA] bg-[#FAF9F6] print:hidden">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#7A7367]">
          <div>
            {config.storeName} · {config.branchTag} · Staff Review Tracker
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('qr')}
              className="hover:text-[#1C1A17] transition-colors cursor-pointer"
            >
              Staff QR Codes
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('kit')}
              className="hover:text-[#1C1A17] transition-colors cursor-pointer"
            >
              Apps Script Kit
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('setup')}
              className="hover:text-[#1C1A17] transition-colors cursor-pointer"
            >
              Setup Guide
            </button>
          </div>
        </div>
      </footer>

      {/* Toast Feedback */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.16 }}
            role="status"
            className="fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-lg bg-[#1C1A17] text-[#FAF9F6] text-xs font-medium shadow-lg border border-[#3B362E] flex items-center gap-2 print:hidden"
          >
            <Check size={14} className="text-[#D4AF5A] shrink-0" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
