/**
 * AdService - AdMob Integration
 * ==============================
 * Centralized ad management for the Asrariya app.
 *
 * Features:
 * - Banner, Interstitial, and Rewarded ads via Google AdMob
 * - Interstitial throttling (7-day new-user grace, then every N-th calculation with a minimum interval)
 * - Admin bypass (no ads for admin/premium users)
 * - Test ad unit IDs for development, real IDs for production
 * - iOS ATT (App Tracking Transparency) consent handling
 *
 * Setup:
 * 1. Replace app IDs in app.json with real AdMob app IDs
 * 2. Replace ad unit IDs below with real ones from AdMob console
 * 3. Build with EAS (ads don't work in Expo Go)
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { getOnboardingCompleted } from '@/services/OnboardingService';
import {
  INTERSTITIAL_FREQUENCY_RULES,
  evaluateInterstitialFrequency,
} from '@/services/interstitialFrequency';

export { INTERSTITIAL_FREQUENCY_RULES, evaluateInterstitialFrequency } from '@/services/interstitialFrequency';

/** Persisted epoch ms of the first app launch. Not a user profile field. */
export const FIRST_LAUNCH_AT_KEY = '@asrar_first_launch_at';
/** Persisted epoch ms of the last interstitial that was allowed. */
export const LAST_INTERSTITIAL_AT_KEY = '@asrar_last_interstitial_at';

export type KeyValueStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

// ============================================================================
// AD UNIT IDS
// ============================================================================

/**
 * Google's official test ad unit IDs.
 * Replace with real IDs from your AdMob dashboard before publishing.
 *
 * To get real IDs:
 * 1. Create an AdMob account at https://admob.google.com
 * 2. Register your app (iOS + Android separately)
 * 3. Create ad units for Banner, Interstitial, and Rewarded
 * 4. Copy the ad unit IDs below
 */
const TEST_AD_UNITS = {
  BANNER: Platform.select({
    ios: 'ca-app-pub-3940256099942544/2934735716',
    android: 'ca-app-pub-3940256099942544/6300978111',
    default: 'ca-app-pub-3940256099942544/6300978111',
  }),
  INTERSTITIAL: Platform.select({
    ios: 'ca-app-pub-3940256099942544/4411468910',
    android: 'ca-app-pub-3940256099942544/1033173712',
    default: 'ca-app-pub-3940256099942544/1033173712',
  }),
  REWARDED: Platform.select({
    ios: 'ca-app-pub-3940256099942544/1712485313',
    android: 'ca-app-pub-3940256099942544/5224354917',
    default: 'ca-app-pub-3940256099942544/5224354917',
  }),
};

/**
 * Production ad unit IDs — replace these with your real AdMob ad unit IDs.
 * Until replaced, they fall back to test IDs.
 */
const PRODUCTION_AD_UNITS = {
  BANNER: Platform.select({
    ios: process.env.EXPO_PUBLIC_ADMOB_BANNER_IOS || '',
    android: process.env.EXPO_PUBLIC_ADMOB_BANNER_ANDROID || '',
    default: '',
  }),
  INTERSTITIAL: Platform.select({
    ios: process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_IOS || '',
    android: process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ANDROID || '',
    default: '',
  }),
  REWARDED: Platform.select({
    ios: process.env.EXPO_PUBLIC_ADMOB_REWARDED_IOS || '',
    android: process.env.EXPO_PUBLIC_ADMOB_REWARDED_ANDROID || '',
    default: '',
  }),
};

// ============================================================================
// EXPORTS
// ============================================================================

/**
 * Returns the appropriate ad unit ID (production if set, otherwise test).
 */
export function getAdUnitId(type: 'BANNER' | 'INTERSTITIAL' | 'REWARDED'): string {
  const prodId = PRODUCTION_AD_UNITS[type];
  if (prodId && prodId.startsWith('ca-app-pub-')) {
    return prodId;
  }
  return TEST_AD_UNITS[type];
}

// ============================================================================
// INTERSTITIAL THROTTLE
// ============================================================================
//
// Rules (see INTERSTITIAL_FREQUENCY_RULES):
// - No interstitials during the first 7 days after first launch
// - After that, at most every 5th calculation AND at least 3 minutes
//   since the last interstitial
// The calculation counter stays in memory (same as before) and resets
// when the JS runtime restarts. First-launch and last-shown times persist.

