/**
 * ReviewPromptService
 * ===================
 * Asks for a Google Play / App Store rating through the OS's own in-app review
 * sheet (expo-store-review -> Play In-App Review API on Android). Nothing custom is
 * shown: no "rate us 5 stars" pre-prompt, no incentive, no wording about the score.
 *
 * When it can fire (all must hold):
 *  - a positive moment just happened: the user got a finished result
 *    (calculator, Name Destiny, Who Am I, compatibility) and is looking at it;
 *  - the user has had 3 results or 3 distinct days of use, and has used the app on
 *    at least 2 different days (so never on first launch / first session);
 *  - at least REVIEW_COOLDOWN_DAYS (45) since the last time we asked;
 *  - no interstitial ad was just shown, and not already asked in this app session.
 * Play also applies its own quota, so the sheet may not appear even when we ask.
 *
 * Privacy: only three counters are stored on the device (result count, distinct-day
 * count, last-asked time). No names, mother's names, birth dates, locations or results
 * are read here, and nothing is sent anywhere by this file.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export const REVIEW_PROMPT_STORAGE_KEY = '@asrar/review_prompt_v1';
export const REVIEW_MIN_RESULTS = 3;
export const REVIEW_MIN_DAYS = 3;
export const REVIEW_MIN_DISTINCT_DAYS_WITH_RESULTS = 2;
export const REVIEW_COOLDOWN_DAYS = 45;
/** Let the user read the result before the sheet appears. */
export const REVIEW_PROMPT_DELAY_MS = 4000;

const DAY_MS = 24 * 60 * 60 * 1000;

export type ReviewPromptState = {
  /** Finished results seen (a counter only). */
  results: number;
  /** Distinct calendar days with at least one finished result. */
  days: number;
  /** Local date (YYYY-MM-DD) of the last counted day. */
  lastDay: string | null;
  /** Epoch ms of the last time we asked, or null. */
  lastPromptAt: number | null;
};

export type KeyValueStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

export type StoreReviewAdapter = {
  isAvailableAsync(): Promise<boolean>;
  requestReview(): Promise<void>;
};

export const EMPTY_REVIEW_STATE: ReviewPromptState = {
  results: 0,
  days: 0,
  lastDay: null,
  lastPromptAt: null,
};

let askedThisSession = false;

/** Test helper. */
export function resetReviewPromptSession(): void {
  askedThisSession = false;
}

function localDayKey(now: number): string {
  const d = new Date(now);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function asCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

export function parseReviewState(raw: string | null): ReviewPromptState {
  if (!raw) return { ...EMPTY_REVIEW_STATE };
  try {
    const p = JSON.parse(raw) as Partial<ReviewPromptState>;
    return {
      results: asCount(p.results),
      days: asCount(p.days),
      lastDay: typeof p.lastDay === 'string' ? p.lastDay : null,
      lastPromptAt:
        typeof p.lastPromptAt === 'number' && Number.isFinite(p.lastPromptAt) ? p.lastPromptAt : null,
    };
  } catch {
    return { ...EMPTY_REVIEW_STATE };
  }
}

export async function loadReviewState(storage: KeyValueStorage = AsyncStorage): Promise<ReviewPromptState> {
  try {
    return parseReviewState(await storage.getItem(REVIEW_PROMPT_STORAGE_KEY));
  } catch {
    return { ...EMPTY_REVIEW_STATE };
  }
}

async function saveReviewState(state: ReviewPromptState, storage: KeyValueStorage): Promise<void> {
  try {
    await storage.setItem(REVIEW_PROMPT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Counters are best effort; failing to save only delays the prompt.
  }
}

/** Pure: has the user reached a point where asking is reasonable? */
export function isReviewPromptDue(state: ReviewPromptState, now: number): boolean {
  if (state.lastPromptAt !== null) {
    const elapsed = now - state.lastPromptAt;
    // A negative value means the device clock moved back; stay quiet.
    if (elapsed < REVIEW_COOLDOWN_DAYS * DAY_MS) return false;
  }
  if (state.days < REVIEW_MIN_DISTINCT_DAYS_WITH_RESULTS) return false; // never on first launch/day
  return state.results >= REVIEW_MIN_RESULTS || state.days >= REVIEW_MIN_DAYS;
}

/** Count one finished result (call only after the result is on screen). */
export async function recordPositiveResult(
  now: number = Date.now(),
  storage: KeyValueStorage = AsyncStorage,
): Promise<ReviewPromptState> {
  const state = await loadReviewState(storage);
  const today = localDayKey(now);
  const next: ReviewPromptState = {
    ...state,
    results: state.results + 1,
    days: state.lastDay === today ? state.days : state.days + 1,
    lastDay: today,
  };
  await saveReviewState(next, storage);
  return next;
}

function defaultStoreReview(): StoreReviewAdapter | null {
  try {
    // Lazy so Expo Go / web / tests without the native module don't crash.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-store-review');
    const sr = mod?.default ?? mod;
    if (typeof sr?.isAvailableAsync === 'function' && typeof sr?.requestReview === 'function') {
      return sr as StoreReviewAdapter;
    }
  } catch {
    // Module not available in this build.
  }
  return null;
}

/**
 * Ask the OS to show its review sheet if the user is due and it's available.
 * Returns true when the request was made. The cooldown starts as soon as we ask,
 * whether or not Play decides to show the sheet.
 */
export async function maybeRequestReview(
  options: { now?: number; storage?: KeyValueStorage; storeReview?: StoreReviewAdapter | null } = {},
): Promise<boolean> {
  const now = options.now ?? Date.now();
  const storage = options.storage ?? AsyncStorage;
  if (askedThisSession) return false;

  const state = await loadReviewState(storage);
  if (!isReviewPromptDue(state, now)) return false;

  const storeReview = options.storeReview === undefined ? defaultStoreReview() : options.storeReview;
  if (!storeReview) return false;

  try {
    if (!(await storeReview.isAvailableAsync())) return false;
    askedThisSession = true;
    await saveReviewState({ ...state, lastPromptAt: now }, storage);
    await storeReview.requestReview();
    return true;
  } catch {
    return false;
  }
}
