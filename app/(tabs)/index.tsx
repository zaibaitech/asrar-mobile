/**
 * Asrār Everyday - Home Screen
 * 
 * Design Philosophy: Daily Companion
 * - Show less, guide more
 * - Respect the user's time
 * - Focus on daily alignment, not overwhelming features
 * 
 * Structure:
 * 1. Compact Header (minimal padding)
 * 2. Daily Overview Section:
 *    - Daily Energy (full-width primary)
 *    - Action Pills (inline buttons)
 *    - Next Prayer + Today's Blessing (2-column row)
 * 3. Quick Access: 2×2 grid shortcuts
 * 4. Spiritual Modules: Collapsible
 * 
 * Performance Optimizations:
 * - Memoized components
 * - Reduced vertical spacing
 * - Optimized animations
 */

import { AdBanner } from '@/components/ads';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RealTimeDailyGuidance } from '../../components/divine-timing/RealTimeDailyGuidance';
import { ModuleCard } from '../../components/home';
import { MomentAlignmentStrip } from '../../components/home/MomentAlignmentStrip';
import { RightStackWidgets } from '../../components/home/RightStackWidgets';
import { RotatingCardContent } from '../../components/home/RotatingCardContent';
import { ModuleCardProps } from '../../components/home/types';
import { DarkTheme, ElementAccents, Spacing, Typography } from '../../constants/DarkTheme';
import { useLanguage } from '../../contexts/LanguageContext';
import { useProfile } from '../../contexts/ProfileContext';
import { useNowTicker } from '../../hooks/useNowTicker';
import { useResponsive } from '../../hooks/useResponsive';
import {
    fetchPrayerTimes,
    getNextPrayer,
    getTimeUntilPrayer
} from '../../services/api/prayerTimes';
import { DailyGuidance, getDailyGuidance } from '../../services/DailyGuidanceService';
import { getTodayBlessing } from '../../services/DayBlessingService';
import { getBestLocation } from '../../services/LocationCacheService';
import { getMomentAlignment, MomentAlignment } from '../../services/MomentAlignmentService';
import { calculatePlanetaryHours, getPlanetaryDayBoundariesForNow, type PlanetaryDayBoundaries, PlanetaryHourData } from '../../services/PlanetaryHoursService';
import { deriveBurjFromDOB, deriveElementFromBurj } from '../../services/ProfileDerivationService';
import { getDignityScoreFromTransits } from '../../services/SimpleAlignmentBadge';
import { getAllTransits } from '../../services/TransitService';

/**
 * Module configuration for all spiritual features
 * Unified grid combining primary modules and quick access tools
 * Each module has element-based theming and navigation
 * NOTE: Titles and descriptions are now fetched from translations using t() function
 */
