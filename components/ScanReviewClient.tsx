'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { ArrowLeft, Check, Copy, ExternalLink, Send } from 'lucide-react';
import { StarSelector } from './StarRating';
import { db } from '@/lib/firebase';
import {
  handleFirestoreError,
  isQuotaExceededError,
  OperationType,
} from '@/lib/firestore-errors';
import { getTodayISO } from '@/lib/scoring';
import { makeStaffId } from '@/lib/staff-id';

const FALLBACK_GOOGLE_PLACE_ID = 'ChIJgzfr5A3FwjsRGXCFh4MvhAY';

interface PublicStoreConfig {
  storeName: string;
  googlePlaceId: string;
  googleReviewUrl: string;
  webAppUrl: string;
}

function normalizeGoogleReviewUrl(rawUrl: string, placeId: string): string {
  const clean = (rawUrl || '').trim();
  if (clean && !clean.includes('g_mp=') && !clean.includes('/data=!')) {
    return clean;
  }
  const pid = (placeId || '').trim() || FALLBACK_GOOGLE_PLACE_ID;
  return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(pid)}`;
}

export function ScanReviewClient() {
  const params = useSearchParams();
  const staffIdParam = (params.get('s') || '').trim();
  const staffNameParam = (params.get('staff') || '').trim();
  const placeIdParam = (params.get('pid') || '').trim();

  const resolvedStaffId = staffIdParam || (staffNameParam ? makeStaffId(staffNameParam) : '');

  const [loading, setLoading] = useState(true);
  const [storeConfig, setStoreConfig] = useState<PublicStoreConfig>({
    storeName: 'SB Jewellers Baramatikar',
    googlePlaceId: placeIdParam || FALLBACK_GOOGLE_PLACE_ID,
    googleReviewUrl: '',
    webAppUrl: '',
  });
  const [staffName, setStaffName] = useState(staffNameParam || '');
  const [staffVerifiedInCloud, setStaffVerifiedInCloud] = useState(false);
  const [notFoundError, setNotFoundError] = useState<string | null>(null);

  const [rating, setRating] = useState(5);
  const [customerName, setCustomerName] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [copiedComment, setCopiedComment] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const cfgSnap = await getDoc(doc(db, 'store_config', 'main'));
        if (active && cfgSnap.exists()) {
          const d = cfgSnap.data();
          setStoreConfig({
            storeName: String(d.storeName || 'SB Jewellers Baramatikar'),
            googlePlaceId: String(d.googlePlaceId || placeIdParam || FALLBACK_GOOGLE_PLACE_ID),
            googleReviewUrl: String(d.googleReviewUrl || ''),
            webAppUrl: String(d.webAppUrl || ''),
          });
        }
      } catch {
        // Fallback defaults still work seamlessly
      }

      if (resolvedStaffId) {
        try {
          const staffSnap = await getDoc(doc(db, 'staff', resolvedStaffId));
          if (!active) return;
          if (staffSnap.exists() && staffSnap.data().active === true) {
            setStaffName(String(staffSnap.data().name || staffNameParam || 'Showroom Staff'));
            setStaffVerifiedInCloud(true);
            setNotFoundError(null);
          } else if (!staffNameParam) {
            setNotFoundError('This QR code is inactive or was removed by the showroom.');
          }
        } catch {
          if (active && !staffNameParam) {
            setNotFoundError('Unable to load staff profile right now. Please try again.');
          }
        }
      } else {
        if (active) {
          setNotFoundError('Missing staff code in QR link.');
        }
      }

      if (active) setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [resolvedStaffId, staffNameParam, placeIdParam]);

  const googleUrl = normalizeGoogleReviewUrl(
    storeConfig.googleReviewUrl,
    storeConfig.googlePlaceId
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!staffVerifiedInCloud || !resolvedStaffId || !staffName) {
      setSubmitError('This staff QR code is not active in the showroom tracker yet.');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    const safeCustomer = (customerName.trim() || 'Walk-in Guest').slice(0, 80);
    const safeComment = comment.trim().slice(0, 400);
    const safeRating = Math.max(1, Math.min(5, Math.round(rating)));
    const reviewDocRef = doc(collection(db, 'reviews'));

    try {
      await setDoc(reviewDocRef, {
        staffId: resolvedStaffId,
        staffName: staffName.slice(0, 80),
        customerName: safeCustomer,
        rating: safeRating,
        comment: safeComment,
        date: getTodayISO(),
        source: 'qr_scan',
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      if (isQuotaExceededError(error)) {
        setSubmitError(
          'Daily review limit reached. You can still post your review directly on Google below.'
        );
        setSubmitting(false);
        return;
      }
      try {
        handleFirestoreError(error, OperationType.CREATE, `reviews/${reviewDocRef.id}`);
      } catch {
        setSubmitError('Could not save your review right now. Please try again.');
        setSubmitting(false);
        return;
      }
    }

    // Copy written comment so customer can paste it on Google in 1 tap
    if (safeComment && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(safeComment);
        setCopiedComment(true);
      } catch {
        setCopiedComment(false);
      }
    }

    // Optional mirror to Google Sheet if user also configured Apps Script URL
    const sheetWebhook = storeConfig.webAppUrl.trim();
    if (
      sheetWebhook &&
      /^https:\/\/script\.google\.com\/(?:a\/[^/]+\/)?macros\/s\/.+\/exec(?:\?.*)?$/i.test(
        sheetWebhook
      )
    ) {
      try {
        void fetch(sheetWebhook, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            staffName,
            customerName: safeCustomer,
            rating: safeRating,
            comment: safeComment,
          }),
        });
      } catch {
        // Non-blocking optional mirror
      }
    }

    setSubmitting(false);
    setDone(true);
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1C1A17] px-4 py-8 flex flex-col items-center justify-center">
      <div className="w-full max-w-md bg-white border border-[#E7E3DA] rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-[#1C1A17] px-6 py-6 text-center space-y-2.5">
          <div className="mx-auto w-16 h-16 rounded-xl bg-white p-1.5 shadow-sm flex items-center justify-center">
            <Image
              src="/images/sb-logo-google.png"
              alt="SB Jewellers Baramatikar logo"
              width={52}
              height={52}
              className="w-full h-full object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="space-y-0.5">
            <div className="font-serif text-2xl sm:text-3xl font-semibold text-[#D4AF5A] leading-tight">
              {storeConfig.storeName}
            </div>
            <div className="text-xs text-[#CFC9BC]">Quick Customer Feedback</div>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {loading ? (
            <div className="space-y-4 animate-pulse py-6">
              <div className="h-6 bg-[#EFECE5] rounded w-2/3 mx-auto" />
              <div className="h-12 bg-[#EFECE5] rounded" />
              <div className="h-24 bg-[#EFECE5] rounded" />
            </div>
          ) : notFoundError ? (
            <div className="text-center space-y-4 py-4">
              <h1 className="font-serif text-2xl font-semibold text-[#1C1A17]">
                QR Code Unavailable
              </h1>
              <p className="text-sm text-[#5C564B] leading-relaxed">{notFoundError}</p>
              {googleUrl && (
                <a
                  href={googleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-12 px-5 rounded-lg bg-[#9A7426] text-white text-sm font-semibold hover:bg-[#7E5C1B] transition-colors inline-flex items-center justify-center gap-2"
                >
                  <span>Post Review on Google</span>
                  <ExternalLink size={15} />
                </a>
              )}
            </div>
          ) : !done ? (
            <>
              <div className="text-center space-y-1">
                <div className="text-xs text-[#7A7367]">Thank you for shopping with</div>
                <h1 className="font-serif text-3xl font-semibold text-[#1C1A17]">
                  {staffName || 'Showroom Staff'}
                </h1>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-[#1C1A17] mb-2">
                    Rate Your Experience
                  </label>
                  <StarSelector value={rating} onChange={setRating} />
                </div>

                <div>
                  <label
                    htmlFor="scan-customer"
                    className="block text-xs font-semibold text-[#1C1A17] mb-1.5"
                  >
                    Your Name <span className="font-normal text-[#7A7367]">(optional)</span>
                  </label>
                  <input
                    id="scan-customer"
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Sunita Kale"
                    maxLength={80}
                    className="w-full h-11 px-3.5 rounded-lg bg-[#FAF9F6] border border-[#E7E3DA] text-sm text-[#1C1A17] focus:outline-none focus:border-[#9A7426] focus:bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="scan-comment"
                    className="block text-xs font-semibold text-[#1C1A17] mb-1.5"
                  >
                    Short Review <span className="font-normal text-[#7A7367]">(optional)</span>
                  </label>
                  <textarea
                    id="scan-comment"
                    rows={3}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder={`Share your experience with ${staffName}...`}
                    maxLength={400}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF9F6] border border-[#E7E3DA] text-sm text-[#1C1A17] focus:outline-none focus:border-[#9A7426] focus:bg-white resize-none"
                  />
                </div>

                {submitError && (
                  <div className="px-3.5 py-2.5 rounded-lg bg-[#FDF0F0] border border-[#ECC7C7] text-xs text-[#8B1E1E]">
                    {submitError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-12 px-5 rounded-lg bg-[#1C1A17] text-[#FAF9F6] text-sm font-semibold hover:bg-[#312D27] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send size={15} />
                  <span>
                    {submitting
                      ? 'Saving...'
                      : googleUrl
                        ? 'Submit & Open Google Review'
                        : 'Submit Review'}
                  </span>
                </button>
              </form>
            </>
          ) : (
            <div className="text-center space-y-5 py-3">
              <div className="mx-auto w-12 h-12 rounded-full bg-[#EEF6F0] text-[#165B2F] flex items-center justify-center">
                <Check size={24} />
              </div>

              <div className="space-y-1.5">
                <h1 className="font-serif text-3xl font-semibold text-[#1C1A17]">
                  Thank You!
                </h1>
                <p className="text-sm text-[#5C564B] leading-relaxed">
                  Your <strong>{rating}/5</strong> review has been credited directly to{' '}
                  <strong>{staffName}</strong>.
                </p>
                {copiedComment && googleUrl && (
                  <p className="text-xs text-[#7E5C1B] font-medium">
                    Your comment is copied — just paste it on Google!
                  </p>
                )}
              </div>

              {googleUrl && (
                <div className="space-y-2.5">
                  <a
                    href={googleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full h-12 px-5 rounded-lg bg-[#9A7426] text-white text-sm font-semibold hover:bg-[#7E5C1B] transition-colors inline-flex items-center justify-center gap-2"
                  >
                    <span>Post Review on Google</span>
                    <ExternalLink size={15} />
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(googleUrl);
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 2500);
                      } catch {
                        // Ignore clipboard block
                      }
                    }}
                    className="w-full h-10 px-4 rounded-lg border border-[#E7E3DA] bg-[#FAF9F6] text-xs font-medium text-[#5C564B] hover:text-[#1C1A17] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedLink ? <Check size={13} /> : <Copy size={13} />}
                    <span>
                      {copiedLink ? 'Google Review Link Copied' : 'Copy Google Review Link'}
                    </span>
                  </button>
                </div>
              )}

              <div className="pt-2">
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6C655A] hover:text-[#1C1A17]"
                >
                  <ArrowLeft size={13} />
                  <span>Back to Tracker</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
