/**
 * Call `onPositiveResult()` right after a finished result is on screen.
 * It counts the result and, when the user is due (see ReviewPromptService), asks the
 * OS for its in-app review sheet after a short pause. Pass `adShown: true` when an
 * interstitial ad is being shown for the same result so the two never collide.
 * The pending request is cancelled if the screen goes away first.
 */
import { useCallback, useEffect, useRef } from 'react';
import {
  REVIEW_PROMPT_DELAY_MS,
  isReviewPromptDue,
  maybeRequestReview,
  recordPositiveResult,
} from '../services/ReviewPromptService';

export function useReviewPrompt(): { onPositiveResult: (options?: { adShown?: boolean }) => void } {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const onPositiveResult = useCallback((options?: { adShown?: boolean }) => {
    void (async () => {
      try {
        const state = await recordPositiveResult();
        if (options?.adShown || !isReviewPromptDue(state, Date.now())) return;
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          void maybeRequestReview();
        }, REVIEW_PROMPT_DELAY_MS);
      } catch {
        // Never let review bookkeeping affect a calculation.
      }
    })();
  }, []);

  return { onPositiveResult };
}
