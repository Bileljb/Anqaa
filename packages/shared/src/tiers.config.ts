/**
 * Tunable game constants (PROJECT_SPEC §3.2, §3.4, §8.5).
 * Tier ids are stable in code; display names live in the web app's i18n files.
 */

export const TIER_IDS = ['common', 'familiar', 'rare', 'gem', 'legend'] as const;
export type TierId = (typeof TIER_IDS)[number];

export const TIER_POINTS: Readonly<Record<TierId, number>> = {
  common: 10,
  familiar: 30,
  rare: 60,
  gem: 85,
  legend: 100,
};

/** Lower bound (inclusive) of the blended share for each share-based tier. Below `gem` is `legend`. */
export const SHARE_THRESHOLDS = {
  common: 0.04,
  familiar: 0.01,
  rare: 0.0025,
  gem: 0.0003,
} as const;

/** priorShare used for answers the cold-start prior did not predict. */
export const UNSEEN_PRIOR_SHARE = 0.00001;

/**
 * Prior for a Wikidata-imported answer from its Wikipedia sitelink count (§8.4): a famous item
 * is a likelier answer than a village. Descending by minimum sitelinks; the last band catches 0.
 * The first and last bands are the cap and floor of a prompt's scaled sitelink priors.
 */
export const SITELINK_PRIORS: ReadonlyArray<{ minSitelinks: number; prior: number }> = [
  { minSitelinks: 60, prior: 0.01 },
  { minSitelinks: 30, prior: 0.008 },
  { minSitelinks: 15, prior: 0.003 },
  { minSitelinks: 5, prior: 0.001 },
  { minSitelinks: 0, prior: 0.0002 },
];

/** Default priorShare for an answer accepted from the review queue (editable per accept). */
export const ADMIN_ACCEPT_PRIOR = 0.001;

export const PROMPTS_PER_DAY = 7;
export const MAX_SCORE = PROMPTS_PER_DAY * TIER_POINTS.legend;

/** Final-score bands, ascending by minimum score. Band ids reuse tier ids for naming. */
export type BandId = TierId;
export const SCORE_BANDS: ReadonlyArray<{ id: BandId; min: number }> = [
  { id: 'common', min: 0 },
  { id: 'familiar', min: 151 },
  { id: 'rare', min: 251 },
  { id: 'gem', min: 351 },
  { id: 'legend', min: 450 },
];

export const TIER_EMOJI: Readonly<Record<TierId, string>> = {
  common: '🕊️',
  familiar: '🐦',
  rare: '🦅',
  gem: '🦚',
  legend: '🔥',
};
/** Emoji used in the share string for a prompt that timed out. */
export const TIMEOUT_EMOJI = '⬛';

export const HISTOGRAM_BINS = 20;

/** Metres the bird climbs per point (sky theme, §9): a full 700-point run reaches 7000 m. */
export const METERS_PER_POINT = 10;
export const MAX_ALTITUDE = MAX_SCORE * METERS_PER_POINT;