const getModules = (t: any): (Omit<ModuleCardProps, 'onPress'> & { id: string })[] => [
  {
    id: 'calculator',
    title: t('modules.calculator.title'),
    titleArabic: 'حاسبة الأبجد',
    description: t('modules.calculator.description'),
    iconName: 'calculator-outline' as const,
    element: 'fire',
    comingSoon: false,
  },
  {
    id: 'nameDestiny',
    title: t('modules.nameDestiny.title'),
    titleArabic: 'قدر الأسماء',
    description: t('modules.nameDestiny.description'),
    iconName: 'document-text-outline' as const,
    element: 'earth',
    comingSoon: false,
  },
  {
    id: 'whoAmI',
    title: t('modules.whoAmI.title'),
    titleArabic: 'مَن أنا',
    description: t('modules.whoAmI.description'),
    iconName: 'person-circle-outline' as const,
    element: 'water',
    comingSoon: false,
  },
  // Guided Istikhara is dev-only for now (see handleModulePress guard below)
  // — kept in the array only in __DEV__ so its tile never renders in production.
  ...(__DEV__ ? [{
    id: 'guidedIstikhara',
    title: t('modules.guidedIstikhara.title'),
    titleArabic: 'الاستخارة الموجهة',
    description: t('modules.guidedIstikhara.description'),
    iconName: 'leaf-outline' as const,
    element: 'earth' as const,
    comingSoon: false,
  }] : []),
  {
    id: 'bestDates',
    title: t('modules.bestDates.title'),
    titleArabic: 'الاختيارات',
    description: t('modules.bestDates.description'),
    iconName: 'calendar-outline' as const,
    element: 'air',
    comingSoon: false,
  },
  {
    id: 'compatibility',
    title: t('modules.compatibility.title'),
    titleArabic: 'التوافق',
    description: t('modules.compatibility.description'),
    iconName: 'scale-outline' as const,
    element: 'air',
    comingSoon: false,
  },
  // Divine Timing module hidden for V1 launch
  // {
  //   id: 'divineTiming',
  //   title: t('modules.divineTiming.title'),
  //   titleArabic: 'التوقيت الإلهي',
  //   description: t('modules.divineTiming.description'),
  //   icon: '🕰️',
  //   element: 'fire',
  //   comingSoon: false,
  // },
  {
    id: 'prayerTimes',
    title: t('modules.prayerTimes.title'),
    titleArabic: 'مواقيت الصلاة',
    description: t('modules.prayerTimes.description'),
    iconName: 'time-outline' as const,
    element: 'water',
    comingSoon: false,
  },
  {
    id: 'quran',
    title: t('modules.quran.title'),
    titleArabic: 'القرآن الكريم',
    description: t('modules.quran.description'),
    iconName: 'book-outline' as const,
    element: 'water',
    comingSoon: false,
  },
  {
    id: 'qibla',
    title: t('modules.qibla.title'),
    titleArabic: 'القبلة',
    description: t('modules.qibla.description'),
    iconName: 'compass-outline' as const,
    element: 'earth',
    comingSoon: false,
  },
  // Dhikr modules hidden temporarily for V1 launch
  // {
  //   id: 'dhikrCounter',
  //   title: t('modules.dhikrCounter.title'),
  //   titleArabic: 'عداد الأذكار',
  //   description: t('modules.dhikrCounter.description'),
  //   icon: '📿',
  //   element: 'air',
  //   comingSoon: false,
  // },
  // {
  //   id: 'zikr',
  //   title: t('modules.zikr.title'),
  //   titleArabic: 'مركز الأذكار',
  //   description: t('modules.zikr.description'),
  //   icon: '🤲',
  //   element: 'spirit',
  //   comingSoon: false,
  // },
];

function getModuleAccentColor(element: string): string {
  if (element === 'fire') return ElementAccents.fire.primary;
  if (element === 'water') return ElementAccents.water.primary;
  if (element === 'earth') return ElementAccents.earth.primary;
  return ElementAccents.air.primary;
}

