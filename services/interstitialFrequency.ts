/**
 * Interstitial frequency rules
 * ============================
 * Pure helpers for when a full-screen interstitial may be shown after a
 * calculation. Tweaks belong in INTERSTITIAL_FREQUENCY_RULES only.
 *
 * Privacy: this module only compares timestamps and a calculation counter.
 * It never reads names, mother's names, birth dates or locations.
 */

export const INTERSTITIAL_FREQUENCY_RULES = {
  /** No interstitials until this many days have elapsed since first launch. */
  gracePeriodDays: 7,
  /** After the grace period, show at most on every N-th calculation. */
  calculationFrequency: 5,
  /** Minimum time between two interstitials. */
  minIntervalMs: 3 * 60 * 1000,
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;

export type InterstitialFrequencyInput = {
  now: number;
  /** Epoch ms of the first app launch, or null if it has not been recorded yet. */
  firstLaunchAt: number | null;
  /** Calculation count after this calculation has been recorded. */
  calculationCount: number;
  /** Epoch ms of the last interstitial that was allowed, or null if never. */
  lastInterstitialAt: number | null;
  gracePeriodDays?: number;
  calculationFrequency?: number;
  minIntervalMs?: number;
};

/**
 * Whether an interstitial is allowed for this calculation.
 * Does not mutate any counters or timestamps.
 */
export function evaluateInterstitialFrequency(
  input: InterstitialFrequencyInput
): boolean {
  const {
    now,
    firstLaunchAt,
    calculationCount,
    lastInterstitialAt,
  } = input;

  if (firstLaunchAt == null || !Number.isFinite(firstLaunchAt)) {
    return false;
  }

  const gracePeriodDays =
    input.gracePeriodDays ?? INTERSTITIAL_FREQUENCY_RULES.gracePeriodDays;
  const calculationFrequency =
    input.calculationFrequency ?? INTERSTITIAL_FREQUENCY_RULES.calculationFrequency;
  const minIntervalMs =
    input.minIntervalMs ?? INTERSTITIAL_FREQUENCY_RULES.minIntervalMs;

  if (calculationFrequency <= 0 || calculationCount <= 0) {
    return false;
  }

  if (now - firstLaunchAt < gracePeriodDays * DAY_MS) {
    return false;
  }

  if (calculationCount % calculationFrequency !== 0) {
    return false;
  }

  if (
    lastInterstitialAt != null &&
    Number.isFinite(lastInterstitialAt) &&
    now - lastInterstitialAt < minIntervalMs
  ) {
    return false;
  }

  return true;
}
