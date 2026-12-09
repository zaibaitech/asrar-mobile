/**
 * Authentication Screen
 * ====================
 * Sign Up / Sign In page for account creation
 * 
 * Features:
 * - One form card: tab switcher (Sign Up / Sign In) + Email/Password fields
 * - asrar.app brand gradient primary button, outlined "Continue as Guest" secondary
 * - RTL layout for Arabic (and Urdu once the app has it) via useRTL
 * - Profile migration (guest → account)
 * - Privacy-first messaging
 */

import { BrandColors, DarkTheme } from '@/constants/DarkTheme';
import { useLanguage } from '@/contexts/LanguageContext';
import { useProfile } from '@/contexts/ProfileContext';
import { useRTL } from '@/hooks/useRTL';
import { OAuthProvider, checkAuthBackendHealth, getAuthBackendPrereq, getConfiguredOAuthProviders, loadProfileFromCloud, requestPasswordReset, signIn, signInWithOAuth, signUp } from '@/services/AuthService';
import { clearGuestMode, enterGuestMode } from '@/services/SessionModeService';
import { evaluatePasswordStrength, getPasswordStrengthLabel } from '@/utils/passwordStrength';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type AuthMode = 'signin' | 'signup';

type BackendStatus = {
  configured: boolean;
  missing: string[];
  health: 'unknown' | 'ok' | 'failed';
  error: string | null;
  checking: boolean;
};

