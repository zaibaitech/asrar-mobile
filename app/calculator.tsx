import { useAds } from '@/contexts/AdContext';
import { useReviewPrompt } from '@/hooks/useReviewPrompt';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BirthProfileData, BirthProfileInput } from '../components/calculator/BirthProfileInput';
import { CalculationTypeSelector } from '../components/calculator/CalculationTypeSelector';
import { CalculatorInput } from '../components/calculator/CalculatorInput';
import { EnhancedResultsDisplay } from '../components/calculator/EnhancedResultsDisplay';
import { BirthProfileResults } from '../components/calculator/results/BirthResultSection';
import { CalculatorColors } from '../constants/CalculatorColors';
import { useLanguage } from '../contexts/LanguageContext';
import { useAbjadSystem } from '../hooks/useAbjadSystem';
import { calculateBirthProfile, validateBirthInput } from '../services/BirthProfileService';
import { EnhancedCalculatorEngine } from '../services/EnhancedCalculatorEngine';
import { BirthInsights, CalculationType, EnhancedCalculationResult } from '../types/calculator-enhanced';

export default function CalculatorScreen() {
  const colors = CalculatorColors;
  const { t } = useLanguage();
  const { recordCalculation, showInterstitialIfReady } = useAds();
  const { onPositiveResult } = useReviewPrompt();

  // Enhanced Calculator State
  const [calculationType, setCalculationType] = useState<CalculationType>('name');
  // App-wide Abjad system (Maghribi default, persisted); switching it re-runs the shown result.
  const { system, setSystem } = useAbjadSystem();
  const silentRecalcRef = useRef(false);
  const lastSystemRef = useRef(system);
  const [isLoading, setIsLoading] = useState(false);
  const [currentResult, setCurrentResult] = useState<EnhancedCalculationResult | null>(null);
  const [activeTab, setActiveTab] = useState<'input' | 'results'>('input');
  const [calculationWarning, setCalculationWarning] = useState<string | null>(null);
  const handleCalculateRef = useRef<() => Promise<void>>(async () => {});
  const lastQuranSelectionRef = useRef<string>('');
  
  // Input fields
  const [arabicInput, setArabicInput] = useState('');
  const [yourName, setYourName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [selectedDivineName, setSelectedDivineName] = useState<number | null>(null);
  const [selectedSurah, setSelectedSurah] = useState<number | null>(null);
  const [selectedAyah, setSelectedAyah] = useState<number | 'basmalah' | null>(null);
  
  // Phrase options
  const [removeVowels, setRemoveVowels] = useState(false);
  const [ignorePunctuation, setIgnorePunctuation] = useState(true);
  const [ignoreSpaces, setIgnoreSpaces] = useState(false);
  
  // Birth profile state
  const [birthData, setBirthData] = useState<BirthProfileData>({
    dateOfBirth: null,
    timeOfBirth: null,
    timeKnown: false,
    placeCity: '',
    placeLatitude: '',
    placeLongitude: '',
    placeTimezone: '',
    linkWithName: false,
    arabicName: '',
    motherName: '',
  });
  const [birthInsights, setBirthInsights] = useState<BirthInsights | null>(null);

  const handleCalculate = async () => {
    if (isLoading) {
      return;
    }

    setCalculationWarning(null);
    setIsLoading(true);
    try {
      let result: EnhancedCalculationResult;

      switch (calculationType) {
        case 'name':
          if (!arabicInput.trim()) return;
          result = await EnhancedCalculatorEngine.calculate({
            type: 'name',
            arabicInput: arabicInput.trim(),
            system
          });
          break;

        case 'lineage':
          if (!yourName.trim() || !motherName.trim()) return;
          result = await EnhancedCalculatorEngine.calculate({
            type: 'lineage',
            yourName: yourName.trim(),
            motherName: motherName.trim(),
            system
          });
          break;

        case 'phrase':
          if (!arabicInput.trim()) return;
          result = await EnhancedCalculatorEngine.calculate({
            type: 'phrase',
            arabicInput: arabicInput.trim(),
            system,
            removeVowels,
            ignorePunctuation,
            ignoreSpaces,
          });
          break;

        case 'quran':
          if (selectedSurah && selectedAyah) {
            // Special case: User selected "Basmalah" from the picker
            if (selectedAyah === 'basmalah') {
              result = await EnhancedCalculatorEngine.calculate({
                type: 'quran',
                pastedAyahText: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ',
                system
              });
            } else {
              result = await EnhancedCalculatorEngine.calculate({
                type: 'quran',
                surahNumber: selectedSurah,
                ayahNumber: selectedAyah,
                system
              });
            }
          } else if (arabicInput.trim()) {
            result = await EnhancedCalculatorEngine.calculate({
              type: 'quran',
              pastedAyahText: arabicInput.trim(),
              system
            });
          } else {
            return;
          }
          break;

        case 'dhikr':
          if (!selectedDivineName) return;
          result = await EnhancedCalculatorEngine.calculate({
            type: 'dhikr',
            divineNameId: selectedDivineName.toString(),
            system
          });
          break;

        case 'general':
          if (!arabicInput.trim()) return;
          result = await EnhancedCalculatorEngine.calculate({
            type: 'general',
            arabicInput: arabicInput.trim(),
            system,
            ignoreSpaces,
          });
          break;

        case 'birth':
          const validation = validateBirthInput({
            dateOfBirth: birthData.dateOfBirth!,
            timeOfBirth: birthData.timeOfBirth ?? undefined,
            timeKnown: birthData.timeKnown,
            placeOfBirth: {
              city: birthData.placeCity,
              latitude: parseFloat(birthData.placeLatitude),
              longitude: parseFloat(birthData.placeLongitude),
              timezone: birthData.placeTimezone,
            },
            arabicName: birthData.linkWithName ? birthData.arabicName : undefined,
            motherName: birthData.linkWithName ? birthData.motherName : undefined,
          });

          if (!validation.valid) {
            setCalculationWarning(validation.errors.join('\n'));
            return;
          }

          const insights = await calculateBirthProfile({
            dateOfBirth: birthData.dateOfBirth!,
            timeOfBirth: birthData.timeOfBirth ?? undefined,
            timeKnown: birthData.timeKnown,
            placeOfBirth: {
              city: birthData.placeCity,
              latitude: parseFloat(birthData.placeLatitude),
              longitude: parseFloat(birthData.placeLongitude),
              timezone: birthData.placeTimezone,
            },
            arabicName: birthData.linkWithName ? birthData.arabicName : undefined,
            motherName: birthData.linkWithName ? birthData.motherName : undefined,
          });

          setBirthInsights(insights);
          if (!silentRecalcRef.current) setActiveTab('results');
          setIsLoading(false);
          if (!silentRecalcRef.current) { const s = recordCalculation(); if (s) showInterstitialIfReady(); onPositiveResult({ adShown: s }); }
          return;

        default:
          return;
      }

      setCurrentResult(result);
      if (!silentRecalcRef.current) setActiveTab('results');
      if (calculationType === 'quran' && selectedSurah && selectedAyah) {
        lastQuranSelectionRef.current = `${selectedSurah}:${selectedAyah}:${system}`;
      }
      if (!silentRecalcRef.current) { const s = recordCalculation(); if (s) showInterstitialIfReady(); onPositiveResult({ adShown: s }); }
    } catch (error) {
      console.error('Calculation error:', error);
      setCurrentResult(null);
      if (!silentRecalcRef.current) setActiveTab('results');

      if (error instanceof Error && error.message === 'EMPTY_SOURCE_TEXT') {
        setCalculationWarning('No text to calculate. Please select a verse or provide Arabic text.');
        return;
      }

      setCalculationWarning('Something went wrong while calculating. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  handleCalculateRef.current = handleCalculate;

  // When the user switches the Abjad system, recompute the result on screen
  // with the new table (no ad count, no tab change).
  useEffect(() => {
    if (lastSystemRef.current === system) {
      return;
    }
    lastSystemRef.current = system;
    // Qur'an verses picked from the list are re-run by the effect below (its key includes the system).
    // The birth profile does not use letter values.
    if (!currentResult || calculationType === 'birth' || (calculationType === 'quran' && selectedSurah && selectedAyah)) {
      return;
    }
    silentRecalcRef.current = true;
    handleCalculateRef.current().finally(() => {
      silentRecalcRef.current = false;
    });
  }, [system, currentResult, calculationType, selectedSurah, selectedAyah]);

  useEffect(() => {
    if (calculationType !== 'quran') {
      return;
    }
    if (!selectedSurah || !selectedAyah) {
      return;
    }
    if (isLoading) {
      return;
    }

    const selectionKey = `${selectedSurah}:${selectedAyah}:${system}`;
    if (lastQuranSelectionRef.current === selectionKey) {
      return;
    }

    lastQuranSelectionRef.current = selectionKey;

    handleCalculateRef.current();
  }, [calculationType, selectedSurah, selectedAyah, system, isLoading]);

  useEffect(() => {
    setCalculationWarning(null);
  }, [calculationType]);

  return (
    <>
      <Stack.Screen options={{ title: 'Calculator', headerShown: true }} />
      <KeyboardAvoidingView 
        style={[styles.container, { backgroundColor: colors.background }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={100}
      >
        {/* Tab Bar */}
        <LinearGradient
          colors={['#1e293b', '#334155']}
          style={styles.tabBar}
        >
          <TouchableOpacity 
            style={[styles.tab, activeTab === 'input' && styles.tabActive]} 
            onPress={() => setActiveTab('input')}
          >
            {activeTab === 'input' && (
              <LinearGradient
                colors={['#6366f1', '#8b5cf6']}
                style={styles.tabGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
              />
            )}
            <Text style={[styles.tabText, { color: activeTab === 'input' ? '#fff' : '#94a3b8' }]}>✍️ {t('calculator.tabs.input')}</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.tab, activeTab === 'results' && styles.tabActive]} 
            onPress={() => setActiveTab('results')} 
            disabled={!currentResult}
          >
            {activeTab === 'results' && (
              <LinearGradient
                colors={['#6366f1', '#8b5cf6']}
                style={styles.tabGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
              />
            )}
            <Text style={[styles.tabText, { color: activeTab === 'results' ? '#fff' : '#94a3b8', opacity: currentResult ? 1 : 0.4 }]}>✨ {t('calculator.tabs.results')}</Text>
          </TouchableOpacity>
        </LinearGradient>

        {/* Content */}
        {activeTab === 'input' && (
          <ScrollView 
            style={{ flex: 1 }}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Calculation Type Selector */}
            <CalculationTypeSelector
              selectedType={calculationType}
              onTypeChange={setCalculationType}
            />

            {/* Birth Profile Input */}
            {calculationType === 'birth' ? (
              <BirthProfileInput
                data={birthData}
                onChange={setBirthData}
                onCalculate={handleCalculate}
                isLoading={isLoading}
              />
            ) : (
              /* Enhanced Calculator Input */
              <CalculatorInput
                calculationType={calculationType}
                system={system}
                onSystemChange={setSystem}
                arabicInput={arabicInput}
                onArabicInputChange={setArabicInput}
                yourName={yourName}
                onYourNameChange={setYourName}
                motherName={motherName}
                onMotherNameChange={setMotherName}
                selectedDivineName={selectedDivineName}
                onDivineNameChange={setSelectedDivineName}
                selectedSurah={selectedSurah}
                onSurahChange={setSelectedSurah}
                selectedAyah={selectedAyah}
                onAyahChange={setSelectedAyah}
                removeVowels={removeVowels}
                onRemoveVowelsChange={setRemoveVowels}
                ignorePunctuation={ignorePunctuation}
                onIgnorePunctuationChange={setIgnorePunctuation}
                ignoreSpaces={ignoreSpaces}
                onIgnoreSpacesChange={setIgnoreSpaces}
                onCalculate={handleCalculate}
                isLoading={isLoading}
              />
            )}
          </ScrollView>
        )}

        {activeTab === 'results' && (
          currentResult ? (
            <EnhancedResultsDisplay result={currentResult} />
          ) : birthInsights ? (
            <BirthProfileResults insights={birthInsights} />
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateTitle}>
                {calculationWarning ? 'No Text to Calculate' : 'Awaiting Calculation'}
              </Text>
              <Text style={styles.emptyStateMessage}>
                {calculationWarning ?? 'Calculate from the Input tab to view your results.'}
              </Text>
            </View>
          )
        )}
      </KeyboardAvoidingView>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabBar: { 
    flexDirection: 'row',
    paddingTop: 8,
    paddingBottom: 4,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#475569'
  },
  tab: { 
    flex: 1, 
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    marginHorizontal: 4,
    borderRadius: 12,
    position: 'relative',
    overflow: 'hidden'
  },
  tabActive: {
    elevation: 4,
    shadowColor: '#6366f1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  tabGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: 12,
  },
  tabText: { 
    fontSize: 13, 
    fontWeight: '700',
    zIndex: 1
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 40,
  },
  emptyState: {
    flex: 1,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  emptyStateTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#f8fafc',
  },
  emptyStateMessage: {
    fontSize: 14,
    color: '#94a3b8',
    textAlign: 'center',
    lineHeight: 20,
  },
});
