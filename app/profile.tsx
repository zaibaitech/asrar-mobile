/**
 * User Profile Screen
 * ===================
 * Allows users to enter personal data for personalization
 * 
 * Features:
 * - Date of Birth picker (required for Divine Timing)
 * - Arabic name input (required for Name Destiny)
 * - Mother's name input (optional)
 * - Location picker (optional, for prayer times)
 * - Birth location (optional, for Ascendant)
 * - Live preview of derived data (Burj, Element)
 * - Profile completion percentage
 * 
 * Privacy:
 * - All data stored locally
 * - No external transmission (guest mode)
 * - User can clear data anytime
 */

import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { documentDirectory, writeAsStringAsync } from 'expo-file-system/legacy';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { Keyboard as KeyboardIcon } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Linking,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import ArabicKeyboard from '@/components/istikhara/ArabicKeyboard';
import LocationAutocomplete from '@/components/LocationAutocomplete';
import NameAutocomplete from '@/components/NameAutocomplete';
import { ProfileActionRow } from '@/components/profile/ProfileActionRow';
import { ProfileCompletionCard } from '@/components/profile/ProfileCompletionCard';
import { ProfileDerivedCard } from '@/components/profile/ProfileDerivedCard';
import { ProfileSectionCard } from '@/components/profile/ProfileSectionCard';
import { BrandColors, DarkTheme } from '@/constants/DarkTheme';
import { useLanguage } from '@/contexts/LanguageContext';
import { useProfile } from '@/contexts/ProfileContext';
import { clearAllUserData, deleteAccount, signOut } from '@/services/AuthService';
import {
    getCurrentLocation,
    requestLocationPermission,
} from '@/services/LocationService';
import { calculateAscendantSync } from '@/services/NatalChartService';
import {
    deriveBurjFromDOB,
    deriveElementFromBurj,
    getElementNameAr,
    getPlanetaryAttributes,
} from '@/services/ProfileDerivationService';
import { exportProfile } from '@/services/UserProfileStorage';