export default function AuthScreen() {
  const router = useRouter();
  const { t, tSafe } = useLanguage();
  const { profile, setProfile } = useProfile();
  const rtl = useRTL();
  
  const [mode, setMode] = useState<AuthMode>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<OAuthProvider | null>(null);
  // Set when sign-up/sign-in fails with a network, timeout or server error.
  // Shows the guest-fallback notice. Holds only a boolean, never user input.
  const [serverUnreachable, setServerUnreachable] = useState(false);

  const [backendStatus, setBackendStatus] = useState<BackendStatus>({
    configured: true,
    missing: [],
    health: 'unknown',
    error: null,
    checking: false,
  });
  
  // Get configured OAuth providers
  const configuredOAuthProviders = getConfiguredOAuthProviders();
  
  // Password strength indicator
  const passwordStrength = evaluatePasswordStrength(password);

  const runBackendCheck = useCallback(async () => {
    const prereq = getAuthBackendPrereq();

    setBackendStatus({
      configured: prereq.configured,
      missing: prereq.missing,
      health: prereq.configured ? 'unknown' : 'failed',
      error: prereq.configured ? null : `Missing: ${prereq.missing.join(', ')}`,
      checking: prereq.configured,
    });

    if (!prereq.configured) {
      if (__DEV__) {
        console.log('[AuthScreen] Backend prereq failed:', { missing: prereq.missing });
      }
      return;
    }

    const health = await checkAuthBackendHealth({ timeoutMs: 6000 });

    if (!health.ok) {
      if (__DEV__) {
        console.log('[AuthScreen] Backend health failed:', {
          code: health.error?.code,
          message: health.error?.message,
        });
      }
    }

    setBackendStatus({
      configured: prereq.configured,
      missing: prereq.missing,
      health: health.ok ? 'ok' : 'failed',
      error: health.error?.message ?? null,
      checking: false,
    });
  }, []);

  useEffect(() => {
    runBackendCheck();
  }, [runBackendCheck]);
  
  // Helper function for user-friendly error messages
  const getErrorMessage = (errorCode: string): string => {
    switch (errorCode) {
      case 'auth/email-already-in-use':
      case 'User already registered':
      case 'EMAIL_EXISTS':
      case 'email_exists':
        return tSafe('authScreen.errors.emailExists', 'This email is already registered. Try signing in instead.');
      
      case 'auth/invalid-email':
      case 'Invalid email':
        return tSafe('authScreen.errors.invalidEmail', 'Please enter a valid email address.');
      
      case 'auth/weak-password':
      case 'Password should be at least 6 characters':
        return tSafe('authScreen.errors.passwordMin', 'Password must be at least 6 characters.');
      
      case 'auth/network-request-failed':
      case 'Network request failed':
      case 'NETWORK_ERROR':
      case 'TIMEOUT':
      case 'SERVER_ERROR':
        return tSafe('authScreen.errors.serverUnreachable', "We couldn't reach the server. You can use Asrariya now as a guest and create an account later.");

      case 'invalid_credentials':
        return tSafe('authScreen.errors.invalidCredentials', 'Incorrect email or password.');

      case 'SIGNIN_FAILED':
        return tSafe('authScreen.errors.signInFailed', 'Failed to sign in');

      case 'over_request_rate_limit':
      case 'over_email_send_rate_limit':
        return tSafe('authScreen.errors.rateLimited', 'Too many attempts. Please wait a few minutes and try again.');

      case 'weak_password':
        return tSafe('authScreen.errors.passwordMin', 'Password must be at least 6 characters.');

      case 'email_address_invalid':
      case 'validation_failed':
        return tSafe('authScreen.errors.invalidEmail', 'Please enter a valid email address.');
      
      case 'NOT_CONFIGURED':
        return tSafe('authScreen.errors.notConfigured', 'Backend is not configured. Please check environment variables.');

      case 'HEALTH_CHECK_FAILED':
        return tSafe('authScreen.errors.healthFailed', 'Backend is unreachable. Please check your network and try again.');
      
      default:
        return tSafe('authScreen.errors.default', 'Something went wrong. Please try again.');
    }
  };
  
  // Network, timeout and server failures get the guest-fallback notice.
  const isUnreachableError = (code?: string): boolean =>
    code === 'NETWORK_ERROR' || code === 'TIMEOUT' || code === 'SERVER_ERROR';

  const handleSignUp = async () => {
    setServerUnreachable(false);
    if (!email || !password) {
      Alert.alert(
        tSafe('common.error', 'Error'),
        tSafe('authScreen.errors.fillFields', 'Please fill in all fields')
      );
      return;
    }
    
    if (password !== confirmPassword) {
      Alert.alert(
        tSafe('common.error', 'Error'),
        tSafe('authScreen.errors.passwordMismatch', 'Passwords do not match')
      );
      return;
    }
    
    if (password.length < 6) {
      Alert.alert(
        tSafe('common.error', 'Error'),
        tSafe('authScreen.errors.passwordMin', 'Password must be at least 6 characters')
      );
      return;
    }
    
    try {
      setLoading(true);
      const result = await signUp({ email, password });
      
      if (result.session) {
        // ✅ SUCCESS - Account created and auto-signed in (no email verification required)
        await clearGuestMode(); // Clear guest mode on successful signup
        await setProfile({ 
          mode: 'account',
          account: {
            email: result.session.email || email,
            userId: result.session.userId,
          },
        });

        // After signup, always take the user to Profile to complete their details.
        Alert.alert(
          tSafe('authScreen.alerts.accountCreated.title', '✅ Account Created!'),
          tSafe('authScreen.alerts.accountCreated.message', 'Please complete your profile to unlock personalized features.'),
          [
            {
              text: tSafe('authScreen.actions.continue', 'Continue'),
              onPress: () => router.replace('/profile?postSave=home'),
            },
          ]
        );
      } else if (result.error?.code === 'EMAIL_EXISTS' ||
                 result.error?.message?.includes('already registered') ||
                 result.error?.message?.includes('already been registered')) {
        // User already exists
        Alert.alert(
          tSafe('authScreen.alerts.accountExists.title', 'Account Exists'),
          tSafe('authScreen.alerts.accountExists.message', 'This email is already registered. Please sign in instead.'),
          [
            {
              text: tSafe('authScreen.actions.signIn', 'Sign In'),
              onPress: () => setMode('signin'),
            },
            {
              text: tSafe('common.buttons.ok', 'OK'),
              style: 'cancel'
            }
          ]
        );
      } else if (result.error?.code === 'EMAIL_CONFIRMATION_REQUIRED') {
        // Fallback if backend still requires email verification
        Alert.alert(
          tSafe('authScreen.alerts.emailVerificationRequired.title', 'Email Verification Required'),
          tSafe('authScreen.alerts.emailVerificationRequired.message', 'Please verify your email address, then return and sign in. If this keeps happening, email verification is still enabled on the backend.'),
          [
            {
              text: tSafe('common.buttons.ok', 'OK'),
            },
          ]
        );
      } else if (isUnreachableError(result.error?.code)) {
        // Network/timeout/server failure: inline notice with "Continue as guest"
        setServerUnreachable(true);
      } else {
        // ❌ ACTUAL ERROR - Only show error for real failures
        const errorMessage = getErrorMessage(result.error?.code || result.error?.message || '');
        Alert.alert(tSafe('common.error', 'Error'), errorMessage);
      }
    } catch (error) {
      Alert.alert(tSafe('common.error', 'Error'), tSafe('authScreen.errors.unexpected', 'An unexpected error occurred'));
      console.error('Sign up error:', error instanceof Error ? error.message : 'unknown');
    } finally {
      setLoading(false);
    }
  };
  
  const handleSignIn = async () => {
    setServerUnreachable(false);
    if (!email || !password) {
      Alert.alert(tSafe('common.error', 'Error'), tSafe('authScreen.errors.fillFields', 'Please fill in all fields'));
      return;
    }
    
    try {
      setLoading(true);
      const result = await signIn({ email, password });
      
      if (result.session) {
        // Clear guest mode on successful sign in
        await clearGuestMode();
        
        // Try to load profile from cloud first - pass the session directly to avoid race condition
        const cloudResult = await loadProfileFromCloud(result.session);
        
        if (__DEV__) {
          console.log('[AuthScreen] Cloud profile result:', cloudResult.profile ? 'Found' : 'Not found', cloudResult.error?.code || '');
        }
        
        if (cloudResult.profile) {
          // Cloud profile found - restore it with account mode
          // Also restore account info from session
          await setProfile({
            ...cloudResult.profile,
            mode: 'account',
            account: {
              ...cloudResult.profile.account,
              email: result.session.email,
              userId: result.session.userId,
            },
          });
          
          Alert.alert(
            tSafe('authScreen.alerts.welcomeBack.title', 'Welcome Back!'),
            tSafe('authScreen.alerts.welcomeBack.profileRestored', 'Your profile has been restored.'),
            [
              {
                text: tSafe('authScreen.actions.continue', 'Continue'),
                onPress: () => router.replace('/(tabs)'),
              },
            ]
          );
        } else {
          // No cloud profile - user needs to set up profile
          await setProfile({ 
            mode: 'account',
            account: {
              email: result.session.email || email,
              userId: result.session.userId,
            },
          });

          Alert.alert(
            tSafe('authScreen.alerts.welcomeBack.title', 'Welcome Back!'),
            tSafe('authScreen.alerts.welcomeBack.completeProfile', 'Please complete your profile to unlock personalized features.'),
            [
              {
                text: tSafe('authScreen.actions.continue', 'Continue'),
                onPress: () => router.replace('/profile?postSave=home'),
              },
            ]
          );
        }
      } else if (result.error?.code === 'EMAIL_CONFIRMATION_REQUIRED') {
        // Email not confirmed yet
        Alert.alert(
          tSafe('authScreen.alerts.emailNotConfirmed.title', 'Email Not Confirmed'),
          tSafe('authScreen.alerts.emailNotConfirmed.message', 'Please check your email and click the confirmation link before signing in. Check your spam folder if you don\'t see it.'),
          [
            {
              text: tSafe('common.buttons.ok', 'OK'),
            },
          ]
        );
      } else if (isUnreachableError(result.error?.code)) {
        // Network/timeout/server failure: inline notice with "Continue as guest"
        setServerUnreachable(true);
      } else if (result.error?.code === 'NOT_CONFIGURED') {
        Alert.alert(tSafe('common.error', 'Error'), getErrorMessage('NOT_CONFIGURED'));
      } else {
        Alert.alert(tSafe('common.error', 'Error'), getErrorMessage(result.error?.code || '') || tSafe('authScreen.errors.signInFailed', 'Failed to sign in'));
      }
    } catch (error) {
      Alert.alert(tSafe('common.error', 'Error'), tSafe('authScreen.errors.unexpected', 'An unexpected error occurred'));
      console.error('Sign in error:', error instanceof Error ? error.message : 'unknown');
    } finally {
      setLoading(false);
    }
  };
  
  // Same guest handler the onboarding final card uses (marks onboarding done + guest mode).
  const handleContinueAsGuest = async () => {
    await enterGuestMode();
    router.replace('/(tabs)');
  };

  // Close button: go back when there is a previous screen (e.g. Profile);
  // otherwise (opened from onboarding) continue into the app as a guest.
  const handleClose = async () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    await handleContinueAsGuest();
  };

  const showBackendBanner = backendStatus.health === 'failed' || !backendStatus.configured;

  const handleForgotPassword = async () => {
    if (!email) {
      Alert.alert(
        tSafe('authScreen.alerts.emailRequired.title', 'Email required'),
        tSafe('authScreen.alerts.emailRequired.message', 'Please enter your email first.')
      );
      return;
    }

    try {
      setLoading(true);
      const result = await requestPasswordReset(email);

      if (result.success) {
        Alert.alert(
          tSafe('authScreen.alerts.resetLinkSent.title', 'Reset link sent'),
          tSafe('authScreen.alerts.resetLinkSent.message', 'Check your email for a password reset link. Open it on this device to continue in the app.'),
          [{ text: tSafe('common.buttons.ok', 'OK') }]
        );
      } else {
        Alert.alert(tSafe('common.error', 'Error'), result.error?.message || tSafe('authScreen.errors.resetEmailFailed', 'Failed to send reset email'));
      }
    } catch (error) {
      Alert.alert(tSafe('common.error', 'Error'), tSafe('authScreen.errors.resetEmailFailed', 'Failed to send reset email'));
      console.error('Forgot password error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleOAuthSignIn = async (provider: OAuthProvider) => {
    try {
      setOauthLoading(provider);
      
      if (__DEV__) {
        console.log('[AuthScreen] Starting OAuth sign in with:', provider);
      }
      
      const result = await signInWithOAuth(provider);
      
      if (__DEV__) {
        console.log('[AuthScreen] OAuth result:', result.session ? 'Session created' : 'No session', result.error?.code);
      }

      if (result.session) {
        // Clear guest mode on successful OAuth sign in
        await clearGuestMode();

        // Try to load profile from cloud
        const cloudResult = await loadProfileFromCloud(result.session);

        if (__DEV__) {
          console.log('[AuthScreen] OAuth cloud profile result:', cloudResult.profile ? 'Found' : 'Not found');
        }

        if (cloudResult.profile) {
          // Cloud profile found - restore it
          await setProfile({
            ...cloudResult.profile,
            mode: 'account',
            account: {
              ...cloudResult.profile.account,
              email: result.session.email,
              userId: result.session.userId,
            },
          });

          Alert.alert(
            tSafe('authScreen.alerts.welcomeBack.title', 'Welcome Back!'),
            tSafe('authScreen.alerts.welcomeBack.profileRestored', 'Your profile has been restored.'),
            [
              {
                text: tSafe('authScreen.actions.continue', 'Continue'),
                onPress: () => router.replace('/(tabs)'),
              },
            ]
          );
        } else {
          // No cloud profile - user needs to set up profile
          await setProfile({
            mode: 'account',
            account: {
              email: result.session.email,
              userId: result.session.userId,
            },
          });

          Alert.alert(
            tSafe('authScreen.alerts.welcome.title', 'Welcome!'),
            tSafe('authScreen.alerts.welcome.completeProfile', 'Please complete your profile to unlock personalized features.'),
            [
              {
                text: tSafe('authScreen.actions.continue', 'Continue'),
                onPress: () => router.replace('/profile?postSave=home'),
              },
            ]
          );
        }
      } else {
        if (result.error?.code === 'OAUTH_CANCELLED') return;
        Alert.alert(tSafe('common.error', 'Error'), result.error?.message || tSafe('authScreen.errors.oauthFailed', 'Failed to sign in with OAuth'));
      }
    } catch (error) {
      Alert.alert(tSafe('common.error', 'Error'), tSafe('authScreen.errors.unexpected', 'An unexpected error occurred'));
      console.error('OAuth sign in error:', error);
    } finally {
      setOauthLoading(null);
    }
  };
  
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen
        options={{
          headerShown: false,
        }}
      />
      
      <LinearGradient
        colors={['#0f172a', '#1e1b4b', '#1A1625']}
        style={styles.gradient}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.keyboardView}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Close: back to the previous screen, or into the app as a guest */}
            <TouchableOpacity
              style={[styles.closeButton, { alignSelf: rtl.alignEnd }]}
              onPress={handleClose}
              accessibilityRole="button"
              accessibilityLabel={tSafe('authScreen.actions.close', 'Close')}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Ionicons name="close" size={26} color={DarkTheme.textSecondary} />
            </TouchableOpacity>

            {/* Logo & Title */}
            <View style={styles.header}>
              <Text style={styles.logo}>{tSafe('authScreen.brand.title', 'Asrariya ✦')}</Text>
              <Text style={styles.subtitle}>{tSafe('authScreen.brand.subtitle', 'Reflections from the science of letters')}</Text>
            </View>

            {/* Backend Not Configured Notice (carries its own guest button) */}
            {showBackendBanner && (
              <View style={[styles.notConfiguredBanner, { flexDirection: rtl.row }]}>
                <Ionicons name="information-circle" size={24} color="#f59e0b" />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.notConfiguredTitle, { textAlign: rtl.textAlign, writingDirection: rtl.writingDirection }]}>
                    {backendStatus.configured
                      ? tSafe('authScreen.backend.unreachableTitle', 'Accounts are temporarily unavailable')
                      : tSafe('authScreen.backend.notAvailableTitle', 'Accounts Not Available')}
                  </Text>
                  <Text style={[styles.notConfiguredText, { textAlign: rtl.textAlign, writingDirection: rtl.writingDirection }]}>
                    {backendStatus.configured
                      ? tSafe('authScreen.backend.unreachableMessage', 'You can keep using Asrariya as a guest now and create an account later.')
                      : tSafe('authScreen.backend.notConfiguredMessage', 'You can keep using Asrariya as a guest now and create an account later.')}
                  </Text>
                  {__DEV__ && !!backendStatus.error && (
                    <Text style={[styles.notConfiguredText, { marginTop: 6, opacity: 0.85 }]}>
                      {backendStatus.error}
                    </Text>
                  )}
                  <TouchableOpacity
                    style={[styles.guestButton, { marginTop: 12 }]}
                    onPress={handleContinueAsGuest}
                    accessibilityRole="button"
                  >
                    <Ionicons name="person-outline" size={20} color={DarkTheme.textPrimary} />
                    <Text style={styles.guestButtonText}>{t('auth.continueAsGuest')}</Text>
                  </TouchableOpacity>
                  {__DEV__ && !backendStatus.configured && backendStatus.missing.length > 0 && (
                    <Text style={[styles.notConfiguredText, { marginTop: 6, opacity: 0.85 }]}>
                      {tSafe('authScreen.backend.missingPrefix', 'Missing')}: {backendStatus.missing.join(', ')}
                    </Text>
                  )}
                </View>

                <TouchableOpacity
                  style={styles.retryButton}
                  onPress={runBackendCheck}
                  disabled={backendStatus.checking || loading}
                >
                  {backendStatus.checking ? (
                    <ActivityIndicator color="#f59e0b" />
                  ) : (
                    <Ionicons name="refresh" size={18} color="#f59e0b" />
                  )}
                </TouchableOpacity>
              </View>
            )}

            {/* One form card: tabs, heading, fields, actions */}
            <View style={styles.formCard}>
              {/* Tab Switcher */}
              <View style={styles.tabContainer}>
                <TouchableOpacity
                  style={[styles.tab, mode === 'signup' && styles.tabActive]}
                  onPress={() => { setMode('signup'); setServerUnreachable(false); }}
                >
                  <Text style={[styles.tabText, mode === 'signup' && styles.tabTextActive]}>
                    {t('auth.signUp')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.tab, mode === 'signin' && styles.tabActive]}
                  onPress={() => { setMode('signin'); setServerUnreachable(false); }}
                >
                  <Text style={[styles.tabText, mode === 'signin' && styles.tabTextActive]}>
                    {t('auth.signIn')}
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={[styles.cardTitle, { textAlign: rtl.textAlign, writingDirection: rtl.writingDirection }]}>
                {mode === 'signup'
                  ? tSafe('authScreen.benefits.signupTitle', 'Create an Account')
                  : tSafe('authScreen.benefits.signinTitle', 'Welcome Back')}
              </Text>
              <Text style={[styles.cardSubtitle, { textAlign: rtl.textAlign, writingDirection: rtl.writingDirection }]}>
                {mode === 'signup'
                  ? tSafe('authScreen.benefits.signupSubtitle', 'Unlock premium features and sync across devices')
                  : tSafe('authScreen.benefits.signinSubtitle', 'Sign in to access your account')}
              </Text>

              <View style={styles.form}>
                <View style={styles.inputGroup}>
                  <Text style={[styles.label, { textAlign: rtl.textAlign, writingDirection: rtl.writingDirection }]}>{t('auth.email')}</Text>
                  <View style={[styles.inputWrapper, { flexDirection: rtl.row }]}>
                    <Ionicons name="mail" size={20} color={DarkTheme.textSecondary} />
                    <TextInput
                      style={[styles.input, { textAlign: rtl.textAlign }]}
                      value={email}
                      onChangeText={setEmail}
                      placeholder={t('auth.emailPlaceholder')}
                      placeholderTextColor={DarkTheme.textSecondary}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoComplete="email"
                    />
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={[styles.label, { textAlign: rtl.textAlign, writingDirection: rtl.writingDirection }]}>{t('auth.password')}</Text>
                  <View style={[styles.inputWrapper, { flexDirection: rtl.row }]}>
                    <Ionicons name="lock-closed" size={20} color={DarkTheme.textSecondary} />
                    <TextInput
                      style={[styles.input, { textAlign: rtl.textAlign }]}
                      value={password}
                      onChangeText={setPassword}
                      placeholder={t('auth.passwordPlaceholder')}
                      placeholderTextColor={DarkTheme.textSecondary}
                      secureTextEntry
                      autoComplete="password"
                    />
                  </View>
                  {/* Password Strength Indicator (only for signup) */}
                  {mode === 'signup' && password.length > 0 && (
                    <View style={styles.passwordStrength}>
                      <View style={[styles.strengthBar, { width: `${passwordStrength.score}%`, backgroundColor: passwordStrength.color, alignSelf: rtl.alignStart }]} />
                      <Text style={[styles.strengthText, rtl.isRTL ? { left: 0 } : { right: 0 }, { color: passwordStrength.color }]}>
                        {getPasswordStrengthLabel(passwordStrength.strength)}
                      </Text>
                    </View>
                  )}
                </View>

                {mode === 'signup' && (
                  <View style={styles.inputGroup}>
                    <Text style={[styles.label, { textAlign: rtl.textAlign, writingDirection: rtl.writingDirection }]}>{tSafe('auth.confirmPassword', 'Confirm Password')}</Text>
                    <View style={[styles.inputWrapper, { flexDirection: rtl.row }]}>
                      <Ionicons name="lock-closed" size={20} color={DarkTheme.textSecondary} />
                      <TextInput
                        style={[styles.input, { textAlign: rtl.textAlign }]}
                        value={confirmPassword}
                        onChangeText={setConfirmPassword}
                        placeholder="••••••••"
                        placeholderTextColor={DarkTheme.textSecondary}
                        secureTextEntry
                        autoComplete="password"
                      />
                    </View>
                  </View>
                )}

                {/* Submit Button (asrar.app brand gradient) */}
                <TouchableOpacity
                  style={[styles.submitButton, loading && styles.submitButtonDisabled]}
                  onPress={mode === 'signup' ? handleSignUp : handleSignIn}
                  disabled={loading}
                  accessibilityRole="button"
                >
                  <LinearGradient
                    colors={BrandColors.gradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[styles.submitGradient, { flexDirection: rtl.row }]}
                  >
                    {loading ? (
                      <>
                        <ActivityIndicator color="#fff" />
                        <Text style={styles.submitText}>
                          {mode === 'signup'
                            ? tSafe('authScreen.actions.creatingAccount', 'Creating Account...')
                            : tSafe('authScreen.actions.signingIn', 'Signing In...')}
                        </Text>
                      </>
                    ) : (
                      <>
                        <Ionicons
                          name={mode === 'signup' ? 'person-add' : 'log-in'}
                          size={20}
                          color="#fff"
                        />
                        <Text style={styles.submitText}>
                          {mode === 'signup'
                            ? tSafe('auth.createAccountButton', 'Create Account')
                            : tSafe('auth.signInButton', 'Sign In')}
                        </Text>
                      </>
                    )}
                  </LinearGradient>
                </TouchableOpacity>

                {/* Network/server failure: guest fallback */}
                {serverUnreachable && (
                  <View style={[styles.notConfiguredBanner, { marginBottom: 0, flexDirection: 'column', alignItems: 'stretch' }]}>
                    <Text style={[styles.notConfiguredText, { textAlign: rtl.textAlign, writingDirection: rtl.writingDirection }]}>
                      {getErrorMessage('SERVER_ERROR')}
                    </Text>
                    <TouchableOpacity
                      style={[styles.guestButton, { marginTop: 12 }]}
                      onPress={handleContinueAsGuest}
                      accessibilityRole="button"
                    >
                      <Ionicons name="person-outline" size={20} color={DarkTheme.textPrimary} />
                      <Text style={styles.guestButtonText}>{t('auth.continueAsGuest')}</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Forgot Password */}
                {mode === 'signin' && (
                  <TouchableOpacity style={styles.forgotButton} onPress={handleForgotPassword}>
                    <Text style={styles.forgotText}>{t('auth.forgotPassword')}</Text>
                  </TouchableOpacity>
                )}

                {/* OAuth Sign In Buttons */}
                {configuredOAuthProviders.length > 0 && (
                  <>
                    <View style={styles.dividerRow}>
                      <View style={styles.dividerLine} />
                      <Text style={styles.dividerText}>{tSafe('authScreen.oauth.continueWith', 'or continue with')}</Text>
                      <View style={styles.dividerLine} />
                    </View>

                    <View style={styles.oauthButtons}>
                      {configuredOAuthProviders.includes('google') && (
                        <TouchableOpacity
                          style={styles.oauthButton}
                          onPress={() => handleOAuthSignIn('google')}
                          disabled={oauthLoading !== null || loading}
                        >
                          {oauthLoading === 'google' ? (
                            <ActivityIndicator color="#4285F4" size="small" />
                          ) : (
                            <>
                              <Ionicons name="logo-google" size={24} color="#4285F4" />
                              <Text style={styles.oauthButtonText}>Google</Text>
                            </>
                          )}
                        </TouchableOpacity>
                      )}

                      {configuredOAuthProviders.includes('apple') && (
                        <TouchableOpacity
                          style={styles.oauthButton}
                          onPress={() => handleOAuthSignIn('apple')}
                          disabled={oauthLoading !== null || loading}
                        >
                          {oauthLoading === 'apple' ? (
                            <ActivityIndicator color="#000" size="small" />
                          ) : (
                            <>
                              <Ionicons name="logo-apple" size={24} color="#000" />
                              <Text style={styles.oauthButtonText}>Apple</Text>
                            </>
                          )}
                        </TouchableOpacity>
                      )}

                      {configuredOAuthProviders.includes('facebook') && (
                        <TouchableOpacity
                          style={styles.oauthButton}
                          onPress={() => handleOAuthSignIn('facebook')}
                          disabled={oauthLoading !== null || loading}
                        >
                          {oauthLoading === 'facebook' ? (
                            <ActivityIndicator color="#1877F2" size="small" />
                          ) : (
                            <>
                              <Ionicons name="logo-facebook" size={24} color="#1877F2" />
                              <Text style={styles.oauthButtonText}>Facebook</Text>
                            </>
                          )}
                        </TouchableOpacity>
                      )}
                    </View>
                  </>
                )}

                {/* Continue as Guest: outlined secondary button inside the card.
                    Hidden while a backend notice is showing because that notice carries its own. */}
                {!showBackendBanner && !serverUnreachable && (
                  <>
                    <View style={styles.dividerRow}>
                      <View style={styles.dividerLine} />
                      <Text style={styles.dividerText}>{tSafe('authScreen.or', 'or')}</Text>
                      <View style={styles.dividerLine} />
                    </View>
                    <TouchableOpacity
                      style={styles.guestButton}
                      onPress={handleContinueAsGuest}
                      accessibilityRole="button"
                    >
                      <Ionicons name="person-outline" size={20} color={DarkTheme.textPrimary} />
                      <Text style={styles.guestButtonText}>{t('auth.continueAsGuest')}</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </View>

            {/* Privacy Notice */}
            <View style={[styles.privacyNotice, { flexDirection: rtl.row }]}>
              <Ionicons name="shield-checkmark" size={16} color="#10b981" />
              <Text style={[styles.privacyText, { textAlign: rtl.textAlign, writingDirection: rtl.writingDirection }]}>
                {tSafe('authScreen.privacyNotice', 'Your data is encrypted and secure. We never share your personal information.')}
              </Text>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1A1625',
  },
  gradient: {
    flex: 1,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    padding: 24,
    paddingBottom: 40,
  },

  // Header
  closeButton: {
    padding: 4,
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
    marginTop: 12,
  },
  logo: {
    fontSize: 36,
    fontWeight: 'bold',
    color: DarkTheme.textPrimary,
    letterSpacing: 1,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: DarkTheme.textSecondary,
    letterSpacing: 0.5,
    textAlign: 'center',
  },

  // Form card
  formCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 20,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: DarkTheme.textPrimary,
    marginTop: 20,
    marginBottom: 4,
  },
  cardSubtitle: {
    fontSize: 14,
    color: DarkTheme.textSecondary,
    marginBottom: 20,
  },

  // Tab Switcher
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 12,
    padding: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 8,
  },
  tabActive: {
    backgroundColor: BrandColors.indigoTint,
    borderWidth: 1,
    borderColor: BrandColors.indigoBorder,
  },
  tabText: {
    fontSize: 15,
    fontWeight: '600',
    color: DarkTheme.textSecondary,
  },
  tabTextActive: {
    color: BrandColors.accentText,
  },

  // Not Configured Banner
  notConfiguredBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  notConfiguredTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#f59e0b',
    marginBottom: 4,
  },
  notConfiguredText: {
    fontSize: 13,
    color: DarkTheme.textSecondary,
    lineHeight: 18,
  },
  retryButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.25)',
  },

  // Form
  form: {
    gap: 16,
  },
  inputGroup: {
    gap: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: DarkTheme.textPrimary,
  },
  inputWrapper: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 10,
    paddingHorizontal: 12,
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 15,
    color: DarkTheme.textPrimary,
  },
  submitButton: {
    borderRadius: 10,
    overflow: 'hidden',
    marginTop: 4,
  },
  submitButtonDisabled: {
    opacity: 0.5,
  },
  submitGradient: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    gap: 8,
  },
  submitText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  forgotButton: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  forgotText: {
    fontSize: 14,
    color: BrandColors.accentText,
  },

  // Password Strength
  passwordStrength: {
    marginTop: 8,
    height: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 2,
    position: 'relative',
  },
  strengthBar: {
    height: '100%',
    borderRadius: 2,
  },
  strengthText: {
    position: 'absolute',
    top: 8,
    fontSize: 12,
    fontWeight: '600',
  },

  // Divider
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  dividerText: {
    fontSize: 13,
    color: DarkTheme.textSecondary,
    marginHorizontal: 12,
  },

  // Guest Button: outlined secondary
  guestButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    borderRadius: 10,
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: BrandColors.indigoBorder,
    gap: 8,
  },
  guestButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: DarkTheme.textPrimary,
  },

  // OAuth
  oauthButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  oauthButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  oauthButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1f2937',
  },

  // Privacy
  privacyNotice: {
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 20,
    paddingHorizontal: 4,
  },
  privacyText: {
    flex: 1,
    fontSize: 12,
    color: DarkTheme.textSecondary,
    lineHeight: 18,
  },
});
