import QRCode from 'qrcode';
import { makeStaffId } from './staff-id';
import type { QrMode, TrackerConfig } from './types';

export const PUBLIC_SCAN_BASE =
  'https://ais-pre-cdppeiwkn2wf5xvvv5sg5h-1043780666977.asia-east1.run.app';

export function getCleanGoogleReviewUrl(config: TrackerConfig): string {
  const manual = config.googleReviewUrl.trim();
  // If user pasted a short g.page or non-!4m3 link, use it as-is
  if (manual && !manual.includes('g_mp=') && !manual.includes('/data=!')) {
    return manual;
  }
  if (config.googlePlaceId.trim()) {
    return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(
      config.googlePlaceId.trim()
    )}`;
  }
  return manual;
}

export function isPrivatePreviewOrigin(origin: string): boolean {
  return (
    origin.includes('localhost') ||
    origin.includes('127.0.0.1') ||
    origin.includes('ais-dev-')
  );
}

export function buildStaffQrUrl(
  staffName: string,
  config: TrackerConfig,
  origin: string
): string {
  const mode: QrMode = config.qrMode || 'smart_app';
  const cleanGoogle = getCleanGoogleReviewUrl(config);
  const cleanSheet = config.webAppUrl.trim();

  if (mode === 'direct_google' && cleanGoogle) {
    return cleanGoogle;
  }

  if (mode === 'apps_script' && cleanSheet) {
    const sep = cleanSheet.includes('?') ? '&' : '?';
    return `${cleanSheet}${sep}staff=${encodeURIComponent(staffName)}`;
  }

  // Cloud QR mode (smart_app): always use public Shared App URL when on private ais-dev/localhost
  // Ultra-short /scan?s={staffId} URL saves directly to live Firestore with ZERO Apps Script setup!
  const publicBase =
    !origin || isPrivatePreviewOrigin(origin) ? PUBLIC_SCAN_BASE : origin.replace(/\/$/, '');
  const staffId = makeStaffId(staffName);
  return `${publicBase}/scan?s=${encodeURIComponent(staffId)}`;
}

export async function generateQrDataUrl(url: string, width = 480): Promise<string> {
  return QRCode.toDataURL(url, {
    width,
    margin: 4, // ISO standard quiet zone for reliable phone camera scanning
    errorCorrectionLevel: 'L', // Larger, crisper modules for fast mobile scanning
    color: {
      dark: '#000000',
      light: '#FFFFFF',
    },
  });
}

/**
 * Draws a print-ready luxury showroom counter standee PNG card
 * containing the store brand, staff name, crisp QR code, and scan prompt.
 */
export async function downloadStaffStandeePng(opts: {
  storeName: string;
  branchTag: string;
  staffName: string;
  qrUrl: string;
  hasGoogleLink: boolean;
}): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1220;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background alabaster
  ctx.fillStyle = '#FAF9F6';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Outer charcoal frame + inner antique gold hairline
  ctx.strokeStyle = '#1C1A17';
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

  ctx.strokeStyle = '#9A7426';
  ctx.lineWidth = 2;
  ctx.strokeRect(52, 52, canvas.width - 104, canvas.height - 104);

  // Dark header band
  ctx.fillStyle = '#1C1A17';
  ctx.fillRect(54, 54, canvas.width - 108, 210);

  // Load Google-colored SB logo gracefully
  let logoDrawn = false;
  try {
    const logoImg = new Image();
    logoImg.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      logoImg.onload = () => resolve();
      logoImg.onerror = () => reject(new Error('Logo load failed'));
      logoImg.src = '/images/sb-logo-google.png';
    });
    const lx = 88;
    const ly = 96;
    const lSize = 126;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(lx, ly, lSize, lSize, 16);
    ctx.fill();
    ctx.drawImage(logoImg, lx + 8, ly + 8, lSize - 16, lSize - 16);
    logoDrawn = true;
  } catch {
    logoDrawn = false;
  }

  // Store title
  ctx.fillStyle = '#D4AF5A';
  ctx.font = logoDrawn
    ? '700 40px Georgia, "Times New Roman", serif'
    : '700 46px Georgia, "Times New Roman", serif';
  ctx.textAlign = logoDrawn ? 'left' : 'center';
  const tx = logoDrawn ? 240 : canvas.width / 2;
  ctx.fillText(opts.storeName.slice(0, 34), tx, 150);

  // Subtitle
  ctx.fillStyle = '#E6E1D6';
  ctx.font = '500 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${opts.branchTag || 'Showroom'}  ·  Staff Service Review`,
    tx,
    200
  );
  ctx.textAlign = 'center';

  // Prompt
  ctx.fillStyle = '#5C564B';
  ctx.font = '600 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('ASSISTED BY', canvas.width / 2, 345);

  // Staff Name
  ctx.fillStyle = '#1C1A17';
  ctx.font = '700 58px Georgia, "Times New Roman", serif';
  ctx.fillText(opts.staffName.slice(0, 28), canvas.width / 2, 420);

  // Crisp QR box
  const qrDataUrl = await generateQrDataUrl(opts.qrUrl, 520);
  const qrImg = new Image();
  await new Promise<void>((resolve, reject) => {
    qrImg.onload = () => resolve();
    qrImg.onerror = () => reject(new Error('Failed to render QR code image.'));
    qrImg.src = qrDataUrl;
  });

  const qrSize = 460;
  const qrX = (canvas.width - qrSize) / 2;
  const qrY = 475;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(qrX - 24, qrY - 24, qrSize + 48, qrSize + 48);
  ctx.strokeStyle = '#E7E3DA';
  ctx.lineWidth = 3;
  ctx.strokeRect(qrX - 24, qrY - 24, qrSize + 48, qrSize + 48);
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  // Call to action
  ctx.fillStyle = '#1C1A17';
  ctx.font = '700 32px system-ui, -apple-system, sans-serif';
  ctx.fillText('Scan to Rate Your Experience', canvas.width / 2, 1025);

  ctx.fillStyle = '#7E5C1B';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    opts.hasGoogleLink
      ? 'Instant Staff Credit  ·  Direct Google Review Link'
      : 'Takes 10 seconds  ·  Thank you for visiting',
    canvas.width / 2,
    1078
  );

  // Five gold stars
  ctx.fillStyle = '#9A7426';
  ctx.font = '32px Georgia, serif';
  ctx.fillText('★  ★  ★  ★  ★', canvas.width / 2, 1132);

  const safeSlug = opts.staffName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = `QR_${safeSlug || 'staff'}_${opts.storeName.replace(/[^a-zA-Z0-9]+/g, '_')}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Suggests which staff member a fetched Google Review belongs to by checking:
 * 1) Exact or first-name match inside the review text (case-insensitive)
 * 2) Recent QR scan window match (within 45 minutes before Google publish time)
 */
export function suggestStaffForGoogleReview(opts: {
  reviewText: string;
  publishTime: string;
  staffList: string[];
  recentQrScans: Array<{ staffName: string; createdAt: number }>;
}): { staffName: string | null; reason: string | null } {
  const lower = (opts.reviewText || '').toLowerCase();

  // 1) Full name match in review comment
  for (const name of opts.staffList) {
    if (name.trim() && lower.includes(name.trim().toLowerCase())) {
      return { staffName: name, reason: `Mentioned "${name}" in review` };
    }
  }

  // 2) First name word-boundary match (min 3 chars)
  for (const name of opts.staffList) {
    const first = name.trim().split(/\s+/)[0];
    if (first && first.length >= 3) {
      const rx = new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (rx.test(lower)) {
        return { staffName: name, reason: `Mentioned "${first}" in review` };
      }
    }
  }

  // 3) QR scan time-window match (within 45 minutes before publishTime)
  if (opts.publishTime && opts.recentQrScans.length > 0) {
    const pubMs = Date.parse(opts.publishTime);
    if (!Number.isNaN(pubMs)) {
      let best: { staffName: string; diffMs: number } | null = null;
      for (const scan of opts.recentQrScans) {
        const diff = pubMs - scan.createdAt;
        if (diff >= -5 * 60 * 1000 && diff <= 45 * 60 * 1000) {
          if (!best || Math.abs(diff) < Math.abs(best.diffMs)) {
            best = { staffName: scan.staffName, diffMs: diff };
          }
        }
      }
      if (best) {
        return { staffName: best.staffName, reason: 'Matched recent QR scan window' };
      }
    }
  }

  return { staffName: null, reason: null };
}
