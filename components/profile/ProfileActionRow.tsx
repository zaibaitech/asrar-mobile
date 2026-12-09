/**
 * ProfileActionRow
 * Full-width tappable row: leading icon, label, trailing chevron (or custom icon).
 * Presentational only: the caller passes the handler.
 */

import { BrandColors, DarkTheme } from '@/constants/DarkTheme';
import { useRTL } from '@/hooks/useRTL';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export type ProfileActionTone = 'accent' | 'positive' | 'danger' | 'critical' | 'neutral';

const TONES: Record<ProfileActionTone, { color: string; background: string; border: string }> = {
  accent: { color: BrandColors.accentText, background: 'rgba(99, 102, 241, 0.1)', border: 'rgba(99, 102, 241, 0.3)' },
  positive: { color: '#10b981', background: 'rgba(16, 185, 129, 0.1)', border: 'rgba(16, 185, 129, 0.3)' },
  danger: { color: '#ef4444', background: 'rgba(239, 68, 68, 0.1)', border: 'rgba(239, 68, 68, 0.3)' },
  critical: { color: '#dc2626', background: 'rgba(220, 38, 38, 0.1)', border: 'rgba(220, 38, 38, 0.3)' },
  neutral: { color: DarkTheme.textSecondary, background: 'rgba(255, 255, 255, 0.04)', border: DarkTheme.borderSubtle },
};

interface ProfileActionRowProps {
  icon: IoniconName;
  label: string;
  onPress: () => void;
  tone?: ProfileActionTone;
  /** Trailing icon; defaults to a chevron that follows the reading direction */
  trailingIcon?: IoniconName;
  compact?: boolean;
}

export function ProfileActionRow({
  icon,
  label,
  onPress,
  tone = 'neutral',
  trailingIcon,
  compact = false,
}: Readonly<ProfileActionRowProps>) {
  const { row, isRTL, textAlign, writingDirection } = useRTL();
  const palette = TONES[tone];
  const trailing = trailingIcon ?? (isRTL ? 'chevron-back' : 'chevron-forward');

  return (
    <TouchableOpacity
      style={[
        styles.row,
        compact && styles.rowCompact,
        { flexDirection: row, backgroundColor: palette.background, borderColor: palette.border },
      ]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={20} color={palette.color} />
      <Text style={[styles.label, { color: palette.color, textAlign, writingDirection }]}>{label}</Text>
      <Ionicons name={trailing} size={compact ? 16 : 20} color={DarkTheme.textSecondary} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
  },
  rowCompact: {
    padding: 12,
    borderRadius: 10,
  },
  label: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
  },
});
