/**
 * Type definitions for Home Screen components
 */

import type { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { ElementType } from '../../contexts/ThemeContext';

/** Valid Ionicons glyph name */
export type IoniconName = ComponentProps<typeof Ionicons>['name'];

export interface ModuleCardProps {
  title: string;
  titleArabic: string;
  description: string;
  /** Legacy emoji icon. Prefer iconName. */
  icon?: string;
  /** Ionicons glyph rendered in the card's icon tile */
  iconName?: IoniconName;
  element: ElementType;
  onPress: () => void;
  comingSoon?: boolean;
  /** On tablet+, pass a calculated pixel width so the card fills its column */
  cardWidth?: number;
}

export interface WidgetProps {
  title: string;
  value: string | number;
  icon: string;
  element?: ElementType;
  onPress?: () => void;
}

export interface DhikrCounterState {
  count: number;
  lastUpdated: Date;
}

export interface DailyQuote {
  text: string;
  textArabic?: string;
  source: string;
  date: string;
}

export interface BlessedDayInfo {
  dayName: string;
  dayNameArabic: string;
  blessing: string;
  element: ElementType;
}
