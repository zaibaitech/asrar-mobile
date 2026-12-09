/**
 * useRTL
 * ======
 * Layout helpers for right-to-left languages (Arabic today, Urdu when it is added).
 *
 * The app does not call I18nManager.forceRTL (that needs an app restart), so layouts are
 * flipped per component. `flip` is only true when the language direction and the native
 * layout direction disagree, so devices whose system language is already RTL
 * (I18nManager.isRTL === true) are not flipped twice.
 */

import { useLanguage } from '@/contexts/LanguageContext';
import { I18nManager } from 'react-native';

/** Language codes that are written right-to-left. */
export const RTL_LANGUAGES: readonly string[] = ['ar', 'ur'];

export function isRTLLanguage(language: string): boolean {
  return RTL_LANGUAGES.includes(language);
}

export interface RTLHelpers {
  /** True when the current app language is written right-to-left */
  isRTL: boolean;
  /** Use for flexDirection of rows so the first child sits at the reading start */
  row: 'row' | 'row-reverse';
  /** alignItems / alignSelf value that means "start of the reading direction" */
  alignStart: 'flex-start' | 'flex-end';
  /** alignItems / alignSelf value that means "end of the reading direction" */
  alignEnd: 'flex-start' | 'flex-end';
  /** Absolute text alignment for the reading start */
  textAlign: 'left' | 'right';
  writingDirection: 'ltr' | 'rtl';
}

export function useRTL(): RTLHelpers {
  const { language } = useLanguage();
  const isRTL = isRTLLanguage(language);
  const flip = isRTL !== I18nManager.isRTL;
  return {
    isRTL,
    row: flip ? 'row-reverse' : 'row',
    alignStart: flip ? 'flex-end' : 'flex-start',
    alignEnd: flip ? 'flex-start' : 'flex-end',
    textAlign: isRTL ? 'right' : 'left',
    writingDirection: isRTL ? 'rtl' : 'ltr',
  };
}
