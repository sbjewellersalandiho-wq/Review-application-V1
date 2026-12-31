import { Suspense } from 'react';
import { ScanReviewClient } from '@/components/ScanReviewClient';

export const dynamic = 'force-dynamic';

export default function ScanPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center text-sm text-[#6C655A]">
          Loading review form...
        </div>
      }
    >
      <ScanReviewClient />
    </Suspense>
  );
}
