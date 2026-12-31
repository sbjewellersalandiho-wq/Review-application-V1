import { NextRequest, NextResponse } from 'next/server';

const PLACES_SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText';
const SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

function getApiKey(): string | undefined {
  return process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
}

export async function POST(req: NextRequest) {
  const apiKey = getApiKey();
  if (!apiKey) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Google Maps API key is not configured yet.',
        code: 'MISSING_KEY',
      },
      { status: 500 }
    );
  }

  let query = '';
  try {
    const body = (await req.json()) as { query?: unknown };
    query = typeof body.query === 'string' ? body.query.trim() : '';
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request body.' }, { status: 400 });
  }

  if (query.length < 2 || query.length > 140) {
    return NextResponse.json(
      { ok: false, error: 'Enter your showroom name (e.g. SB Jewellers Baramatikar).' },
      { status: 400 }
    );
  }

  try {
    const res = await fetch(PLACES_SEARCH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-Maps-Solution-ID': SOLUTION_ID,
        'X-Goog-FieldMask': [
          'places.id',
          'places.displayName',
          'places.formattedAddress',
          'places.rating',
          'places.userRatingCount',
          'places.googleMapsUri',
          'places.googleMapsLinks.writeAReviewUri',
          'places.googleMapsLinks.reviewsUri',
        ].join(','),
      },
      body: JSON.stringify({
        textQuery: query,
        maxResultCount: 5,
        regionCode: 'IN',
        languageCode: 'en',
      }),
      cache: 'no-store',
    });

    const data = await res.json();

    if (!res.ok) {
      const status = data?.error?.status || '';
      const isQuota = res.status === 429 || status === 'RESOURCE_EXHAUSTED';
      return NextResponse.json(
        {
          ok: false,
          quotaExceeded: isQuota,
          error: isQuota
            ? 'Google Maps quota reached.'
            : data?.error?.message || 'Unable to search Google Places right now.',
        },
        { status: res.status }
      );
    }

    const rawPlaces = Array.isArray(data?.places) ? data.places : [];
    const places = rawPlaces.map((p: Record<string, unknown>) => {
      const displayNameObj = p.displayName as { text?: string } | undefined;
      const linksObj = p.googleMapsLinks as
        | { writeAReviewUri?: string; reviewsUri?: string }
        | undefined;
      const placeId = typeof p.id === 'string' ? p.id : '';
      return {
        placeId,
        name: displayNameObj?.text || 'Unnamed Place',
        address: typeof p.formattedAddress === 'string' ? p.formattedAddress : '',
        rating: typeof p.rating === 'number' ? p.rating : null,
        userRatingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : 0,
        googleMapsUri: typeof p.googleMapsUri === 'string' ? p.googleMapsUri : '',
        reviewsUri: linksObj?.reviewsUri || '',
        writeAReviewUri: placeId
          ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`
          : linksObj?.writeAReviewUri || '',
      };
    });

    return NextResponse.json({ ok: true, places });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Network error calling Google Places.' },
      { status: 502 }
    );
  }
}
