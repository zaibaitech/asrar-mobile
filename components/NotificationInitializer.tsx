/**
 * Notification Initialization Component
 * Re-schedules notifications on app startup for users who ALREADY granted
 * permission. It never shows the permission prompt itself.
 * 
 * Triggered when:
 * - App starts
 * - User completes profile setup
 * - User changes notification settings
 */

import { registerAdhanBackgroundTask } from '@/services/AdhanBackgroundTask';
import {
    cancelAllPrayerNotifications,
    getAdhanSettings,
    schedulePrayerNotifications
} from '@/services/AdhanNotificationService';
import { fetchPrayerTimes } from '@/services/api/prayerTimes';
import { scheduleDivineTimingNotifications } from '@/services/DivineTimingNotificationService';
import { scheduleHarmonyNotifications } from '@/services/HarmonyHourNotificationService';
import { getBestLocation } from '@/services/LocationCacheService';
import NotificationService from '@/services/NotificationService';
import { loadProfile } from '@/services/UserProfileStorage';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';

export function NotificationInitializer() {
  const isInitialized = useRef(false);

  useEffect(() => {
    // Only initialize once
    if (isInitialized.current) return;
    
    initializeNotifications();
    isInitialized.current = true;
  }, []);

  const initializeNotifications = async () => {
    try {
      // Do NOT prompt for notification permission at launch. The system prompt is
      // shown only when the user turns on prayer reminders / notifications in
      // settings (adhan-settings, notification-settings) or another feature that
      // needs it. Here we only read the current status, so users who already
      // granted permission keep their schedules refreshed.
      const { status: existingStatus } = await Notifications.getPermissionsAsync();

      if (existingStatus !== 'granted') {
        console.log('Notification permission not granted yet; skipping scheduling at launch');
        return;
      }

      console.log('✅ Notification permissions granted');

      // Set the global notification handler ONCE here.
      // This is the single source of truth — neither NotificationService nor
      // AdhanNotificationService should set it again to avoid conflicts.
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: true,
          shouldShowBanner: true,
          shouldShowList: true,
        }),
      });

      // Do not clear all notifications globally at startup.
      // Each service (e.g., Adhan) manages its own schedules to avoid
      // accidental removal and timing races with other notification domains.

      // Load user profile
      const profile = await loadProfile();
      
      // Get notification preferences
      const prefs = await NotificationService.getNotificationPreferences();

      // Initialize Adhan notifications (prayer times)
      await initializeAdhanNotifications();

      // Register background task to auto-reschedule notifications daily
      // This ensures notifications work even if user doesn't open app
      try {
        await registerAdhanBackgroundTask();
        console.log('✅ Adhan background task registered');
      } catch (e) {
        console.warn('Failed to register background task:', e);
      }

      // Initialize Harmony Hour notifications if enabled
      if (prefs.harmony.enabled) {
        console.log('Scheduling harmony hour notifications...');
        await scheduleHarmonyNotifications(profile || undefined);
      }

      // Initialize Divine Timing notifications if enabled
      if (prefs.timing.enabled && (prefs.timing.morningBriefing || prefs.timing.elementalAlignment)) {
        console.log('Scheduling divine timing notifications...');
        await scheduleDivineTimingNotifications(profile || undefined);
      }

      console.log('✅ All notification services initialized');
    } catch (error) {
      console.error('Failed to initialize notifications:', error);
    }
  };

  const initializeAdhanNotifications = async () => {
    try {
      // Check if adhan notifications are enabled
      const adhanSettings = await getAdhanSettings();
      if (!adhanSettings.enabled) {
        console.log('Adhan notifications disabled, skipping...');
        return;
      }

      console.log('Scheduling adhan notifications...');

      // Cancel any old notifications (may include stale Expo Go ones)
      await cancelAllPrayerNotifications();

      // Get location for prayer times
      const best = await getBestLocation();
      if (!best) {
        // Try to get fresh location
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          console.log('Location permission not granted for adhan');
          return;
        }
        
        const location = await Location.getCurrentPositionAsync({});
        const { latitude, longitude } = location.coords;
        
        const prayerData = await fetchPrayerTimes(latitude, longitude);
        await schedulePrayerNotifications(prayerData.timings);
      } else {
        const { latitude, longitude } = best;
        const prayerData = await fetchPrayerTimes(latitude, longitude);
        await schedulePrayerNotifications(prayerData.timings);
      }

      console.log('✅ Adhan notifications scheduled');
    } catch (error) {
      console.error('Failed to schedule adhan notifications:', error);
    }
  };

  // This component doesn't render anything
  return null;
}
