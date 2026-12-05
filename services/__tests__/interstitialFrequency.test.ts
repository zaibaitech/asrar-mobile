import {
  INTERSTITIAL_FREQUENCY_RULES,
  evaluateInterstitialFrequency,
} from '../interstitialFrequency';

const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date(2026, 11, 1, 12, 0, 0).getTime();
const FREQ = INTERSTITIAL_FREQUENCY_RULES.calculationFrequency;
const MIN_INTERVAL = INTERSTITIAL_FREQUENCY_RULES.minIntervalMs;

function decide(
  overrides: Partial<Parameters<typeof evaluateInterstitialFrequency>[0]>
) {
  return evaluateInterstitialFrequency({
    now: T0,
    firstLaunchAt: T0,
    calculationCount: FREQ,
    lastInterstitialAt: null,
    ...overrides,
  });
}

describe('evaluateInterstitialFrequency', () => {
  it('blocks interstitials on day 0, even on the N-th calculation', () => {
    expect(decide({ now: T0, firstLaunchAt: T0, calculationCount: FREQ })).toBe(false);
    expect(
      decide({ now: T0 + 12 * 60 * 60 * 1000, firstLaunchAt: T0, calculationCount: FREQ })
    ).toBe(false);
  });

  it('still blocks just before the 7-day grace period ends', () => {
    expect(
      decide({
        now: T0 + INTERSTITIAL_FREQUENCY_RULES.gracePeriodDays * DAY - 1,
        firstLaunchAt: T0,
        calculationCount: FREQ,
      })
    ).toBe(false);
  });

  it('allows an interstitial on day 8 when the calculation is a multiple of 5 and no ad was just shown', () => {
    expect(
      decide({
        now: T0 + 8 * DAY,
        firstLaunchAt: T0,
        calculationCount: FREQ,
        lastInterstitialAt: null,
      })
    ).toBe(true);
  });

  it('enforces the every-5th calculation rule after the grace period', () => {
    const now = T0 + 8 * DAY;
    for (const count of [1, 2, 3, 4, 6, 7, 8, 9]) {
      expect(decide({ now, firstLaunchAt: T0, calculationCount: count })).toBe(false);
    }
    expect(decide({ now, firstLaunchAt: T0, calculationCount: 5 })).toBe(true);
    expect(decide({ now, firstLaunchAt: T0, calculationCount: 10 })).toBe(true);
  });

  it('enforces a 3-minute gap since the last interstitial', () => {
    const now = T0 + 8 * DAY;
    expect(
      decide({
        now,
        firstLaunchAt: T0,
        calculationCount: 10,
        lastInterstitialAt: now - (MIN_INTERVAL - 1),
      })
    ).toBe(false);
    expect(
      decide({
        now,
        firstLaunchAt: T0,
        calculationCount: 10,
        lastInterstitialAt: now - MIN_INTERVAL,
      })
    ).toBe(true);
  });

  it('does not show when the first-launch timestamp is still unknown', () => {
    expect(decide({ firstLaunchAt: null, now: T0 + 8 * DAY, calculationCount: 5 })).toBe(
      false
    );
  });
});
