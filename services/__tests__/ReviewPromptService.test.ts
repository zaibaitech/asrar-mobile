jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import {
  EMPTY_REVIEW_STATE,
  REVIEW_COOLDOWN_DAYS,
  REVIEW_PROMPT_STORAGE_KEY,
  isReviewPromptDue,
  loadReviewState,
  maybeRequestReview,
  parseReviewState,
  recordPositiveResult,
  resetReviewPromptSession,
  type KeyValueStorage,
  type StoreReviewAdapter,
} from '../ReviewPromptService';

const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date(2026, 11, 1, 12, 0, 0).getTime();

function memoryStorage(): KeyValueStorage & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return {
    data,
    getItem: async (k) => (k in data ? data[k] : null),
    setItem: async (k, v) => {
      data[k] = v;
    },
  };
}

function fakeStore(available = true) {
  const calls = { request: 0 };
  const adapter: StoreReviewAdapter = {
    isAvailableAsync: async () => available,
    requestReview: async () => {
      calls.request += 1;
    },
  };
  return { adapter, calls };
}

beforeEach(() => resetReviewPromptSession());

describe('isReviewPromptDue', () => {
  const base = { ...EMPTY_REVIEW_STATE };
  it('is not due on first launch / first day, even after many results', () => {
    expect(isReviewPromptDue({ ...base, results: 10, days: 1, lastDay: 'x' }, T0)).toBe(false);
    expect(isReviewPromptDue(base, T0)).toBe(false);
  });
  it('is due after 3 results across at least 2 days', () => {
    expect(isReviewPromptDue({ ...base, results: 3, days: 2 }, T0)).toBe(true);
    expect(isReviewPromptDue({ ...base, results: 2, days: 2 }, T0)).toBe(false);
  });
  it('is due on the 3rd distinct day', () => {
    expect(isReviewPromptDue({ ...base, results: 3, days: 3 }, T0)).toBe(true);
  });
  it('respects the cooldown, and a clock that moved backwards', () => {
    const due = { ...base, results: 5, days: 4 };
    expect(isReviewPromptDue({ ...due, lastPromptAt: T0 - (REVIEW_COOLDOWN_DAYS - 1) * DAY }, T0)).toBe(false);
    expect(isReviewPromptDue({ ...due, lastPromptAt: T0 - REVIEW_COOLDOWN_DAYS * DAY }, T0)).toBe(true);
    expect(isReviewPromptDue({ ...due, lastPromptAt: T0 + DAY }, T0)).toBe(false);
  });
});

describe('recordPositiveResult', () => {
  it('counts results and distinct days, and stores only counters', async () => {
    const storage = memoryStorage();
    await recordPositiveResult(T0, storage);
    await recordPositiveResult(T0 + 1000, storage);
    const s = await recordPositiveResult(T0 + DAY, storage);
    expect(s.results).toBe(3);
    expect(s.days).toBe(2);
    const saved = JSON.parse(storage.data[REVIEW_PROMPT_STORAGE_KEY]);
    expect(Object.keys(saved).sort()).toEqual(['days', 'lastDay', 'lastPromptAt', 'results']);
  });
  it('survives corrupt storage', async () => {
    expect(parseReviewState('not json')).toEqual(EMPTY_REVIEW_STATE);
    expect(parseReviewState('{"results":"x","days":-1}')).toEqual(EMPTY_REVIEW_STATE);
    const storage = memoryStorage();
    storage.data[REVIEW_PROMPT_STORAGE_KEY] = '{bad';
    expect(await loadReviewState(storage)).toEqual(EMPTY_REVIEW_STATE);
  });
});

describe('maybeRequestReview', () => {
  it('does not ask before the user is due', async () => {
    const storage = memoryStorage();
    const { adapter, calls } = fakeStore();
    await recordPositiveResult(T0, storage);
    expect(await maybeRequestReview({ now: T0, storage, storeReview: adapter })).toBe(false);
    expect(calls.request).toBe(0);
  });

  it('asks once when due, then not again in the cooldown or in the same session', async () => {
    const storage = memoryStorage();
    const { adapter, calls } = fakeStore();
    await recordPositiveResult(T0, storage);
    await recordPositiveResult(T0 + DAY, storage);
    await recordPositiveResult(T0 + DAY + 1, storage);
    expect(await maybeRequestReview({ now: T0 + DAY + 2, storage, storeReview: adapter })).toBe(true);
    expect(calls.request).toBe(1);
    expect(await maybeRequestReview({ now: T0 + DAY + 3, storage, storeReview: adapter })).toBe(false);

    resetReviewPromptSession(); // new app session, still inside cooldown
    await recordPositiveResult(T0 + 5 * DAY, storage);
    expect(await maybeRequestReview({ now: T0 + 5 * DAY, storage, storeReview: adapter })).toBe(false);

    resetReviewPromptSession(); // cooldown over
    await recordPositiveResult(T0 + 60 * DAY, storage);
    expect(await maybeRequestReview({ now: T0 + 60 * DAY, storage, storeReview: adapter })).toBe(true);
    expect(calls.request).toBe(2);
  });

  it('does nothing when the store review API is unavailable', async () => {
    const storage = memoryStorage();
    await recordPositiveResult(T0, storage);
    await recordPositiveResult(T0 + DAY, storage);
    await recordPositiveResult(T0 + 2 * DAY, storage);
    const { adapter, calls } = fakeStore(false);
    expect(await maybeRequestReview({ now: T0 + 2 * DAY, storage, storeReview: adapter })).toBe(false);
    expect(await maybeRequestReview({ now: T0 + 2 * DAY, storage, storeReview: null })).toBe(false);
    expect(calls.request).toBe(0);
    expect((await loadReviewState(storage)).lastPromptAt).toBeNull();
  });
});