const DAY_MS = 24 * 60 * 60 * 1000;

let _calcCount = 0;
let _firstLaunchAt: number | null = null;
let _lastInterstitialAt: number | null = null;
let _ready = false;
let _pendingInterstitial = false;
let _initPromise: Promise<void> | null = null;

function parseTimestamp(raw: string | null): number | null {
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * Load (or stamp) the first-launch timestamp and the last interstitial time.
 * Call once at app start so the grace period begins on the first session,
 * before onboarding is marked complete.
 *
 * If this is an existing install (onboarding already completed) and no
 * first-launch timestamp exists yet, the grace period is skipped so current
 * users are not given another 7 ad-free days after updating.
 */
export async function initInterstitialThrottle(
  now: number = Date.now(),
  storage: KeyValueStorage = AsyncStorage
): Promise<void> {
  if (_ready) return;
  if (_initPromise) return _initPromise;

  _initPromise = (async () => {
    try {
      const existingFirst = parseTimestamp(await storage.getItem(FIRST_LAUNCH_AT_KEY));
      if (existingFirst != null) {
        _firstLaunchAt = existingFirst;
      } else {
        const onboardingDone = await getOnboardingCompleted();
        const firstLaunchAt = onboardingDone
          ? now - INTERSTITIAL_FREQUENCY_RULES.gracePeriodDays * DAY_MS
          : now;
        _firstLaunchAt = firstLaunchAt;
        await storage.setItem(FIRST_LAUNCH_AT_KEY, String(firstLaunchAt));
      }

      _lastInterstitialAt = parseTimestamp(await storage.getItem(LAST_INTERSTITIAL_AT_KEY));
    } catch {
      if (_firstLaunchAt == null) {
        _firstLaunchAt = now;
      }
    } finally {
      _ready = true;
    }
  })();

  return _initPromise;
}

/**
 * Increment the calculation counter and return true if an interstitial should show.
 */
export function shouldShowInterstitial(now: number = Date.now()): boolean {
  _calcCount += 1;
  const allowed =
    _ready &&
    evaluateInterstitialFrequency({
      now,
      firstLaunchAt: _firstLaunchAt,
      calculationCount: _calcCount,
      lastInterstitialAt: _lastInterstitialAt,
    });

  if (allowed) {
    _lastInterstitialAt = now;
    _pendingInterstitial = true;
    AsyncStorage.setItem(LAST_INTERSTITIAL_AT_KEY, String(now)).catch(() => {});
  }

  return allowed;
}

/**
 * Consume a pending interstitial slot previously granted by shouldShowInterstitial().
 * showInterstitialIfReady() uses this so screens that always call show after
 * recordCalculation() still respect the frequency rule.
 */
export function takePendingInterstitialShow(): boolean {
  const pending = _pendingInterstitial;
  _pendingInterstitial = false;
  return pending;
}

/**
 * Reset the calculation counter (e.g. on app restart).
 */
export function resetCalcCounter(): void {
  _calcCount = 0;
  _pendingInterstitial = false;
}

/**
 * Get the current calculation count (for debugging).
 */
export function getCalcCount(): number {
  return _calcCount;
}

/**
 * Test helper: clear in-memory throttle state. Does not touch AsyncStorage.
 */
export function resetInterstitialThrottleState(): void {
  _calcCount = 0;
  _firstLaunchAt = null;
  _lastInterstitialAt = null;
  _ready = false;
  _pendingInterstitial = false;
  _initPromise = null;
}

// ============================================================================
// ADMIN CHECK (mirrors SubscriptionContext logic)
// ============================================================================

const ADMIN_EMAILS_RAW = process.env.EXPO_PUBLIC_ADMIN_EMAILS || '';
const ADMIN_EMAILS = ADMIN_EMAILS_RAW
  .split(',')
  .map((email: string) => email.trim().toLowerCase())
  .filter((email: string) => email.length > 0);

/**
 * Check if a user should see ads.
 * Admins and premium subscribers should NOT see ads.
 */
export function shouldShowAds(userEmail?: string | null, isPremium?: boolean): boolean {
  // Premium users never see ads
  if (isPremium) return false;

  // Admin users never see ads
  if (userEmail) {
    const normalizedEmail = userEmail.toLowerCase().trim();
    if (ADMIN_EMAILS.includes(normalizedEmail)) return false;
  }

  return true;
}
