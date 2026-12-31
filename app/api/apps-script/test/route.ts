import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_APPS_SCRIPT_PATH = /^\/(?:a\/[^/]+\/)?macros\/s\/[A-Za-z0-9_-]+\/exec$/;

function isAllowedHost(hostname: string): boolean {
  return hostname === 'script.google.com' || hostname === 'script.googleusercontent.com';
}

function validateWebAppUrl(raw: string): { ok: true; url: URL } | { ok: false; message: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      ok: false,
      message: 'Please paste your deployed Google Apps Script Web App URL ending with /exec.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      message: 'Invalid URL format. Copy the full link starting with https://script.google.com/macros/s/',
    };
  }

  if (parsed.protocol !== 'https:' || parsed.hostname !== 'script.google.com') {
    return {
      ok: false,
      message: 'URL must start with https://script.google.com/macros/s/ (not Google Sheets link).',
    };
  }

  if (parsed.pathname.endsWith('/dev')) {
    return {
      ok: false,
      message:
        'You pasted the /dev (test) link which only works for the owner. Click Deploy → New deployment → Web app and copy the /exec link instead.',
    };
  }

  if (!ALLOWED_APPS_SCRIPT_PATH.test(parsed.pathname)) {
    return {
      ok: false,
      message:
        'Link must be a deployed Web App URL ending in /exec (Deploy → New deployment → Web app).',
    };
  }

  return { ok: true, url: parsed };
}

export async function POST(req: NextRequest) {
  let body: { url?: string };
  try {
    body = (await req.json()) as { url?: string };
  } catch {
    return NextResponse.json({ ok: false, status: 'invalid_url', message: 'Invalid JSON body.' }, { status: 400 });
  }

  const check = validateWebAppUrl(String(body.url || ''));
  if (!check.ok) {
    return NextResponse.json({ ok: false, status: 'invalid_url', message: check.message });
  }

  const probeUrl = new URL(check.url.toString());
  probeUrl.searchParams.set('action', 'leaderboard');

  try {
    let currentUrl = probeUrl.toString();
    let res: Response | null = null;

    // Follow up to 3 controlled redirects (Apps Script JSON responses redirect to script.googleusercontent.com)
    for (let hop = 0; hop < 3; hop++) {
      res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(10000),
        headers: {
          Accept: 'application/json, text/html;q=0.9',
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) break;

        let next: URL;
        try {
          next = new URL(location, currentUrl);
        } catch {
          break;
        }

        if (next.hostname === 'accounts.google.com') {
          return NextResponse.json({
            ok: false,
            status: 'private',
            message:
              'Access blocked (Google Login required). In Apps Script, open Deploy → Manage deployments → Edit (pencil) → set "Who has access" to "Anyone" (NOT "Only myself") and click Deploy.',
          });
        }

        if (!isAllowedHost(next.hostname)) {
          return NextResponse.json({
            ok: false,
            status: 'error',
            message: 'Unexpected redirect from Apps Script. Check your deployed /exec URL.',
          });
        }

        currentUrl = next.toString();
        continue;
      }

      break;
    }

    if (!res) {
      return NextResponse.json({
        ok: false,
        status: 'error',
        message: 'No response received from Google Apps Script.',
      });
    }

    if (res.status === 401 || res.status === 403) {
      return NextResponse.json({
        ok: false,
        status: 'private',
        message:
          'Permission denied by Google Apps Script. Set "Execute as: Me" and "Who has access: Anyone" under Deploy → Manage deployments → Edit → Deploy.',
      });
    }

    const text = await res.text();
    const trimmedText = text.trim();

    if (trimmedText.includes('ServiceLogin') || trimmedText.includes('accounts.google.com/v3/signin')) {
      return NextResponse.json({
        ok: false,
        status: 'private',
        message:
          'This Web App requires Google Sign-In. Change "Who has access" to "Anyone" in Deploy → Manage deployments → Edit → Deploy so customer phones can open it.',
      });
    }

    // Try parsing JSON leaderboard response
    try {
      const data = JSON.parse(trimmedText) as {
        ok?: boolean;
        staffList?: string[];
        totalAllReviews?: number;
        totalMonthReviews?: number;
        monthLabel?: string;
        champion?: { staffName?: string } | null;
      };
      if (data && data.ok) {
        const staffCount = Array.isArray(data.staffList) ? data.staffList.length : 0;
        const totalReviews = Number(data.totalAllReviews || 0);
        const monthReviews = Number(data.totalMonthReviews || 0);
        return NextResponse.json({
          ok: true,
          status: 'ok',
          staffCount,
          totalReviews,
          monthReviews,
          monthLabel: data.monthLabel || '',
          championName: data.champion?.staffName || null,
          message: `Live & public! Connected to your Sheet (${staffCount} staff · ${totalReviews} total reviews · ${monthReviews} this month).`,
        });
      }
    } catch {
      // Not JSON — inspect HTML error text carefully
    }

    if (/SyntaxError|Unexpected token/i.test(trimmedText)) {
      return NextResponse.json({
        ok: false,
        status: 'wrong_html',
        message:
          'Old Code.gs error is still live on this URL. Re-paste the updated Code.gs + Index.html from Script Kit, Save, then click Deploy → Manage deployments → Edit → Version: New version → Deploy.',
      });
    }

    if (/No HTML file named/i.test(trimmedText)) {
      return NextResponse.json({
        ok: false,
        status: 'wrong_html',
        message:
          'Apps Script could not find "Index.html". Make sure the HTML file in the left sidebar is named exactly "Index".',
      });
    }

    if (/Sorry, unable to open the file at this time|Page not found|404/i.test(trimmedText) || res.status === 404) {
      return NextResponse.json({
        ok: false,
        status: 'error',
        message:
          'Google could not open this Web App URL (404 / archived deployment). Create a fresh deployment: Deploy → New deployment → Web app → Who has access: Anyone.',
      });
    }

    return NextResponse.json({
      ok: false,
      status: 'wrong_html',
      message:
        'URL opened, but returned an old version (not JSON leaderboard). Re-paste updated Code.gs + Index.html from Script Kit, Save, then Deploy → Manage deployments → Edit → New version → Deploy.',
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'TimeoutError';
    return NextResponse.json({
      ok: false,
      status: 'error',
      message: isTimeout
        ? 'Connection to Google Apps Script timed out. Please try again.'
        : 'Could not reach Google Apps Script URL. Verify the link and internet connection.',
    });
  }
}
