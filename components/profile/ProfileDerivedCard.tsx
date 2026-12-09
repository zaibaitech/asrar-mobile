/**
 * ProfileDerivedCard
 * Read-only preview of values derived from the date of birth.
 */

import { ProfileSectionCard } from '@/components/profile/ProfileSectionCard';
import { BrandColors, DarkTheme } from '@/constants/DarkTheme';
import { useLanguage } from '@/contexts/LanguageContext';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

interface ProfileDerivedCardProps {
  burj: string;
  element: string | null;
  ascendant: string | null;
}

export function ProfileDerivedCard({ burj, element, ascendant }: Readonly<ProfileDerivedCardProps>) {
  const { t } = useLanguage();

  return (
    <ProfileSectionCard icon="analytics-outline" title={t('profile.astro.title')}>
      <View style={styles.row}>
        <View style={styles.item}>
          <Text style={styles.label}>{t('profile.astro.sign')}</Text>
          <Text style={styles.value}>{burj}</Text>
        </View>
        <View style={styles.item}>
          <Text style={styles.label}>{t('profile.astro.element')}</Text>
          <Text style={styles.value}>{element}</Text>
        </View>
      </View>
      {!!ascendant && (
        <View style={[styles.row, styles.rowSpaced]}>
          <View style={styles.item}>
            <Text style={styles.label}>{t('profile.astro.ascendant')}</Text>
            <Text style={styles.value}>{ascendant}</Text>
          </View>
        </View>
      )}
    </ProfileSectionCard>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  rowSpaced: {
    marginTop: 12,
  },
  item: {
    alignItems: 'center',
  },
  label: {
    fontSize: 12,
    color: DarkTheme.textSecondary,
    marginBottom: 4,
  },
  value: {
    fontSize: 18,
    fontWeight: '600',
    color: BrandColors.accentText,
  },
});
