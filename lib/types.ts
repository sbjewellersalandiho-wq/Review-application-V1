export type TabId = 'entry' | 'qr' | 'leaderboard' | 'reviews' | 'kit' | 'setup';

export type QrMode = 'smart_app' | 'apps_script' | 'direct_google';

export type ReviewSource = 'manual' | 'qr_scan' | 'google_import';

export interface ReviewEntry {
  id: string;
  date: string; // YYYY-MM-DD
  staffName: string;
  customerName: string;
  rating: number; // 1 to 5
  comment: string;
  createdAt: number;
  source?: ReviewSource;
  googleReviewId?: string;
}

export interface GooglePlaceCandidate {
  placeId: string;
  name: string;
  address: string;
  rating: number | null;
  userRatingCount: number;
  googleMapsUri: string;
  reviewsUri: string;
  writeAReviewUri: string;
}

export interface GoogleReviewItem {
  googleReviewId: string;
  authorName: string;
  authorUri: string;
  rating: number;
  text: string;
  relativeTime: string;
  publishTime: string;
  googleMapsUri: string;
}

export interface StaffMetrics {
  staffName: string;
  totalReviews: number;
  avgRatingAllTime: number | null;
  monthReviews: number;
  monthAvgRating: number | null;
  weightedMonthlyScore: number | null;
  rawMonthRank: number | null;
  weightedRank: number | null;
  isRatingOfTheMonth: boolean;
  fiveStarCount: number;
}

export interface TrackerSummary {
  metrics: StaffMetrics[];
  champion: StaffMetrics | null;
  totalAllTimeReviews: number;
  totalMonthReviews: number;
  globalMonthAvg: number | null;
  globalAllTimeAvg: number | null;
  currentMonthLabel: string;
  currentYearMonth: string; // YYYY-MM
}

export interface TrackerConfig {
  storeName: string;
  branchTag: string;
  minWeightM: number; // Bayesian confidence weight m (default 5)
  webAppUrl: string; // Optional deployed Google Apps Script Web App URL
  googlePlaceId: string;
  googlePlaceName: string;
  googlePlaceAddress: string;
  googleReviewUrl: string; // Direct Google write-a-review URL (g.page or writereview?placeid=...)
  googleMapsReviewsUrl: string; // Link to view all reviews on Google Maps
  qrMode: QrMode;
}