export default function ProfileScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ postSave?: string }>();
  const postSave = Array.isArray(params.postSave) ? params.postSave[0] : params.postSave;
  const { t, tSafe, language } = useLanguage();
  const {
    profile,
    setProfile,
    completionStatus,
    personalizationLevel,
    resetProfile,
    reloadProfile,
  } = useProfile();
  
  // Local form state
  const [nameAr, setNameAr] = useState(profile.nameAr || '');
  const [nameLatin, setNameLatin] = useState(profile.nameLatin || '');
  const [motherName, setMotherName] = useState(profile.motherName || '');
  const [motherNameLatin, setMotherNameLatin] = useState('');
  const [dobISO, setDobISO] = useState(profile.dobISO || '');
  const [birthTime, setBirthTime] = useState(profile.birthTime || '');
  
  // Date picker state
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [selectedDate, setSelectedDate] = useState(
    profile.dobISO ? new Date(profile.dobISO) : new Date()
  );

  // Time picker state
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [selectedTime, setSelectedTime] = useState(() => {
    const base = new Date();
    if (profile.birthTime) {
      const [hhRaw, mmRaw] = profile.birthTime.split(':');
      const hh = Number(hhRaw);
      const mm = Number(mmRaw);
      if (Number.isFinite(hh) && Number.isFinite(mm)) {
        base.setHours(hh, mm, 0, 0);
      }
    }
    return base;
  });
  
  // Location state (current)
  const [locationLabel, setLocationLabel] = useState(profile.location?.label || '');
  const [loadingLocation, setLoadingLocation] = useState(false);

  // Birth location state (manual)
  const [birthLocationLabel, setBirthLocationLabel] = useState(profile.birthLocation?.label || '');
  const [birthLatitude, setBirthLatitude] = useState(
    profile.birthLocation ? String(profile.birthLocation.latitude) : ''
  );
  const [birthLongitude, setBirthLongitude] = useState(
    profile.birthLocation ? String(profile.birthLocation.longitude) : ''
  );
  const [loadingBirthLocation, setLoadingBirthLocation] = useState(false);
  const [showBirthCoordinates, setShowBirthCoordinates] = useState(false);

  // Arabic keyboard state
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [activeField, setActiveField] = useState<'name' | 'mother' | null>(null);
  const [cursorPosition, setCursorPosition] = useState(0);
  const nameArInputRef = useRef<TextInput>(null);
  const motherNameInputRef = useRef<TextInput>(null);

  // Account deletion UI state
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  
  // Derived data preview
  const [burjPreview, setBurjPreview] = useState<string | null>(null);
  const [elementPreview, setElementPreview] = useState<string | null>(null);
  const [planetPreview, setPlanetPreview] = useState<string | null>(null);
  const [ascendantPreview, setAscendantPreview] = useState<string | null>(null);
  
  // ============================================================================
  // EFFECTS
  // ============================================================================
  
  /**
   * Update derived data preview when DOB changes
   */
  useEffect(() => {
    if (dobISO) {
      const burjData = deriveBurjFromDOB(dobISO);
      
      if (burjData) {
        setBurjPreview(burjData.burjAr);
        
        const element = deriveElementFromBurj(burjData.burjIndex);
        setElementPreview(getElementNameAr(element));
        
        const planetData = getPlanetaryAttributes(
          profile.derived?.planetaryRuler || 'Sun'
        );
        setPlanetPreview(planetData.arabicName);
      } else {
        setBurjPreview(null);
        setElementPreview(null);
        setPlanetPreview(null);
      }
    } else {
      setBurjPreview(null);
      setElementPreview(null);
      setPlanetPreview(null);
    }

    // Ascendant preview (requires DOB + birthTime + location)
    const lat = Number(birthLatitude);
    const lon = Number(birthLongitude);
    const previewBirthLocation =
      Number.isFinite(lat) && Number.isFinite(lon)
        ? {
            latitude: lat,
            longitude: lon,
            label: birthLocationLabel || undefined,
          }
        : null;

    const ascendantLocation = previewBirthLocation ?? profile.birthLocation ?? profile.location ?? null;
    if (dobISO && birthTime && ascendantLocation) {
      const asc = calculateAscendantSync(dobISO, birthTime, profile.timezone, ascendantLocation);
      setAscendantPreview(asc?.burjAr || null);
    } else {
      setAscendantPreview(null);
    }
  }, [birthLatitude, birthLocationLabel, birthLongitude, birthTime, dobISO, profile.birthLocation, profile.location, profile.timezone, profile.derived]);
  
  // ============================================================================
  // HANDLERS
  // ============================================================================
  
  const handleDateChange = (event: any, date?: Date) => {
    if (Platform.OS === 'android') {
      setShowDatePicker(false);
    }
    
    if (date) {
      setSelectedDate(date);
      const isoString = date.toISOString().split('T')[0];
      setDobISO(isoString);
    }
  };

  const handleTimeChange = (event: any, date?: Date) => {
    if (Platform.OS === 'android') {
      setShowTimePicker(false);
    }

    if (date) {
      setSelectedTime(date);
      const hh = String(date.getHours()).padStart(2, '0');
      const mm = String(date.getMinutes()).padStart(2, '0');
      setBirthTime(`${hh}:${mm}`);
    }
  };
  
  const handleGetLocation = async () => {
    try {
      setLoadingLocation(true);
      
      // Request permission
      const permission = await requestLocationPermission();
      
      if (!permission.granted) {
        Alert.alert(
          tSafe('profileScreen.location.permissionTitle', 'Location Permission'),
          tSafe('profileScreen.location.permissionMessage', 'Location permission is required to auto-detect your location.'),
          [{ text: tSafe('common.buttons.ok', 'OK') }]
        );
        return;
      }
      
      // Get location
      const { location, error } = await getCurrentLocation();
      
      if (error || !location) {
        Alert.alert(
          tSafe('profileScreen.location.errorTitle', 'Location Error'),
          error || tSafe('profileScreen.location.errorMessage', 'Failed to get location'),
          [{ text: tSafe('common.buttons.ok', 'OK') }]
        );
        return;
      }
      
      // Update profile with location
      await setProfile({ location });
      setLocationLabel(location.label || `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}`);
      
      Alert.alert(
        tSafe('profileScreen.location.updatedTitle', 'Location Updated'),
        tSafe('profileScreen.location.updatedMessage', 'Set to: {location}').replace('{location}', location.label || ''),
        [{ text: tSafe('common.buttons.ok', 'OK') }]
      );
      
    } catch (error) {
      Alert.alert(
        tSafe('common.error', 'Error'),
        tSafe('profileScreen.location.errorMessage', 'Failed to get location'),
        [{ text: tSafe('common.buttons.ok', 'OK') }]
      );
    } finally {
      setLoadingLocation(false);
    }
  };

  const handleGetBirthLocation = async () => {
    try {
      setLoadingBirthLocation(true);

      const permission = await requestLocationPermission();
      if (!permission.granted) {
        Alert.alert(
          tSafe('profileScreen.birthLocation.permissionTitle', 'Location Permission'),
          tSafe('profileScreen.birthLocation.permissionMessage', 'Location permission is required to auto-detect your birth location coordinates.'),
          [{ text: tSafe('common.buttons.ok', 'OK') }]
        );
        return;
      }

      const { location, error } = await getCurrentLocation();
      if (error || !location) {
        Alert.alert(
          tSafe('profileScreen.birthLocation.errorTitle', 'Location Error'),
          error || tSafe('profileScreen.birthLocation.errorMessage', 'Failed to get location'),
          [{ text: tSafe('common.buttons.ok', 'OK') }]
        );
        return;
      }

      setBirthLatitude(String(location.latitude));
      setBirthLongitude(String(location.longitude));
      setBirthLocationLabel(location.label || '');

      Alert.alert(
        tSafe('profileScreen.birthLocation.updatedTitle', 'Birth Location Updated'),
        tSafe('profileScreen.birthLocation.updatedMessage', 'Set to: {location}').replace('{location}', location.label || ''),
        [{ text: tSafe('common.buttons.ok', 'OK') }]
      );
    } catch (error) {
      Alert.alert(
        tSafe('common.error', 'Error'),
        tSafe('profileScreen.birthLocation.errorMessage', 'Failed to get birth location'),
        [{ text: tSafe('common.buttons.ok', 'OK') }]
      );
    } finally {
      setLoadingBirthLocation(false);
    }
  };
  
  const handleSave = async () => {
    try {
      const birthLabel = birthLocationLabel.trim();
      const hasAnyBirthLocationInput =
        birthLabel.length > 0 || birthLatitude.trim().length > 0 || birthLongitude.trim().length > 0;

      let birthLocationUpdate:
        | {
            latitude: number;
            longitude: number;
            label?: string;
          }
        | undefined;

      if (hasAnyBirthLocationInput) {
        const lat = Number(birthLatitude);
        const lon = Number(birthLongitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
          Alert.alert(
            tSafe('profileScreen.birthLocation.invalidTitle', 'Birth Location'),
            tSafe('profileScreen.birthLocation.invalidMessage', 'Please enter valid numeric latitude and longitude.')
          );
          return;
        }

        birthLocationUpdate = {
          latitude: lat,
          longitude: lon,
          label: birthLabel || undefined,
        };
      }

      await setProfile({
        nameAr: nameAr || undefined,
        nameLatin: nameLatin || undefined,
        motherName: motherName || undefined,
        dobISO: dobISO || undefined,
        birthTime: birthTime || undefined,
        birthLocation: birthLocationUpdate,
      });

      // If this screen was opened for initial profile completion,
      // redirect after saving instead of keeping the user here.
      if (postSave === 'home') {
        router.replace('/(tabs)');
        return;
      }

      if (postSave === 'auth') {
        router.replace('/auth');
        return;
      }

      if (postSave === 'choose') {
        Alert.alert(
          tSafe('profileScreen.save.chooseNextTitle', 'Profile Saved'),
          tSafe('profileScreen.save.chooseNextMessage', 'Would you like to sign in/create an account, or continue to the app?'),
          [
            { text: tSafe('auth.signIn', 'Sign In'), onPress: () => router.replace('/auth') },
            { text: tSafe('profileScreen.actions.goHome', 'Go Home'), onPress: () => router.replace('/(tabs)') },
          ]
        );
        return;
      }
      
      Alert.alert(
        tSafe('profileScreen.save.successTitle', 'Profile Saved'),
        tSafe('profileScreen.save.successMessage', 'Your personalization data has been updated.'),
        [{ text: tSafe('common.buttons.ok', 'OK') }]
      );
      
    } catch (error) {
      Alert.alert(
        tSafe('common.error', 'Error'),
        tSafe('profileScreen.save.errorMessage', 'Failed to save profile. Please try again.'),
        [{ text: tSafe('common.buttons.ok', 'OK') }]
      );
    }
  };
  
  const handleClearProfile = () => {
    Alert.alert(
      t('profile.clearDataTitle'),
      t('profile.clearDataMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            await resetProfile();
            setNameAr('');
            setNameLatin('');
            setMotherName('');
            setDobISO('');
            setBirthTime('');
            setLocationLabel('');
            setBirthLocationLabel('');
            setBirthLatitude('');
            setBirthLongitude('');
            setBurjPreview(null);
            setElementPreview(null);
            setPlanetPreview(null);
            setAscendantPreview(null);
          },
        },
      ]
    );
  };
  
  const handleExportData = async () => {
    try {
      const jsonData = await exportProfile();
      
      if (!jsonData) {
        Alert.alert(t('common.error'), t('profile.exportError'));
        return;
      }
      
      // Create a filename with timestamp
      const timestamp = new Date().toISOString().split('T')[0];
      const filename = `asrar-profile-${timestamp}.json`;
      
      // For web/development - copy to clipboard
      if (Platform.OS === 'web') {
        // @ts-ignore - clipboard API exists in web
        navigator.clipboard.writeText(jsonData);
        Alert.alert(t('common.success'), t('profile.exportSuccess'));
        return;
      }
      
      // For mobile - share the JSON file
      const fileUri = `${documentDirectory}${filename}`;
      await writeAsStringAsync(fileUri, jsonData);
      
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          mimeType: 'application/json',
          dialogTitle: t('profile.exportMyData'),
        });
      } else {
        Alert.alert(t('common.success'), t('profile.exportSuccess'));
      }
      
    } catch (error) {
      console.error('Export error:', error);
      Alert.alert(t('common.error'), t('profile.exportError'));
    }
  };
  
  const handleSignOut = () => {
    Alert.alert(
      t('profile.signOutTitle'),
      t('profile.signOutMessage'),
      [
        {
          text: t('common.cancel'),
          style: 'cancel',
        },
        {
          text: t('profile.signOut'),
          style: 'destructive',
          onPress: async () => {
            try {
              // Sign out clears the session tokens
              await signOut();
              
              // IMPORTANT: Clear ALL user-specific data to prevent showing old user's data
              // This includes profile, check-ins, dhikr count, istikhara history, etc.
              await clearAllUserData();
              
              // Reset profile context to fresh guest state
              await resetProfile();
              
              Alert.alert(t('common.success'), t('profile.signOutMessage'));
              router.replace('/(tabs)');
            } catch (error) {
              console.error('Sign out error:', error);
              Alert.alert(t('common.error'), t('profile.deleteError'));
            }
          },
        },
      ]
    );
  };
  
  const handleDeleteAccount = () => {
    Alert.alert(
      t('profile.deleteAccountTitle'),
      t('profile.deleteAccountMessage'),
      [
        {
          text: t('common.cancel'),
          style: 'cancel',
        },
        {
          text: t('profile.deleteAccount'),
          style: 'destructive',
          onPress: () => {
            setDeletePassword('');
            setDeleteModalVisible(true);
          },
        },
      ]
    );
  };

  const confirmDeleteAccount = async () => {
    if (!deletePassword || deletePassword.trim() === '') {
      Alert.alert(t('common.error'), t('auth.passwordRequired'));
      return;
    }

    try {
      setDeletingAccount(true);

      const result = await deleteAccount(deletePassword);

      if (result.error) {
        Alert.alert(t('common.error'), result.error.message);
        return;
      }

      // Clear local profile and return user to guest mode
      await resetProfile();
      await reloadProfile();

      setDeleteModalVisible(false);
      setDeletePassword('');

      Alert.alert(
        t('profile.deleteSuccess'),
        tSafe('profileScreen.deleteAccount.deletedMessage', 'Your account has been deleted. You can continue using Asrariya as a guest.'),
        [{ text: t('common.close'), onPress: () => router.replace('/(tabs)') }]
      );
    } catch (error) {
      console.error('Delete account error:', error);
      Alert.alert(t('common.error'), t('profile.deleteError'));
    } finally {
      setDeletingAccount(false);
    }
  };

  // ============================================================================
  // ARABIC KEYBOARD HANDLERS
  // ============================================================================

  const openKeyboard = (field: 'name' | 'mother') => {
    setActiveField(field);
    setKeyboardVisible(true);
    const currentValue = field === 'name' ? nameAr : motherName;
    setCursorPosition(currentValue.length);
  };

  const handleKeyPress = (key: string) => {
    if (!activeField) return;

    const currentValue = activeField === 'name' ? nameAr : motherName;
    const newValue = 
      currentValue.slice(0, cursorPosition) + 
      key + 
      currentValue.slice(cursorPosition);
    
    if (activeField === 'name') {
      setNameAr(newValue);
    } else {
      setMotherName(newValue);
    }
    
    setCursorPosition(cursorPosition + 1);
  };

  const handleBackspace = () => {
    if (!activeField || cursorPosition === 0) return;

    const currentValue = activeField === 'name' ? nameAr : motherName;
    const newValue = 
      currentValue.slice(0, cursorPosition - 1) + 
      currentValue.slice(cursorPosition);
    
    if (activeField === 'name') {
      setNameAr(newValue);
    } else {
      setMotherName(newValue);
    }
    
    setCursorPosition(cursorPosition - 1);
  };

  const handleSpace = () => {
    handleKeyPress(' ');
  };
  
  // ============================================================================
  // RENDER
  // ============================================================================
  
  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen
        options={{
          headerShown: true,
          headerTitle: t('profile.title'),
          headerStyle: {
            backgroundColor: DarkTheme.screenBackground,
          },
          headerTintColor: DarkTheme.textPrimary,
          headerTitleStyle: {
            fontWeight: 'bold',
          },
        }}
      />
      
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Completion Banner */}
        <ProfileCompletionCard
          completionPercent={completionStatus.completionPercent}
          missingFields={completionStatus.missingFields}
          personalizationLevel={personalizationLevel}
        />

        {/* Date of Birth Section */}
        <ProfileSectionCard
          icon="calendar-outline"
          title={t('profile.dob.title')}
          description={t('profile.dob.subtitle')}
        >
          
          <TouchableOpacity
            style={styles.dateButton}
            onPress={() => setShowDatePicker(true)}
          >
            <Ionicons name="calendar" size={20} color={DarkTheme.textSecondary} />
            <Text style={styles.dateButtonText}>
              {dobISO || t('profile.dob.selectPlaceholder')}
            </Text>
          </TouchableOpacity>
          
          {showDatePicker && (
            <DateTimePicker
              value={selectedDate}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={handleDateChange}
              maximumDate={new Date()}
              minimumDate={new Date(1900, 0, 1)}
            />
          )}
          
          {Platform.OS === 'ios' && showDatePicker && (
            <TouchableOpacity
              style={styles.dateConfirmButton}
              onPress={() => setShowDatePicker(false)}
            >
              <Text style={styles.dateConfirmText}>{tSafe('common.done', 'Done')}</Text>
            </TouchableOpacity>
          )}
        </ProfileSectionCard>

        {/* Time of Birth Section (Optional) */}
        <ProfileSectionCard
          icon="time-outline"
          title={t('profile.birthTime.title')}
          description={t('profile.birthTime.subtitle')}
        >

          <TouchableOpacity
            style={styles.dateButton}
            onPress={() => setShowTimePicker(true)}
          >
            <Ionicons name="time-outline" size={20} color={DarkTheme.textSecondary} />
            <Text style={styles.dateButtonText}>
              {birthTime || t('profile.birthTime.selectPlaceholder')}
            </Text>
          </TouchableOpacity>

          {!!birthTime && (
            <TouchableOpacity
              style={styles.dateConfirmButton}
              onPress={() => {
                setBirthTime('');
                setAscendantPreview(null);
              }}
            >
              <Text style={styles.dateConfirmText}>{t('profile.birthTime.clear')}</Text>
            </TouchableOpacity>
          )}

          {showTimePicker && (
            <DateTimePicker
              value={selectedTime}
              mode="time"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={handleTimeChange}
              is24Hour
            />
          )}

          {Platform.OS === 'ios' && showTimePicker && (
            <TouchableOpacity
              style={styles.dateConfirmButton}
              onPress={() => setShowTimePicker(false)}
            >
              <Text style={styles.dateConfirmText}>{tSafe('common.done', 'Done')}</Text>
            </TouchableOpacity>
          )}
        </ProfileSectionCard>
        
        {/* Derived Data Preview */}
        {burjPreview && (
          <ProfileDerivedCard
            burj={burjPreview}
            element={elementPreview}
            ascendant={ascendantPreview}
          />
        )}

        {/* Name Section */}
        <ProfileSectionCard
          icon="person-outline"
          title={t('profile.name.title')}
          description={t('profile.name.subtitle')}
        >
          
          {/* Latin Name Autocomplete */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>{t('profile.name.latin')}</Text>
            <NameAutocomplete
              value={nameLatin}
              onChange={setNameLatin}
              onArabicSelect={(arabic, latin) => {
                setNameAr(arabic);
                setNameLatin(latin);
              }}
              placeholder={t('profile.name.latinPlaceholder')}
              showHelper={false}
              language={language}
            />
          </View>

          {/* Arabic Name Input with Keyboard Button */}
          <View style={styles.inputGroup}>
            <View style={styles.labelWithButton}>
              <Text style={styles.inputLabel}>{t('profile.name.arabic')}</Text>
              <TouchableOpacity
                style={styles.keyboardButton}
                onPress={() => openKeyboard('name')}
              >
                <KeyboardIcon size={14} color="#e0e7ff" strokeWidth={2} />
                <Text style={styles.keyboardButtonText}>{t('nameDestiny.form.keyboardButton')}</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              ref={nameArInputRef}
              style={styles.input}
              value={nameAr}
              onChangeText={(text) => {
                setNameAr(text);
                setCursorPosition(text.length);
              }}
              onSelectionChange={(e) => setCursorPosition(e.nativeEvent.selection.start)}
              placeholder={t('profile.name.arabicPlaceholder')}
              placeholderTextColor={DarkTheme.textSecondary}
            />
          </View>
        </ProfileSectionCard>
        
        {/* Mother's Name Section */}
        <ProfileSectionCard
          icon="people-outline"
          title={t('profile.mother.title')}
          description={t('profile.mother.subtitle')}
        >
          
          {/* Latin Mother Name Autocomplete */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>{t('profile.mother.latin')}</Text>
            <NameAutocomplete
              value={motherNameLatin}
              onChange={setMotherNameLatin}
              onArabicSelect={(arabic, latin) => {
                setMotherName(arabic);
                setMotherNameLatin(latin);
              }}
              placeholder={t('profile.mother.latinPlaceholder')}
              showHelper={false}
              language={language}
            />
          </View>
          
          {/* Arabic Mother Name Input with Keyboard Button */}
          <View style={styles.inputGroup}>
            <View style={styles.labelWithButton}>
              <Text style={styles.inputLabel}>{t('profile.mother.arabic')}</Text>
              <TouchableOpacity
                style={styles.keyboardButton}
                onPress={() => openKeyboard('mother')}
              >
                <KeyboardIcon size={14} color="#e0e7ff" strokeWidth={2} />
                <Text style={styles.keyboardButtonText}>{t('nameDestiny.form.keyboardButton')}</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              ref={motherNameInputRef}
              style={styles.input}
              value={motherName}
              onChangeText={(text) => {
                setMotherName(text);
                setCursorPosition(text.length);
              }}
              onSelectionChange={(e) => setCursorPosition(e.nativeEvent.selection.start)}
              placeholder={t('profile.mother.arabicPlaceholder')}
              placeholderTextColor={DarkTheme.textSecondary}
            />
          </View>
        </ProfileSectionCard>

        {/* Birth Location Section */}
        <ProfileSectionCard
          icon="earth-outline"
          title={t('profile.birthLocation.title')}
          description={t('profile.birthLocation.subtitle')}
        >

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>{t('profile.birthLocation.label')}</Text>
            <View style={styles.locationRow}>
              <View style={styles.locationInput}>
                <LocationAutocomplete
                  value={birthLocationLabel}
                  onChange={setBirthLocationLabel}
                  onSelect={(loc) => {
                    setBirthLocationLabel(loc.label);
                    setBirthLatitude(String(loc.latitude));
                    setBirthLongitude(String(loc.longitude));
                    setShowBirthCoordinates(false);
                  }}
                  placeholder={t('profile.birthLocation.placeholder')}
                />
              </View>
              <TouchableOpacity
                style={styles.locationButton}
                onPress={handleGetBirthLocation}
                disabled={loadingBirthLocation}
              >
                {loadingBirthLocation ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="locate" size={20} color="#fff" />
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.locationActionsRow}>
              <TouchableOpacity
                onPress={() => setShowBirthCoordinates((v) => !v)}
              >
                <Text style={styles.clearInlineText}>
                  {showBirthCoordinates
                    ? t('common.buttons.collapse')
                    : t('profile.birthLocation.editCoordinates')}
                </Text>
              </TouchableOpacity>
            </View>

            {showBirthCoordinates ? (
              <View style={styles.coordinateRow}>
                <TextInput
                  style={[styles.input, styles.coordinateInput]}
                  value={birthLatitude}
                  onChangeText={setBirthLatitude}
                  placeholder={t('profile.birthLocation.latitude')}
                  placeholderTextColor={DarkTheme.textSecondary}
                  keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'}
                />
                <TextInput
                  style={[styles.input, styles.coordinateInput]}
                  value={birthLongitude}
                  onChangeText={setBirthLongitude}
                  placeholder={t('profile.birthLocation.longitude')}
                  placeholderTextColor={DarkTheme.textSecondary}
                  keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'}
                />
              </View>
            ) : null}

            <View style={styles.locationActionsRow}>
              <TouchableOpacity
                onPress={() => {
                  setBirthLocationLabel('');
                  setBirthLatitude('');
                  setBirthLongitude('');
                  setShowBirthCoordinates(false);
                }}
              >
                <Text style={styles.clearInlineText}>{t('profile.birthLocation.clear')}</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.inputHint}>{t('profile.birthLocation.hint')}</Text>
          </View>
        </ProfileSectionCard>
        
        {/* Location Section */}
        <ProfileSectionCard
          icon="location-outline"
          title={t('profile.location.title')}
          description={t('profile.location.subtitle')}
        >
          
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>{t('profile.location.label')}</Text>
            <View style={styles.locationRow}>
              <View style={styles.locationInput}>
                <LocationAutocomplete
                  value={locationLabel}
                  onChange={setLocationLabel}
                  onSelect={async (loc) => {
                    setLocationLabel(loc.label);
                    await setProfile({
                      location: {
                        latitude: loc.latitude,
                        longitude: loc.longitude,
                        label: loc.label,
                      },
                    });
                  }}
                  placeholder={t('profile.location.placeholder')}
                />
              </View>
              <TouchableOpacity
                style={styles.locationButton}
                onPress={handleGetLocation}
                disabled={loadingLocation}
              >
                {loadingLocation ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="locate" size={20} color="#fff" />
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.locationActionsRow}>
              <TouchableOpacity
                onPress={async () => {
                  setLocationLabel('');
                  await setProfile({ location: undefined });
                }}
              >
                <Text style={styles.clearInlineText}>{t('profile.location.clear')}</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.inputHint}>{t('profile.location.autoDetect')}</Text>
          </View>
        </ProfileSectionCard>
        
        {/* Privacy Notice */}
        <View style={styles.privacyNotice}>
          <Ionicons name="lock-closed" size={16} color={DarkTheme.textSecondary} />
          <Text style={styles.privacyText}>
            {t('profile.localOnly')}
          </Text>
        </View>
        
        {/* Action Buttons */}
        <TouchableOpacity style={styles.saveButton} onPress={handleSave}>
          <LinearGradient
            colors={BrandColors.gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.saveGradient}
          >
            <Ionicons name="save" size={20} color="#fff" />
            <Text style={styles.saveButtonText}>{t('profile.save')}</Text>
          </LinearGradient>
        </TouchableOpacity>

        {/* AI Settings */}
        <ProfileActionRow
          icon="sparkles"
          label={t('profile.aiSettings')}
          tone="accent"
          onPress={() => router.push('/ai-settings')}
        />

        {/* Privacy & Data Section */}
        <ProfileSectionCard icon="shield-checkmark-outline" title={t('profile.privacyDataTitle')}>
          <ProfileActionRow
            icon="download-outline"
            label={t('profile.exportMyData')}
            tone="positive"
            onPress={handleExportData}
          />

          {/* Sign Out / Delete Account (only show if in account mode) */}
          {profile.mode === 'account' && (
            <>
              <ProfileActionRow
                icon="log-out-outline"
                label={t('profile.signOut')}
                tone="danger"
                onPress={handleSignOut}
              />
              <ProfileActionRow
                icon="trash-outline"
                label={t('profile.deleteAccount')}
                tone="critical"
                onPress={handleDeleteAccount}
              />
            </>
          )}

          {/* Sign In (only show if in guest mode) */}
          {profile.mode === 'guest' && (
            <ProfileActionRow
              icon="log-in-outline"
              label={t('profile.signIn')}
              tone="positive"
              onPress={() => router.push('/auth')}
            />
          )}

          {/* Privacy Notice */}
          <View style={styles.privacyNoticeCard}>
            <Ionicons name="shield-checkmark" size={16} color="#10b981" />
            <Text style={styles.privacyNoticeText}>
              {t('profile.privacyNotice')}
            </Text>
          </View>

          {/* Legal Links */}
          <View style={styles.legalLinks}>
            <ProfileActionRow
              compact
              icon="document-text-outline"
              label={t('profile.privacyPolicy')}
              trailingIcon="open-outline"
              onPress={() => Linking.openURL('https://zaibaitech.github.io/asrar-mobile/privacy.html')}
            />
            <ProfileActionRow
              compact
              icon="document-text-outline"
              label={t('profile.termsOfService')}
              trailingIcon="open-outline"
              onPress={() => Linking.openURL('https://zaibaitech.github.io/asrar-mobile/terms.html')}
            />
          </View>
        </ProfileSectionCard>

        <TouchableOpacity style={styles.clearButton} onPress={handleClearProfile}>
          <Text style={styles.clearButtonText}>{t('profile.deleteAllMyData')}</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal
        visible={deleteModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deletingAccount) setDeleteModalVisible(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('profile.deleteAccountTitle')}</Text>
            <Text style={styles.modalText}>{t('profile.enterPassword')}</Text>

            <TextInput
              style={styles.modalInput}
              value={deletePassword}
              onChangeText={setDeletePassword}
              placeholder="••••••••"
              placeholderTextColor={DarkTheme.textSecondary}
              secureTextEntry
              autoCapitalize="none"
              editable={!deletingAccount}
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalCancelButton]}
                onPress={() => setDeleteModalVisible(false)}
                disabled={deletingAccount}
              >
                <Text style={styles.modalCancelText}>{t('common.cancel')}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalButton, styles.modalDeleteButton]}
                onPress={confirmDeleteAccount}
                disabled={deletingAccount}
              >
                {deletingAccount ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.modalDeleteText}>{t('common.delete')}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Arabic Keyboard Modal */}
      <ArabicKeyboard
        visible={keyboardVisible}
        onClose={() => setKeyboardVisible(false)}
        onKeyPress={handleKeyPress}
        onBackspace={handleBackspace}
        onSpace={handleSpace}
      />
    </SafeAreaView>
  );
}

