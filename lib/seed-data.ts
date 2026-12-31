import type { ReviewEntry, TrackerConfig } from './types';

export const DEFAULT_CONFIG: TrackerConfig = {
  storeName: 'SB Jewellers Baramatikar',
  branchTag: 'Main Showroom',
  minWeightM: 5,
  webAppUrl: '',
  googlePlaceId: 'ChIJgzfr5A3FwjsRGXCFh4MvhAY',
  googlePlaceName: 'S B Jewellers Baramatikar',
  googlePlaceAddress: 'Alandi-Markal Rd, Alandi, Pune, Alandi Rural, Maharashtra 412105',
  googleReviewUrl: 'https://search.google.com/local/writereview?placeid=ChIJgzfr5A3FwjsRGXCFh4MvhAY',
  googleMapsReviewsUrl: 'https://www.google.com/maps/place/?q=place_id:ChIJgzfr5A3FwjsRGXCFh4MvhAY',
  qrMode: 'smart_app',
};

export const INITIAL_STAFF_LIST: string[] = [];

export const LEGACY_SAMPLE_STAFF: ReadonlySet<string> = new Set([
  'Rajesh Kulkarni',
  'Priya Deshmukh',
  'Amit Pawar',
  'Snehal Joshi',
  'Vikram Shinde',
  'Kavita More',
]);

export function createSeedReviews(): ReviewEntry[] {
  return [];
}
