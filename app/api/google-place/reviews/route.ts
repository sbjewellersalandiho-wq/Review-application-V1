import { NextRequest, NextResponse } from 'next/server';

const SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

function getApiKey(): string | undefined {
  return process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
}

export async function GET(req: NextRequest) {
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

  const placeId = (req.nextUrl.searchParams.get('placeId') || '').trim();
  if (!placeId || !/^[A-Za-z0-9_-]{6,180}$/.test(placeId)) {
    return NextResponse.json(
      { ok: false, error: 'A valid Google Place ID is required.' },
      { status: 400 }
    );
  }

  try {
    const url = `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-Maps-Solution-ID': SOLUTION_ID,
        'X-Goog-FieldMask': [
          'id',
          'displayName',
          'formattedAddress',
          'rating',
          'userRatingCount',
          'reviews',
          'googleMapsUri',
          'googleMapsLinks.writeAReviewUri',
          'googleMapsLinks.reviewsUri',
        ].join(','),
      },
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
            : data?.error?.message || 'Unable to fetch Google Reviews for this Place ID.',
        },
        { status: res.status }
      );
    }

    const displayNameObj = data?.displayName as { text?: string } | undefined;
    const linksObj = data?.googleMapsLinks as
      | { writeAReviewUri?: string; reviewsUri?: string }
      | undefined;

    const rawReviews = Array.isArray(data?.reviews) ? data.reviews : [];
    const reviews = rawReviews.map((r: Record<string, unknown>, idx: number) => {
      const authorAttr = r.authorAttribution as
        | { displayName?: string; uri?: string; photoUri?: string }
        | undefined;
      const textObj = (r.text || r.originalText) as { text?: string } | undefined;
      const publishTime = typeof r.publishTime === 'string' ? r.publishTime : '';
      const resourceName = typeof r.name === 'string' ? r.name : `${placeId}-${idx}-${publishTime}`;
      return {
        googleReviewId: resourceName,
        authorName: authorAttr?.displayName || 'Google Reviewer',
        authorUri: authorAttr?.uri || '',
        rating: typeof r.rating === 'number' ? r.rating : 5,
        text: textObj?.text || '',
        relativeTime:
          typeof r.relativePublishTimeDescription === 'string'
            ? r.relativePublishTimeDescription
            : '',
        publishTime,
        googleMapsUri: typeof r.googleMapsUri === 'string' ? r.googleMapsUri : '',
      };
    });

    return NextResponse.json({
      ok: true,
      place: {
        placeId: typeof data?.id === 'string' ? data.id : placeId,
        name: displayNameObj?.text || '',
        address: typeof data?.formattedAddress === 'string' ? data.formattedAddress : '',
        rating: typeof data?.rating === 'number' ? data.rating : null,
        userRatingCount: typeof data?.userRatingCount === 'number' ? data.userRatingCount : 0,
        googleMapsUri: typeof data?.googleMapsUri === 'string' ? data.googleMapsUri : '',
        reviewsUri: linksObj?.reviewsUri || '',
        writeAReviewUri: placeId
          ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`
          : linksObj?.writeAReviewUri || '',
      },
      reviews,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Network error fetching Google Reviews.' },
      { status: 502 }
    );
  }
}