export default function HomeScreen() {
  const { t, tSafe, language } = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile, completionStatus } = useProfile();
  
  // Moment alignment and daily energy features require DOB, not name
  const hasProfileDOB = Boolean(profile?.dobISO);

  const profileRef = React.useRef(profile);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);
  
  // Get modules with translations
  const MODULES = useMemo(() => getModules(t), [t]);

  const responsive = useResponsive();

  // BATTERY OPTIMIZATION: Use 30s ticker for home screen.
  // Planetary hour countdown doesn't need sub-minute precision.
  // Detail screens can use 1s precision if needed.
  const now = useNowTicker(30_000);
  
  const [dailyGuidance, setDailyGuidance] = useState<DailyGuidance | null>(null);
  const [momentAlignment, setMomentAlignment] = useState<MomentAlignment | null>(null);
  const [modulesExpanded, setModulesExpanded] = useState(false);

  // Prefer zodiac-derived (DOB) element for the "You" pill in Moment Alignment.
  // Falls back to name-derived zahirElement when DOB is missing.
  const momentAlignmentUserElement = useMemo(() => {
    if (profile?.dobISO) {
      const burj = deriveBurjFromDOB(profile.dobISO);
      if (burj) return deriveElementFromBurj(burj.burjIndex);
    }
    return momentAlignment?.zahirElement;
  }, [profile?.dobISO, momentAlignment?.zahirElement]);
  
  // Prayer times & planetary hours state
  const [nextPrayer, setNextPrayer] = useState<{ name: string; nameArabic: string; time: string } | null>(null);
  const [prayerCountdown, setPrayerCountdown] = useState('');
  const [prayerLoading, setPrayerLoading] = useState(false);
  const [planetaryData, setPlanetaryData] = useState<PlanetaryHourData | null>(null);
  const [prayerTimesData, setPrayerTimesData] = useState<any>(null);
  const [planetaryBoundaries, setPlanetaryBoundaries] = useState<PlanetaryDayBoundaries | null>(null);
  const [tomorrowBlessing, setTomorrowBlessing] = useState<any>(null);
  const [hourPlanetDignityScore, setHourPlanetDignityScore] = useState<number | undefined>(undefined);

  // BATTERY OPTIMIZATION: 5-minute ticker for boundary/timing recalculation.
  // Planetary boundaries only change at sunrise/sunset, no need for per-minute updates.
  const minuteNow = useNowTicker(5 * 60_000);

  const hasRequestedLocationRef = React.useRef(false);
  const nextPrayerRef = React.useRef<typeof nextPrayer>(null);
  const lastPrayerLoadAtRef = React.useRef<number>(0);
  const lastRefreshAtRef = React.useRef<number>(0);
  const lastBoundaryCheckRef = React.useRef<string>('');

  useEffect(() => {
    nextPrayerRef.current = nextPrayer;
  }, [nextPrayer]);
  
  // BATTERY OPTIMIZATION: Only recompute boundaries when location changes or on 5-min tick.
  // Skip if we already computed for this tick.
  useEffect(() => {
    const lat = prayerTimesData?.meta?.latitude ?? profile.location?.latitude;
    const lon = prayerTimesData?.meta?.longitude ?? profile.location?.longitude;
    if (typeof lat !== 'number' || typeof lon !== 'number') return;

    // Skip if we already computed boundaries for this time window
    const boundaryKey = `${Math.floor(minuteNow.getTime() / 300000)}_${lat.toFixed(2)}_${lon.toFixed(2)}`;
    if (lastBoundaryCheckRef.current === boundaryKey && planetaryBoundaries) return;
    lastBoundaryCheckRef.current = boundaryKey;

    let cancelled = false;
    (async () => {
      const boundaries = await getPlanetaryDayBoundariesForNow({ latitude: lat, longitude: lon }, { now: minuteNow });
      if (!cancelled) setPlanetaryBoundaries(boundaries);
    })();

    return () => {
      cancelled = true;
    };
  }, [minuteNow, prayerTimesData?.meta?.latitude, prayerTimesData?.meta?.longitude, profile.location?.latitude, profile.location?.longitude, planetaryBoundaries]);

  // Compute current/next planetary hours every second for countdown accuracy.
  useEffect(() => {
    if (!planetaryBoundaries) return;
    const planetary = calculatePlanetaryHours(
      planetaryBoundaries.sunrise,
      planetaryBoundaries.sunset,
      planetaryBoundaries.nextSunrise,
      now
    );
    setPlanetaryData(planetary);
  }, [planetaryBoundaries, now]);

  // Directly (and cheaply) derive the current hour planet's dignity score from live
  // transit data — the same real-time JPL Horizons source (getAllTransits) that
  // Show Timeline uses, rather than PlanetaryConditionService's hourly edge-function-
  // cached ephemeris, which can briefly disagree on which sign a planet occupies and
  // produce a wrong tier (e.g. "Excellent" when the planet is actually peregrine/Neutral).
  useEffect(() => {
    const planet = planetaryData?.currentHour?.planet;
    if (!planet) return;

    let cancelled = false;
    (async () => {
      try {
        const transits = await getAllTransits();
        if (cancelled) return;
        const score = getDignityScoreFromTransits(planet, transits);
        setHourPlanetDignityScore(score);
      } catch (error) {
        console.warn('[Home] Failed to get transit dignity score:', error);
        if (!cancelled) setHourPlanetDignityScore(undefined);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [planetaryData?.currentHour?.planet, minuteNow]);

  // Planet transits are now personalized inside RightStackWidgets (by user zodiac sign)
  
  // Load real-time daily energy / guidance
  const loadDailyGuidance = useCallback(async () => {
    const guidance = await getDailyGuidance(profileRef.current);
    setDailyGuidance(guidance);
  }, []);
  
  // Load moment alignment
  const loadMomentAlignment = useCallback(async () => {
    try {
      const currentProfile = profileRef.current;
      const lat = prayerTimesData?.meta?.latitude ?? currentProfile.location?.latitude;
      const lon = prayerTimesData?.meta?.longitude ?? currentProfile.location?.longitude;
      const alignment = await getMomentAlignment(
        currentProfile,
        new Date(),
        typeof lat === 'number' && typeof lon === 'number'
          ? { location: { latitude: lat, longitude: lon } }
          : undefined
      );
      setMomentAlignment(alignment);
    } catch (error) {
      console.error('Error loading moment alignment:', error);
    }
  }, [prayerTimesData?.meta?.latitude, prayerTimesData?.meta?.longitude]);

  // Load prayer times
  const loadPrayerTimes = useCallback(async () => {
    try {
      // Throttle: avoid multiple calls on mount + focus.
      const nowMs = Date.now();
      if (nowMs - lastPrayerLoadAtRef.current < 15_000) {
        return;
      }
      lastPrayerLoadAtRef.current = nowMs;

      // If we already have something to render, don't flip to a loading spinner.
      if (!nextPrayerRef.current) {
        setPrayerLoading(true);
      }

      // Prefer cached location (no prompts, instant).
      const cached = await getBestLocation({ allowPrompt: false });
      if (cached) {
        const data = await fetchPrayerTimes(cached.latitude, cached.longitude);
        const next = getNextPrayer(data.timings);
        setNextPrayer(next);
        setPrayerTimesData(data);
      }

      // If we still have no location and user hasn't been prompted yet, prompt once.
      if (!cached && !hasRequestedLocationRef.current) {
        hasRequestedLocationRef.current = true;
        const prompted = await getBestLocation({ allowPrompt: true });
        if (prompted) {
          const data = await fetchPrayerTimes(prompted.latitude, prompted.longitude);
          const next = getNextPrayer(data.timings);
          setNextPrayer(next);
          setPrayerTimesData(data);
        }
      }
    } catch (error) {
      console.error('Error loading prayer times:', error);
    } finally {
      setPrayerLoading(false);
    }
  }, []);
  
  // BATTERY OPTIMIZATION: Single initial load effect with stable deps.
  useEffect(() => {
    // Initial load (best effort). Subsequent focus refresh is throttled below.
    loadDailyGuidance();
    loadMomentAlignment();
    loadPrayerTimes();
    
    // Calculate tomorrow's blessing (sync, no state dependency)
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setTomorrowBlessing(getTodayBlessing(tomorrow, language));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update tomorrow's blessing when language changes
  useEffect(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setTomorrowBlessing(getTodayBlessing(tomorrow, language));
  }, [language]);

  // Re-trigger moment alignment once profile DOB becomes available.
  // The initial load may run before the profile is loaded from storage,
  // causing getMomentAlignment to return null (no DOB). This effect
  // re-triggers once the async profile load completes.
  useEffect(() => {
    if (hasProfileDOB && !momentAlignment) {
      loadMomentAlignment();
    }
  }, [hasProfileDOB, momentAlignment, loadMomentAlignment]);

  // Re-trigger moment alignment when the planetary hour rolls over so
  // hourRulerCondition doesn't lag behind the newly displayed hour's planet
  // (MomentAlignmentStrip guards against showing a mismatched badge, but we
  // still want the correct data to arrive promptly rather than waiting for
  // the next focus-throttled refresh).
  const prevHourPlanetRef = React.useRef<string | undefined>(undefined);
  useEffect(() => {
    const currentHourPlanet = planetaryData?.currentHour?.planet;
    if (!currentHourPlanet) return;
    if (prevHourPlanetRef.current && prevHourPlanetRef.current !== currentHourPlanet) {
      loadMomentAlignment();
    }
    prevHourPlanetRef.current = currentHourPlanet;
  }, [planetaryData?.currentHour?.planet, loadMomentAlignment]);

  // Update countdown every minute
  useEffect(() => {
    if (!nextPrayer?.time) return;

    const updateCountdown = () => {
      const { hours, minutes } = getTimeUntilPrayer(nextPrayer.time);
      if (hours > 0) {
        setPrayerCountdown(`${hours}h ${minutes}m`);
      } else {
        setPrayerCountdown(`${minutes}m`);
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 60000);
    return () => clearInterval(interval);
  }, [nextPrayer]);
  
  // Get translated day name
  const getDayName = useCallback(() => {
    const dayIndex = new Date().getDay(); // 0 = Sunday, 1 = Monday, etc.
    const dayKeys = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    return t(`days.${dayKeys[dayIndex]}`);
  }, [t]);

  // BATTERY OPTIMIZATION: Increased throttle to 60s and removed duplicate timing effect.
  useFocusEffect(
    useCallback(() => {
      const nowMs = Date.now();
      // Avoid hammering services during fast tab switching (60s throttle).
      if (nowMs - lastRefreshAtRef.current < 60_000) {
        return;
      }
      lastRefreshAtRef.current = nowMs;

      // Stagger the calls to avoid concurrent async pressure
      loadDailyGuidance();
      // Delay alignment by 500ms to reduce concurrent load
      setTimeout(() => {
        loadMomentAlignment();
      }, 500);
      loadPrayerTimes();
    }, [loadDailyGuidance, loadMomentAlignment, loadPrayerTimes])
  );

  // Badge is now computed synchronously via SimpleAlignmentBadge (no async timing call needed).

  /**
   * Handle module card press - navigate to appropriate screen
   */
  const handleModulePress = useCallback((moduleId: string) => {
    switch (moduleId) {
      case 'calculator':
        router.push('/calculator');
        break;
      case 'whoAmI':
        router.push('/(tabs)/who-am-i');
        break;
      case 'guidedIstikhara':
        if (__DEV__) {
          router.push('/istikhara-sessions');
        }
        break;
      case 'bestDates':
        router.push('/best-dates-check');
        break;
      case 'compatibility':
        router.push('/(tabs)/compatibility');
        break;
      case 'nameDestiny':
        router.push('/(tabs)/name-destiny');
        break;
      case 'divineTiming':
        router.push('/divine-timing');
        break;
      case 'prayerTimes':
        router.push('/prayer-times');
        break;
      case 'quran':
        router.push('/quran');
        break;
      case 'qibla':
        router.push('/(tabs)/qibla');
        break;
      case 'dhikrCounter':
        router.push('/dhikr-counter');
        break;
      case 'zikr':
        router.push('/zikr');
        break;
      default:
        console.log(`${moduleId} - Coming Soon`);
    }
  }, [router]);

  /**
   * Render individual module card
   * Memoized to prevent unnecessary re-renders
   */
  const renderModuleCard = useCallback(({ item }: { item: typeof MODULES[0] }) => (
    <ModuleCard
      {...item}
      cardWidth={responsive.numColumns === 2 ? responsive.cardWidth : undefined}
      onPress={() => handleModulePress(item.id)}
    />
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [handleModulePress, responsive.numColumns, responsive.cardWidth]);

  /**
   * List header with welcome message and widget bar
   */
  const ListHeaderComponent = useMemo(() => (
    <View style={styles.header}>
      {/* Profile Completion Banner */}
      {!completionStatus.hasDOB && (
        <TouchableOpacity 
          style={styles.profileBanner}
          onPress={() => router.push('/profile')}
          activeOpacity={0.8}
        >
          <LinearGradient
            colors={['rgba(139, 115, 85, 0.2)', 'rgba(139, 115, 85, 0.1)']}
            style={styles.profileBannerGradient}
          >
            <Ionicons name="calendar" size={20} color={ElementAccents.earth.primary} />
            <View style={styles.profileBannerText}>
              <Text style={styles.profileBannerTitle}>{tSafe('home.profileBanner.title', 'Complete Your Profile')}</Text>
              <Text style={styles.profileBannerSubtitle}>
                {tSafe('home.profileBanner.subtitle', 'Add your DOB to unlock personalized features')}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={DarkTheme.textSecondary} />
          </LinearGradient>
        </TouchableOpacity>
      )}

      {/* Daily Overview Section - Moved Up */}
      <View style={styles.dailyOverview}>
        {/* Hero Row: Daily Energy (60%) + Moment Alignment (40%) */}
        <View style={styles.heroRow}>
          {/* Daily Energy - Left Side (Slightly Tightened) */}
          <View style={styles.dailyGuidanceColumn}>
            <RotatingCardContent
              slides={[
                <RealTimeDailyGuidance
                  key="dailyGuidance"
                  guidance={dailyGuidance}
                  loading={!dailyGuidance}
                  compact
                  showDayLabel
                  dayLabel={getDayName()}
                  showDetailsHint
                />,
                // Manazil widget hidden temporarily for V1 launch
                // <ManazilWidget
                //   key="manazil"
                //   compact
                //   showDayLabel
                //   dayLabel={getDayName()}
                // />,
              ]}
              intervalMs={9000}
              showDots={false}
            />
          </View>
          
          {/* Right Stack: Next Prayer + Planet Transit */}
          <View style={styles.momentAlignmentColumn}>
            <RightStackWidgets
              nextPrayer={nextPrayer}
              prayerLoading={prayerLoading}
              prayerCountdown={prayerCountdown}
              nextDayBlessing={tomorrowBlessing}
              planetaryData={planetaryData}
              t={t}
              language={language}
            />
          </View>
        </View>
        
        {/* Full-width Moment Alignment Strip with Element Pills */}
        <MomentAlignmentStrip
          zahirElement={momentAlignmentUserElement}
          timeElement={momentAlignment?.timeElement}
          loading={!momentAlignment && hasProfileDOB}
          hasProfileDOB={hasProfileDOB}
          t={t}
          planetaryData={planetaryData}
          userBurjIndex={profile?.derived?.burjIndex ?? (profile?.dobISO ? deriveBurjFromDOB(profile.dobISO)?.burjIndex : undefined)}
          hourRulerCondition={momentAlignment?.hourRulerCondition}
          dignityScore={hourPlanetDignityScore}
        />
        
        {/* Action Pills hidden temporarily for V1 launch */}
        {/* <View style={styles.actionPills}>
          <TouchableOpacity 
            style={styles.pillButton}
            onPress={() => router.push('/daily-checkin')}
            activeOpacity={0.7}
          >
            <Ionicons name="checkmark-circle-outline" size={16} color="#10b981" />
            <Text style={styles.pillText}>{t('home.actions.checkInNow')}</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.pillButton}
            onPress={() => router.push('/divine-timing-insights')}
            activeOpacity={0.7}
          >
            <Ionicons name="trending-up-outline" size={16} color="#6366f1" />
            <Text style={styles.pillText}>{t('home.actions.viewInsights')}</Text>
          </TouchableOpacity>
        </View> */}
      </View>

      {/* Spiritual Modules: Unified Grid */}
      <View style={styles.modulesSection}>
        <TouchableOpacity 
          style={styles.modulesSectionHeader}
          onPress={() => setModulesExpanded(!modulesExpanded)}
          activeOpacity={0.7}
        >
          <Text style={styles.sectionTitle}>{t('home.sections.spiritualModules')}</Text>
          <Ionicons 
            name={modulesExpanded ? 'chevron-up' : 'chevron-down'} 
            size={20} 
            color={DarkTheme.textSecondary} 
          />
        </TouchableOpacity>
        
        {/* Compact Preview: Show first N modules when collapsed (extra on tablet) */}
        {!modulesExpanded && (
          <View style={styles.modulesCompactPreview}>
            {MODULES.slice(0, responsive.compactIconCount - 1).map((module) => (
              <TouchableOpacity
                key={module.id}
                style={styles.moduleCompactItem}
                onPress={() => handleModulePress(module.id)}
                activeOpacity={0.7}
              >
                <View style={[
                  styles.moduleCompactIcon,
                  { borderColor: getModuleAccentColor(module.element) }
                ]}>
                  <Ionicons
                    name={module.iconName ?? 'apps-outline'}
                    size={24}
                    color={getModuleAccentColor(module.element)}
                  />
                </View>
                <Text style={styles.moduleCompactLabel} numberOfLines={1}>
                  {module.title}
                </Text>
              </TouchableOpacity>
            ))}
            {/* "Show All" indicator */}
            <TouchableOpacity
              style={styles.moduleCompactItem}
              onPress={() => setModulesExpanded(true)}
              activeOpacity={0.7}
            >
              <View style={styles.moduleCompactIconShowMore}>
                <Ionicons name="apps" size={24} color={DarkTheme.textSecondary} />
              </View>
              <Text style={styles.moduleCompactLabel} numberOfLines={1}>
                {tSafe('home.showAll', 'Show All')}
              </Text>
            </TouchableOpacity>
          </View>
        )}
        
        {/* Full Grid: Show all modules when expanded */}
        {modulesExpanded && (
          <View style={styles.modulesGrid}>
            {MODULES.map((module) => (
              <TouchableOpacity
                key={module.id}
                style={styles.moduleGridItem}
                onPress={() => handleModulePress(module.id)}
                activeOpacity={0.7}
              >
                <View style={[
                  styles.moduleIcon,
                  { borderColor: getModuleAccentColor(module.element) }
                ]}>
                  <Ionicons
                    name={module.iconName ?? 'apps-outline'}
                    size={28}
                    color={getModuleAccentColor(module.element)}
                  />
                </View>
                <Text style={styles.moduleIconLabel} numberOfLines={1}>
                  {module.title}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    </View>
  ), [
    router,
    profile,
    completionStatus.hasDOB,
    dailyGuidance,
    nextPrayer,
    prayerLoading,
    prayerCountdown,
    modulesExpanded,
    handleModulePress,
    t,
    getDayName,
    momentAlignment,
    planetaryData,
    hasProfileDOB,
  ]);

  /**
   * Conditionally render modules based on expansion state
   */
  const data = modulesExpanded ? MODULES : [];

  /**
   * List footer with spacing for safe area
   */
  const ListFooterComponent = useMemo(() => (
    <View style={{ paddingBottom: Spacing.xxxl + insets.bottom }}>
      <AdBanner />
    </View>
  ), [insets.bottom]);

  /**
   * Key extractor for FlatList optimization
   */
  const keyExtractor = useCallback((item: typeof MODULES[0]) => item.title, []);

  return (
    <LinearGradient
      colors={[
        '#0f172a', // Deep navy blue
        '#1e1b4b', // Deep purple
        '#1A1625', // Theme background color
      ]}
      style={styles.container}
    >
      <FlatList
        data={data}
        renderItem={renderModuleCard}
        keyExtractor={keyExtractor}
        key={String(responsive.numColumns)}
        numColumns={responsive.numColumns}
        ListHeaderComponent={ListHeaderComponent}
        ListFooterComponent={ListFooterComponent}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        // Performance optimizations
        removeClippedSubviews={Platform.OS === 'android'}
        maxToRenderPerBatch={3}
        updateCellsBatchingPeriod={50}
        windowSize={5}
      />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  header: {
    paddingTop: 0, // No padding - content starts immediately
  },
  
  // Profile Banner
  profileBanner: {
    marginHorizontal: Spacing.screenPadding,
    marginBottom: Spacing.sm,
    borderRadius: 12,
    overflow: 'hidden',
  },
  profileBannerGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 12,
  },
  profileBannerText: {
    flex: 1,
  },
  profileBannerTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: DarkTheme.textPrimary,
    marginBottom: 2,
  },
  profileBannerSubtitle: {
    fontSize: 12,
    color: DarkTheme.textSecondary,
  },
  
  // Daily Overview Section - Moved Up
  dailyOverview: {
    paddingHorizontal: Spacing.screenPadding,
    paddingTop: Spacing.xs, // Minimal top padding
    gap: Spacing.sm,
  },
  
  // Hero Row: Daily Energy + Moment Alignment
  heroRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  dailyGuidanceColumn: {
    flex: 6, // 60% width
  },
  momentAlignmentColumn: {
    flex: 4, // 40% width
  },
  
  // Action Pills
  actionPills: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  pillButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  pillText: {
    fontSize: 13,
    fontWeight: '600',
    color: DarkTheme.textPrimary,
  },
  
  // Two Column Row (Prayer + Blessing)
  twoColumnRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  compactCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    overflow: 'hidden',
  },
  cardGradient: {
    padding: 12, // Reduced internal padding
    alignItems: 'center',
    minHeight: 120, // Equal height for both cards
    justifyContent: 'center',
  },
  compactLabel: {
    fontSize: 11,
    fontWeight: Typography.weightMedium,
    color: DarkTheme.textTertiary,
    marginBottom: 6,
  },
  compactPrimary: {
    fontSize: 16,
    fontWeight: Typography.weightBold,
    color: DarkTheme.textPrimary,
    marginBottom: 4,
  },
  compactSecondary: {
    fontSize: 14,
    fontWeight: Typography.weightSemibold,
    marginBottom: 4,
  },
  compactTertiary: {
    fontSize: 11,
    color: DarkTheme.textTertiary,
  },
  miniElementBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 4,
  },
  miniElementText: {
    fontSize: 9,
    fontWeight: Typography.weightBold,
    letterSpacing: 0.5,
  },
  
  // Modules Section
  modulesSection: {
    marginTop: Spacing.md,
  },
  modulesSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.screenPadding,
    paddingVertical: Spacing.xs,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: Typography.weightSemibold,
    color: DarkTheme.textPrimary,
  },
  
  // Compact Preview (Collapsed State)
  modulesCompactPreview: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.screenPadding,
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
    justifyContent: 'space-between',
  },
  moduleCompactItem: {
    alignItems: 'center',
    flex: 1,
    maxWidth: 70,
  },
  moduleCompactIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  moduleCompactIconShowMore: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  moduleCompactLabel: {
    fontSize: 9,
    fontWeight: Typography.weightMedium,
    color: DarkTheme.textSecondary,
    textAlign: 'center',
  },
  
  // Full Grid (Expanded State)
  modulesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: Spacing.screenPadding,
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
    justifyContent: 'flex-start',
  },
  moduleGridItem: {
    alignItems: 'center',
    width: '31%', // 3-column grid with gap
    minWidth: 90,
  },
  moduleIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  moduleIconLabel: {
    fontSize: 10,
    fontWeight: Typography.weightMedium,
    color: DarkTheme.textSecondary,
    textAlign: 'center',
  },
});
