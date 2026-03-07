import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Animated,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Mail, Lock, Eye, EyeOff, Coffee, ShieldCheck, ArrowLeft, RefreshCw, UserPlus, KeyRound } from 'lucide-react-native';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';

const OTP_LENGTH = 6;

export default function LoginScreen() {
  const {
    authScreen,
    pendingEmail,
    navigateTo,
    login,
    loginError,
    isLoggingIn,
    signUpUser,
    signUpError,
    isSigningUp,
    confirmSignUpUser,
    confirmSignUpError,
    isConfirmingSignUp,
    resendCode,
    isResendingCode,
    forgotPassword,
    forgotPasswordError,
    isForgotPassword,
    confirmReset,
    confirmResetError,
    isConfirmingReset,
    justVerified,
    clearJustVerified,
    cancelOtp,
    clearErrors,
  } = useAuth();

  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [showNewPassword, setShowNewPassword] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [cooldown, setCooldown] = useState<number>(0);
  const [isSignUpMode, setIsSignUpMode] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(40)).current;
  const logoScale = useRef(new Animated.Value(0.5)).current;
  const otpSlideAnim = useRef(new Animated.Value(50)).current;
  const otpFadeAnim = useRef(new Animated.Value(0)).current;
  const passwordRef = useRef<TextInput>(null);
  const newPasswordRef = useRef<TextInput>(null);
  const otpInputRefs = useRef<(TextInput | null)[]>(Array(OTP_LENGTH).fill(null));

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 50,
        friction: 8,
        useNativeDriver: true,
      }),
      Animated.spring(logoScale, {
        toValue: 1,
        tension: 40,
        friction: 6,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  useEffect(() => {
    if (authScreen === 'confirmSignup' || authScreen === 'confirmReset') {
      otpSlideAnim.setValue(50);
      otpFadeAnim.setValue(0);
      Animated.parallel([
        Animated.timing(otpFadeAnim, {
          toValue: 1,
          duration: 500,
          useNativeDriver: true,
        }),
        Animated.spring(otpSlideAnim, {
          toValue: 0,
          tension: 50,
          friction: 8,
          useNativeDriver: true,
        }),
      ]).start();
      setCooldown(60);
      setOtpDigits(Array(OTP_LENGTH).fill(''));
    }
  }, [authScreen]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const validateEmail = (e: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(e.trim());
  };

  const handleLogin = async () => {
    setLocalError(null);
    setSuccessMessage(null);
    if (!email.trim()) { setLocalError('Please enter your email address.'); return; }
    if (!validateEmail(email)) { setLocalError('Please enter a valid email address.'); return; }
    if (!password.trim()) { setLocalError('Please enter your password.'); return; }
    if (password.length < 6) { setLocalError('Password must be at least 6 characters.'); return; }

    try {
      console.log('[Login] Attempting login with email:', email.trim().toLowerCase());
      await login({ email, password });
      console.log('[Login] Login mutation completed');
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      console.log('[Login] Login attempt error:', errorMsg);
      setLocalError(errorMsg || 'Sign in failed. Please try again.');
    }
  };

  const handleSignUp = async () => {
    setLocalError(null);
    setSuccessMessage(null);
    if (!email.trim()) { setLocalError('Please enter your email address.'); return; }
    if (!validateEmail(email)) { setLocalError('Please enter a valid email address.'); return; }
    if (!password.trim()) { setLocalError('Please enter your password.'); return; }
    if (password.length < 6) { setLocalError('Password must be at least 6 characters.'); return; }

    try {
      await signUpUser({ email, password });
    } catch (err) {
      console.log('SignUp attempt error:', err instanceof Error ? err.message : err);
    }
  };

  const handleForgotPassword = async () => {
    setLocalError(null);
    if (!email.trim()) { setLocalError('Please enter your email address.'); return; }
    if (!validateEmail(email)) { setLocalError('Please enter a valid email address.'); return; }

    try {
      await forgotPassword({ email });
    } catch (_err) {
      console.log('Forgot password error handled by mutation');
    }
  };

  const handleOtpChange = useCallback((text: string, index: number) => {
    setLocalError(null);
    const sanitized = text.replace(/[^0-9]/g, '');

    if (sanitized.length > 1) {
      const chars = sanitized.slice(0, OTP_LENGTH).split('');
      const newDigits = [...otpDigits];
      chars.forEach((char, i) => {
        if (index + i < OTP_LENGTH) {
          newDigits[index + i] = char;
        }
      });
      setOtpDigits(newDigits);
      const nextIndex = Math.min(index + chars.length, OTP_LENGTH - 1);
      otpInputRefs.current[nextIndex]?.focus();
      return;
    }

    const newDigits = [...otpDigits];
    newDigits[index] = sanitized;
    setOtpDigits(newDigits);

    if (sanitized && index < OTP_LENGTH - 1) {
      otpInputRefs.current[index + 1]?.focus();
    }
  }, [otpDigits]);

  const handleOtpKeyPress = useCallback((key: string, index: number) => {
    if (key === 'Backspace' && !otpDigits[index] && index > 0) {
      const newDigits = [...otpDigits];
      newDigits[index - 1] = '';
      setOtpDigits(newDigits);
      otpInputRefs.current[index - 1]?.focus();
    }
  }, [otpDigits]);

  const handleConfirmSignUp = async () => {
    setLocalError(null);
    const code = otpDigits.join('');
    if (code.length !== OTP_LENGTH) {
      setLocalError('Please enter the complete 6-digit code.');
      return;
    }

    try {
      await confirmSignUpUser({ email: pendingEmail, code });
    } catch (_err) {
      console.log('Confirm signup error handled by mutation');
    }
  };

  const handleConfirmReset = async () => {
    setLocalError(null);
    const code = otpDigits.join('');
    if (code.length !== OTP_LENGTH) {
      setLocalError('Please enter the complete 6-digit code.');
      return;
    }
    if (!newPassword.trim()) {
      setLocalError('Please enter your new password.');
      return;
    }
    if (newPassword.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }

    try {
      await confirmReset({ email: pendingEmail, code, newPassword });
    } catch (_err) {
      console.log('Confirm reset error handled by mutation');
    }
  };

  const handleResendCode = async () => {
    if (cooldown > 0) return;
    setLocalError(null);
    try {
      await resendCode();
      setCooldown(60);
    } catch (_err) {
      console.log('Resend code error handled by mutation');
    }
  };

  useEffect(() => {
    if (justVerified && authScreen === 'login') {
      setSuccessMessage('Email verified successfully! Please sign in.');
      setIsSignUpMode(false);
      setLocalError(null);
      if (clearErrors) clearErrors();
      clearJustVerified();
    }
  }, [justVerified, authScreen, clearJustVerified, clearErrors]);

  const handleBack = () => {
    setLocalError(null);
    setSuccessMessage(null);
    if (clearErrors) clearErrors();
    setOtpDigits(Array(OTP_LENGTH).fill(''));
    setNewPassword('');
    cancelOtp();
  };

  if (authScreen === 'confirmSignup') {
    const displayError = localError || confirmSignUpError;
    return (
      <View style={styles.root}>
        <SafeAreaView style={styles.safeArea}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.keyboardView}
          >
            <ScrollView
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Animated.View
                style={[styles.logoSection, { opacity: fadeAnim, transform: [{ scale: logoScale }] }]}
              >
                <View style={styles.logoCircleOuter}>
                  <View style={styles.otpIconCircle}>
                    <ShieldCheck size={38} color={Colors.white} strokeWidth={2.2} />
                  </View>
                </View>
                <Text style={styles.appName}>Verify Email</Text>
                <Text style={styles.appTagline}>One more step to go</Text>
              </Animated.View>

              <Animated.View
                style={[styles.formSection, { opacity: otpFadeAnim, transform: [{ translateY: otpSlideAnim }] }]}
              >
                <Text style={styles.otpTitle}>Enter Verification Code</Text>
                <Text style={styles.otpSubtitle}>
                  We sent a 6-digit code to{'\n'}
                  <Text style={styles.otpEmailHighlight}>{pendingEmail}</Text>
                </Text>

                {displayError && (
                  <View style={styles.errorContainer}>
                    <Text style={styles.errorText}>{displayError}</Text>
                  </View>
                )}

                <View style={styles.otpRow}>
                  {otpDigits.map((digit, index) => (
                    <TextInput
                      key={index}
                      ref={(ref) => { otpInputRefs.current[index] = ref; }}
                      style={[styles.otpInput, digit ? styles.otpInputFilled : null]}
                      value={digit}
                      onChangeText={(text) => handleOtpChange(text, index)}
                      onKeyPress={({ nativeEvent }) => handleOtpKeyPress(nativeEvent.key, index)}
                      keyboardType="number-pad"
                      maxLength={Platform.OS === 'web' ? 6 : 1}
                      selectTextOnFocus
                      testID={`otp-input-${index}`}
                    />
                  ))}
                </View>

                <TouchableOpacity
                  style={[styles.primaryButton, isConfirmingSignUp && styles.primaryButtonDisabled]}
                  onPress={handleConfirmSignUp}
                  disabled={isConfirmingSignUp}
                  activeOpacity={0.8}
                  testID="verify-otp-button"
                >
                  {isConfirmingSignUp ? (
                    <ActivityIndicator color={Colors.white} size="small" />
                  ) : (
                    <Text style={styles.primaryButtonText}>Verify & Continue</Text>
                  )}
                </TouchableOpacity>

                <View style={styles.otpActions}>
                  <TouchableOpacity
                    style={styles.resendRow}
                    onPress={handleResendCode}
                    disabled={cooldown > 0 || isResendingCode}
                    activeOpacity={0.7}
                    testID="resend-otp-button"
                  >
                    {isResendingCode ? (
                      <ActivityIndicator size="small" color={Colors.primary} />
                    ) : (
                      <>
                        <RefreshCw size={15} color={cooldown > 0 ? Colors.textLight : Colors.primary} strokeWidth={2} />
                        <Text style={[styles.resendText, cooldown > 0 && styles.resendTextDisabled]}>
                          {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend Code'}
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.backRow} onPress={handleBack} activeOpacity={0.7} testID="cancel-otp-button">
                    <ArrowLeft size={15} color={Colors.textSecondary} strokeWidth={2} />
                    <Text style={styles.backText}>Back to Login</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.infoBox}>
                  <Text style={styles.infoTitle}>Did not get the code?</Text>
                  <Text style={styles.infoText}>
                    Check your spam folder or tap Resend Code to get a new one. The code expires in 5 minutes.
                  </Text>
                </View>
              </Animated.View>

              <Animated.View style={[styles.footer, { opacity: fadeAnim }]}>
                <Text style={styles.footerText}>Secure your account with email verification</Text>
              </Animated.View>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </View>
    );
  }

  if (authScreen === 'forgotPassword') {
    const displayError = localError || forgotPasswordError;
    return (
      <View style={styles.root}>
        <SafeAreaView style={styles.safeArea}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.keyboardView}
          >
            <ScrollView
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Animated.View
                style={[styles.logoSection, { opacity: fadeAnim, transform: [{ scale: logoScale }] }]}
              >
                <View style={styles.logoCircleOuter}>
                  <View style={styles.resetIconCircle}>
                    <KeyRound size={38} color={Colors.white} strokeWidth={2.2} />
                  </View>
                </View>
                <Text style={styles.appName}>Reset Password</Text>
                <Text style={styles.appTagline}>{"We'll send you a code"}</Text>
              </Animated.View>

              <Animated.View
                style={[styles.formSection, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}
              >
                <Text style={styles.welcomeText}>Forgot Password</Text>
                <Text style={styles.subtitleText}>
                  {"Enter your email and we'll send a verification code to reset your password."}
                </Text>

                {displayError && (
                  <View style={styles.errorContainer}>
                    <Text style={styles.errorText}>{displayError}</Text>
                  </View>
                )}

                <View style={styles.inputGroup}>
                  <View style={styles.inputWrapper}>
                    <Mail size={20} color={Colors.textLight} style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      placeholder="Email address"
                      placeholderTextColor={Colors.textLight}
                      value={email}
                      onChangeText={(t) => { setEmail(t); setLocalError(null); }}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="go"
                      onSubmitEditing={handleForgotPassword}
                      testID="forgot-email-input"
                    />
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.primaryButton, isForgotPassword && styles.primaryButtonDisabled]}
                  onPress={handleForgotPassword}
                  disabled={isForgotPassword}
                  activeOpacity={0.8}
                  testID="forgot-submit-button"
                >
                  {isForgotPassword ? (
                    <ActivityIndicator color={Colors.white} size="small" />
                  ) : (
                    <Text style={styles.primaryButtonText}>Send Reset Code</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.switchRow}
                  onPress={() => { setLocalError(null); navigateTo('login'); }}
                  activeOpacity={0.7}
                >
                  <ArrowLeft size={15} color={Colors.primary} strokeWidth={2} />
                  <Text style={styles.switchText}>Back to Sign In</Text>
                </TouchableOpacity>
              </Animated.View>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </View>
    );
  }

  if (authScreen === 'confirmReset') {
    const displayError = localError || confirmResetError;
    return (
      <View style={styles.root}>
        <SafeAreaView style={styles.safeArea}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.keyboardView}
          >
            <ScrollView
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Animated.View
                style={[styles.logoSection, { opacity: fadeAnim, transform: [{ scale: logoScale }] }]}
              >
                <View style={styles.logoCircleOuter}>
                  <View style={styles.resetIconCircle}>
                    <KeyRound size={38} color={Colors.white} strokeWidth={2.2} />
                  </View>
                </View>
                <Text style={styles.appName}>New Password</Text>
                <Text style={styles.appTagline}>Enter code & new password</Text>
              </Animated.View>

              <Animated.View
                style={[styles.formSection, { opacity: otpFadeAnim, transform: [{ translateY: otpSlideAnim }] }]}
              >
                <Text style={styles.otpTitle}>Reset Password</Text>
                <Text style={styles.otpSubtitle}>
                  Enter the code sent to{'\n'}
                  <Text style={styles.otpEmailHighlight}>{pendingEmail}</Text>
                </Text>

                {displayError && (
                  <View style={styles.errorContainer}>
                    <Text style={styles.errorText}>{displayError}</Text>
                  </View>
                )}

                <View style={styles.otpRow}>
                  {otpDigits.map((digit, index) => (
                    <TextInput
                      key={index}
                      ref={(ref) => { otpInputRefs.current[index] = ref; }}
                      style={[styles.otpInput, digit ? styles.otpInputFilled : null]}
                      value={digit}
                      onChangeText={(text) => handleOtpChange(text, index)}
                      onKeyPress={({ nativeEvent }) => handleOtpKeyPress(nativeEvent.key, index)}
                      keyboardType="number-pad"
                      maxLength={Platform.OS === 'web' ? 6 : 1}
                      selectTextOnFocus
                      testID={`reset-otp-input-${index}`}
                    />
                  ))}
                </View>

                <View style={styles.inputGroup}>
                  <View style={styles.inputWrapper}>
                    <Lock size={20} color={Colors.textLight} style={styles.inputIcon} />
                    <TextInput
                      ref={newPasswordRef}
                      style={styles.input}
                      placeholder="New password"
                      placeholderTextColor={Colors.textLight}
                      value={newPassword}
                      onChangeText={(t) => { setNewPassword(t); setLocalError(null); }}
                      secureTextEntry={!showNewPassword}
                      returnKeyType="go"
                      onSubmitEditing={handleConfirmReset}
                      testID="new-password-input"
                    />
                    <TouchableOpacity
                      onPress={() => setShowNewPassword(!showNewPassword)}
                      style={styles.eyeButton}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      {showNewPassword ? (
                        <EyeOff size={20} color={Colors.textLight} />
                      ) : (
                        <Eye size={20} color={Colors.textLight} />
                      )}
                    </TouchableOpacity>
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.primaryButton, isConfirmingReset && styles.primaryButtonDisabled]}
                  onPress={handleConfirmReset}
                  disabled={isConfirmingReset}
                  activeOpacity={0.8}
                  testID="confirm-reset-button"
                >
                  {isConfirmingReset ? (
                    <ActivityIndicator color={Colors.white} size="small" />
                  ) : (
                    <Text style={styles.primaryButtonText}>Reset Password</Text>
                  )}
                </TouchableOpacity>

                <View style={styles.otpActions}>
                  <TouchableOpacity
                    style={styles.resendRow}
                    onPress={async () => {
                      if (cooldown > 0) return;
                      try {
                        await forgotPassword({ email: pendingEmail });
                        setCooldown(60);
                      } catch (_e) {
                        console.log('Resend reset code error');
                      }
                    }}
                    disabled={cooldown > 0 || isForgotPassword}
                    activeOpacity={0.7}
                  >
                    {isForgotPassword ? (
                      <ActivityIndicator size="small" color={Colors.primary} />
                    ) : (
                      <>
                        <RefreshCw size={15} color={cooldown > 0 ? Colors.textLight : Colors.primary} strokeWidth={2} />
                        <Text style={[styles.resendText, cooldown > 0 && styles.resendTextDisabled]}>
                          {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend Code'}
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.backRow} onPress={handleBack} activeOpacity={0.7}>
                    <ArrowLeft size={15} color={Colors.textSecondary} strokeWidth={2} />
                    <Text style={styles.backText}>Back to Login</Text>
                  </TouchableOpacity>
                </View>
              </Animated.View>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </View>
    );
  }

  const displayError = localError || loginError || (isSignUpMode ? signUpError : null);
  const isSubmitting = isSignUpMode ? isSigningUp : isLoggingIn;

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.keyboardView}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Animated.View
              style={[styles.logoSection, { opacity: fadeAnim, transform: [{ scale: logoScale }] }]}
            >
              <View style={styles.logoCircleOuter}>
                <View style={styles.logoCircle}>
                  <Coffee size={42} color={Colors.white} strokeWidth={2.2} />
                </View>
              </View>
              <Text style={styles.appName}>ZeePOs</Text>
              <Text style={styles.appTagline}>Point of Sale System</Text>
            </Animated.View>

            <Animated.View
              style={[styles.formSection, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}
            >
              <Text style={styles.welcomeText}>{isSignUpMode ? 'Create Account' : 'Welcome Back'}</Text>
              <Text style={styles.subtitleText}>
                {isSignUpMode
                  ? 'Sign up with your email to get started'
                  : 'Sign in to your account to continue'}
              </Text>

              {successMessage && (
                <View style={styles.successContainer}>
                  <Text style={styles.successText}>{successMessage}</Text>
                </View>
              )}

              {displayError && (
                <View style={styles.errorContainer}>
                  <Text style={styles.errorText}>{displayError}</Text>
                </View>
              )}

              <View style={styles.inputGroup}>
                <View style={styles.inputWrapper}>
                  <Mail size={20} color={Colors.textLight} style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder="Email address"
                    placeholderTextColor={Colors.textLight}
                    value={email}
                    onChangeText={(t) => { setEmail(t); setLocalError(null); }}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                    testID="login-email-input"
                  />
                </View>

                <View style={styles.inputWrapper}>
                  <Lock size={20} color={Colors.textLight} style={styles.inputIcon} />
                  <TextInput
                    ref={passwordRef}
                    style={styles.input}
                    placeholder="Password"
                    placeholderTextColor={Colors.textLight}
                    value={password}
                    onChangeText={(t) => { setPassword(t); setLocalError(null); }}
                    secureTextEntry={!showPassword}
                    returnKeyType="go"
                    onSubmitEditing={isSignUpMode ? handleSignUp : handleLogin}
                    testID="login-password-input"
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword(!showPassword)}
                    style={styles.eyeButton}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    {showPassword ? (
                      <EyeOff size={20} color={Colors.textLight} />
                    ) : (
                      <Eye size={20} color={Colors.textLight} />
                    )}
                  </TouchableOpacity>
                </View>
              </View>

              {!isSignUpMode && (
                <TouchableOpacity
                  style={styles.forgotPasswordButton}
                  onPress={() => { setLocalError(null); navigateTo('forgotPassword'); }}
                  activeOpacity={0.7}
                  testID="forgot-password-button"
                >
                  <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[styles.primaryButton, isSubmitting && styles.primaryButtonDisabled]}
                onPress={isSignUpMode ? handleSignUp : handleLogin}
                disabled={isSubmitting}
                activeOpacity={0.8}
                testID="login-button"
              >
                {isSubmitting ? (
                  <ActivityIndicator color={Colors.white} size="small" />
                ) : (
                  <View style={styles.buttonContent}>
                    {isSignUpMode && <UserPlus size={20} color={Colors.white} strokeWidth={2.2} />}
                    <Text style={styles.primaryButtonText}>
                      {isSignUpMode ? 'Create Account' : 'Sign In'}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.switchRow}
                onPress={() => { setIsSignUpMode(!isSignUpMode); setLocalError(null); }}
                activeOpacity={0.7}
                testID="switch-mode-button"
              >
                <Text style={styles.switchLabel}>
                  {isSignUpMode ? 'Already have an account?' : 'Don\u0027t have an account?'}
                </Text>
                <Text style={styles.switchText}>
                  {isSignUpMode ? 'Sign In' : 'Sign Up'}
                </Text>
              </TouchableOpacity>

              {isSignUpMode && (
                <View style={styles.infoBox}>
                  <Text style={styles.infoTitle}>Password Requirements</Text>
                  <Text style={styles.infoText}>
                    At least 6 characters. A strong password includes uppercase, lowercase, numbers, and special characters.
                  </Text>
                </View>
              )}
            </Animated.View>

            <Animated.View style={[styles.footer, { opacity: fadeAnim }]}>
              <Text style={styles.footerText}>
                By signing in, you agree to our Terms of Service
              </Text>
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.primaryDark,
  },
  safeArea: {
    flex: 1,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingBottom: 20,
  },
  logoSection: {
    alignItems: 'center',
    marginBottom: 36,
  },
  logoCircleOuter: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  logoCircle: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  otpIconCircle: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  resetIconCircle: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: Colors.warning,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  appName: {
    fontSize: 32,
    fontWeight: '800' as const,
    color: Colors.white,
    letterSpacing: 1,
  },
  appTagline: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.6)',
    marginTop: 4,
    fontWeight: '500' as const,
  },
  formSection: {
    backgroundColor: Colors.white,
    borderRadius: 24,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 12,
  },
  welcomeText: {
    fontSize: 24,
    fontWeight: '700' as const,
    color: Colors.text,
    marginBottom: 6,
  },
  subtitleText: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginBottom: 24,
    lineHeight: 20,
  },
  otpTitle: {
    fontSize: 22,
    fontWeight: '700' as const,
    color: Colors.text,
    marginBottom: 8,
    textAlign: 'center' as const,
  },
  otpSubtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginBottom: 24,
    lineHeight: 21,
    textAlign: 'center' as const,
  },
  otpEmailHighlight: {
    fontWeight: '700' as const,
    color: Colors.primary,
  },
  successContainer: {
    backgroundColor: '#E8F5E9',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    borderLeftWidth: 3,
    borderLeftColor: '#4CAF50',
  },
  successText: {
    color: '#2E7D32',
    fontSize: 13,
    fontWeight: '600' as const,
    lineHeight: 18,
  },
  errorContainer: {
    backgroundColor: Colors.errorLight,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    borderLeftWidth: 3,
    borderLeftColor: Colors.error,
  },
  errorText: {
    color: Colors.error,
    fontSize: 13,
    fontWeight: '500' as const,
    lineHeight: 18,
  },
  inputGroup: {
    gap: 14,
    marginBottom: 20,
  },
  inputWrapper: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    backgroundColor: Colors.surfaceAlt,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.borderLight,
    paddingHorizontal: 14,
    height: 54,
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: Colors.text,
    height: '100%' as unknown as number,
  },
  eyeButton: {
    padding: 4,
  },
  forgotPasswordButton: {
    alignSelf: 'flex-end' as const,
    marginBottom: 20,
    marginTop: -10,
  },
  forgotPasswordText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  otpRow: {
    flexDirection: 'row' as const,
    justifyContent: 'center' as const,
    gap: 10,
    marginBottom: 24,
  },
  otpInput: {
    width: 46,
    height: 56,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.surfaceAlt,
    textAlign: 'center' as const,
    fontSize: 22,
    fontWeight: '700' as const,
    color: Colors.text,
  },
  otpInputFilled: {
    borderColor: Colors.primary,
    backgroundColor: Colors.successLight,
  },
  primaryButton: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    height: 54,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  primaryButtonDisabled: {
    opacity: 0.7,
  },
  primaryButtonText: {
    color: Colors.white,
    fontSize: 17,
    fontWeight: '700' as const,
    letterSpacing: 0.3,
  },
  buttonContent: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
  },
  switchRow: {
    flexDirection: 'row' as const,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
    marginTop: 20,
    gap: 6,
  },
  switchLabel: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  switchText: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.primary,
  },
  otpActions: {
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
    alignItems: 'center' as const,
    marginTop: 20,
    paddingHorizontal: 4,
  },
  resendRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    paddingVertical: 6,
  },
  resendText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  resendTextDisabled: {
    color: Colors.textLight,
  },
  backRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    paddingVertical: 6,
  },
  backText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
  infoBox: {
    marginTop: 20,
    backgroundColor: Colors.surfaceAlt,
    borderRadius: 12,
    padding: 14,
  },
  infoTitle: {
    fontSize: 13,
    fontWeight: '700' as const,
    color: Colors.primary,
    marginBottom: 4,
  },
  infoText: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  footer: {
    alignItems: 'center' as const,
    marginTop: 24,
  },
  footerText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.45)',
    textAlign: 'center' as const,
  },
});