// ============================================================================
// STYLES
// ============================================================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: DarkTheme.screenBackground,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  
  // Completion Banner
  
  // Section
  
  // Derived Data
  
  // Input
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 14,
    color: DarkTheme.textSecondary,
    marginBottom: 8,
  },
  labelWithButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  keyboardButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.3)',
  },
  keyboardButtonText: {
    fontSize: 11,
    color: '#e0e7ff',
    marginLeft: 4,
    fontWeight: '500',
  },
  input: {
    backgroundColor: DarkTheme.cardBackground,
    borderRadius: 8,
    padding: 16,
    fontSize: 16,
    color: DarkTheme.textPrimary,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.3)',
  },
  inputHint: {
    fontSize: 12,
    color: DarkTheme.textSecondary,
    marginTop: 4,
    opacity: 0.7,
  },
  
  // Date Picker
  dateButton: {
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    padding: 14,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.3)',
  },
  dateButtonText: {
    fontSize: 15,
    color: DarkTheme.textPrimary,
  },
  dateConfirmButton: {
    backgroundColor: BrandColors.indigo,
    padding: 12,
    borderRadius: 8,
    marginTop: 12,
    alignItems: 'center',
  },
  dateConfirmText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
  },
  
  // Location
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  locationInput: {
    flex: 1,
  },
  coordinateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  coordinateInput: {
    flex: 1,
    paddingVertical: 14,
  },
  locationActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 10,
  },
  clearInlineText: {
    fontSize: 12,
    color: '#e0e7ff',
    opacity: 0.9,
  },
  locationButton: {
    backgroundColor: BrandColors.indigo,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    width: 48,
    height: 48,
  },
  
  // Privacy
  privacyNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    padding: 12,
    borderRadius: 8,
    marginBottom: 24,
  },
  privacyText: {
    fontSize: 12,
    color: DarkTheme.textSecondary,
    marginLeft: 8,
    flex: 1,
  },
  
  // Buttons
  saveButton: {
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 12,
  },
  saveGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
    marginLeft: 8,
  },
  
  // Privacy & Data Section
  privacyNoticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: 'rgba(16, 185, 129, 0.05)',
    padding: 12,
    borderRadius: 8,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.1)',
  },
  privacyNoticeText: {
    flex: 1,
    fontSize: 12,
    color: DarkTheme.textSecondary,
    lineHeight: 18,
  },
  
  // Legal Links
  legalLinks: {
    marginTop: 16,
    gap: 8,
  },
  
  clearButton: {
    padding: 16,
    alignItems: 'center',
  },
  clearButtonText: {
    fontSize: 14,
    color: '#ff4444',
    fontWeight: '500',
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: DarkTheme.cardBackground,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: DarkTheme.textPrimary,
    marginBottom: 8,
  },
  modalText: {
    fontSize: 14,
    color: DarkTheme.textSecondary,
    marginBottom: 12,
  },
  modalInput: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: DarkTheme.textPrimary,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    marginBottom: 14,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  modalButton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
  },
  modalDeleteButton: {
    backgroundColor: '#dc2626',
  },
  modalCancelText: {
    color: DarkTheme.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  modalDeleteText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },

});
