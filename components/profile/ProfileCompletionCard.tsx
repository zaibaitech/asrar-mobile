/**
 * ProfileCompletionCard
 * Completion percentage, missing fields and personalization level.
 * Receives values already computed by ProfileContext; no data logic here.
 */

import { BrandColors, DarkTheme } from '@/constants/DarkTheme';
import { useLanguage } from '@/contexts/LanguageContext';
import { useRTL } from '@/hooks/useRTL';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

interface ProfileCompletionCardProps {
  completionPercent: number;
  missingFields: string[];
  personalizationLevel: number;
}

export function ProfileCompletionCard({
  completionPercent,
  missingFields,
  personalizationLevel,
}: Readonly<ProfileCompletionCardProps>) {
  const { t, tSafe } = useLanguage();
  const { row, textAlign, writingDirection } = useRTL();
  const levelKeys = ['none', 'basic', 'enhanced', 'full'] as const;
  const levelKey = levelKeys[personalizationLevel];

  return (
    <LinearGradient
      colors={['rgba(79, 70, 229, 0.22)', 'rgba(147, 51, 234, 0.08)']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}
    >
      <View style={[styles.header, { flexDirection: row }]}>
        <Ionicons
          name={completionPercent === 100 ? 'checkmark-circle' : 'information-circle'}
          size={24}
          color={BrandColors.accentText}
        />
        <Text style={[styles.title, { textAlign, writingDirection }]}>{t('profile.complete')}</Text>
      </View>

      {completionPercent < 100 && (
        <Text style={[styles.text, { textAlign, writingDirection }]}>
          {tSafe('profileScreen.completion.missingFields', 'Add {fields} to unlock full personalization')
            .replace('{fields}', missingFields.join(', '))}
        </Text>
      )}

      <View style={styles.bar}>
        <View style={[styles.progress, { width: `${completionPercent}%` }]} />
      </View>

      <View style={[styles.levelRow, { flexDirection: row }]}>
        <Text style={styles.levelLabel}>{t('profile.personalizationLevel')}:</Text>
        <View style={styles.levelBadge}>
          <Text style={styles.levelText}>{levelKey ? t(`profile.levels.${levelKey}`) : ''}</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: BrandColors.indigoBorder,
  },
  header: {
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  title: {
    flex: 1,
    fontSize: 18,
    fontWeight: '600',
    color: DarkTheme.textPrimary,
  },
  text: {
    fontSize: 14,
    color: DarkTheme.textSecondary,
    marginBottom: 12,
  },
  bar: {
    height: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progress: {
    height: '100%',
    backgroundColor: BrandColors.indigo,
  },
  levelRow: {
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  levelLabel: {
    fontSize: 14,
    color: DarkTheme.textSecondary,
  },
  levelBadge: {
    backgroundColor: BrandColors.indigoTint,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  levelText: {
    fontSize: 12,
    fontWeight: '600',
    color: BrandColors.accentText,
  },
});
