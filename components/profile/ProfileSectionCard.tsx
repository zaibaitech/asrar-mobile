/**
 * ProfileSectionCard
 * Card with an icon chip, a section header and an optional description.
 * Presentational only: it never touches profile data.
 */

import { BrandColors, DarkTheme } from '@/constants/DarkTheme';
import { useRTL } from '@/hooks/useRTL';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

interface ProfileSectionCardProps {
  icon: IoniconName;
  title: string;
  description?: string;
  children?: React.ReactNode;
}

export function ProfileSectionCard({ icon, title, description, children }: Readonly<ProfileSectionCardProps>) {
  const { row, textAlign, writingDirection } = useRTL();

  return (
    <View style={styles.card}>
      <View style={[styles.header, { flexDirection: row }]}>
        <View style={styles.iconChip}>
          <Ionicons name={icon} size={20} color={BrandColors.accentText} />
        </View>
        <View style={styles.headerText}>
          <Text style={[styles.title, { textAlign, writingDirection }]}>{title}</Text>
          {!!description && (
            <Text style={[styles.description, { textAlign, writingDirection }]}>{description}</Text>
          )}
        </View>
      </View>
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: DarkTheme.borderSubtle,
    padding: 16,
    marginBottom: 16,
  },
  header: {
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  iconChip: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: BrandColors.indigoTint,
    borderWidth: 1,
    borderColor: BrandColors.indigoBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: DarkTheme.textPrimary,
  },
  description: {
    fontSize: 13,
    color: DarkTheme.textSecondary,
    marginTop: 2,
    lineHeight: 18,
  },
  body: {},
});
