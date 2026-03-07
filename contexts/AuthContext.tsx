import { useEffect, useState, useCallback } from 'react';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import createContextHook from '@nkzw/create-context-hook';
import {
  signIn,
  signUp,
  confirmSignUp,
  resendConfirmationCode,
  forgotPassword as cognitoForgotPassword,
  confirmForgotPassword,
  signOut as cognitoSignOut,
  loadSession,
  refreshSession,
  parseCognitoError,
} from '@/config/cognito';
import { UserAccount } from '@/types';
import { checkConnectivity } from '@/utils/connectivityCheck';

type AuthScreen = 'login' | 'signup' | 'confirmSignup' | 'forgotPassword' | 'confirmReset';

export const [AuthProvider, useAuth] = createContextHook(() => {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [authScreen, setAuthScreen] = useState<AuthScreen>('login');
  const [pendingEmail, setPendingEmail] = useState<string>('');
  const [justVerified, setJustVerified] = useState<boolean>(false);
  const [initialLoadDone, setInitialLoadDone] = useState<boolean>(false);
  const queryClient = useQueryClient();

  const sessionQuery = useQuery({
    queryKey: ['cognito_session'],
    queryFn: async () => {
      try {
        const tokens = await loadSession();
        if (!tokens) {
          console.log('[Auth] No stored session');
          return null;
        }

        const online = await checkConnectivity();

        if (!online) {
          console.log('[Auth] Offline - using cached session for:', tokens.email);
          const userAccount: UserAccount = {
            email: tokens.email,
            isSubscribed: true,
            isEmailVerified: true,
            createdAt: new Date().toISOString(),
            lastLogin: new Date().toISOString(),
          };
          return userAccount;
        }

        if (tokens.expiresAt < Date.now() + 5 * 60 * 1000) {
          console.log('[Auth] Token expiring soon, refreshing...');
          try {
            const refreshed = await refreshSession(tokens);
            const userAccount: UserAccount = {
              email: refreshed.email,
              isSubscribed: true,
              isEmailVerified: true,
              createdAt: new Date().toISOString(),
              lastLogin: new Date().toISOString(),
            };
            console.log('[Auth] Session refreshed for:', refreshed.email);
            return userAccount;
          } catch (e) {
            console.log('[Auth] Token refresh failed, using cached session:', e);
            const userAccount: UserAccount = {
              email: tokens.email,
              isSubscribed: true,
              isEmailVerified: true,
              createdAt: new Date().toISOString(),
              lastLogin: new Date().toISOString(),
            };
            return userAccount;
          }
        }

        const userAccount: UserAccount = {
          email: tokens.email,
          isSubscribed: true,
          isEmailVerified: true,
          createdAt: new Date().toISOString(),
          lastLogin: new Date().toISOString(),
        };
        console.log('[Auth] Session found for:', tokens.email);
        return userAccount;
      } catch (e) {
        console.log('[Auth] Session check failed:', e);
        return null;
      }
    },
    staleTime: Infinity,
    retry: false,
  });

  useEffect(() => {
    if (sessionQuery.isFetched && !initialLoadDone) {
      console.log('[Auth] Initial session load complete, user:', sessionQuery.data?.email ?? 'none');
      setUser(sessionQuery.data ?? null);
      setIsLoading(false);
      setInitialLoadDone(true);
    }
  }, [sessionQuery.data, sessionQuery.isFetched, initialLoadDone]);

  const signUpMutation = useMutation({
    mutationFn: async ({ email, password }: { email: string; password: string }) => {
      console.log('[Auth] Signing up user:', email.trim().toLowerCase());
      const result = await signUp(email, password);
      return { email: email.trim().toLowerCase(), userConfirmed: result.userConfirmed };
    },
    onSuccess: (result) => {
      setPendingEmail(result.email);
      if (!result.userConfirmed) {
        setAuthScreen('confirmSignup');
        console.log('[Auth] Confirmation needed for:', result.email);
      }
    },
    onError: (err) => {
      console.log('[Auth] SignUp error:', err);
    },
  });

  const confirmSignUpMutation = useMutation({
    mutationFn: async ({ email, code }: { email: string; code: string }) => {
      console.log('[Auth] Confirming signup for:', email);
      await confirmSignUp(email, code);
      console.log('[Auth] Signup confirmed for:', email);
      return { email };
    },
    onSuccess: (result) => {
      setJustVerified(true);
      setAuthScreen('login');
      setPendingEmail('');
      console.log('[Auth] Verified, redirecting to login for:', result.email);
    },
  });

  const loginMutation = useMutation({
    mutationFn: async ({ email, password }: { email: string; password: string }) => {
      console.log('[Auth] Signing in user:', email.trim().toLowerCase());
      const tokens = await signIn(email, password);
      const userAccount: UserAccount = {
        email: tokens.email,
        isSubscribed: true,
        isEmailVerified: true,
        createdAt: new Date().toISOString(),
        lastLogin: new Date().toISOString(),
      };
      console.log('[Auth] Login success:', userAccount.email);
      return { user: userAccount };
    },
    onSuccess: (result) => {
      setUser(result.user);
      setPendingEmail('');
      setJustVerified(false);
      queryClient.setQueryData(['cognito_session'], result.user);
      console.log('[Auth] User state updated, isAuthenticated should be true');
    },
    onError: (err) => {
      console.log('[Auth] Login error:', err);
    },
  });

  const resendCodeMutation = useMutation({
    mutationFn: async () => {
      if (!pendingEmail) {
        throw new Error('No pending email for verification.');
      }
      console.log('[Auth] Resending code to:', pendingEmail);
      await resendConfirmationCode(pendingEmail);
      return true;
    },
    onSuccess: () => {
      console.log('[Auth] Verification code resent');
    },
  });

  const forgotPasswordMutation = useMutation({
    mutationFn: async ({ email }: { email: string }) => {
      console.log('[Auth] Requesting password reset for:', email.trim().toLowerCase());
      await cognitoForgotPassword(email);
      return { email: email.trim().toLowerCase() };
    },
    onSuccess: (result) => {
      setPendingEmail(result.email);
      setAuthScreen('confirmReset');
      console.log('[Auth] Reset code sent to:', result.email);
    },
  });

  const confirmResetMutation = useMutation({
    mutationFn: async ({ email, code, newPassword }: { email: string; code: string; newPassword: string }) => {
      console.log('[Auth] Confirming password reset for:', email);
      await confirmForgotPassword(email, code, newPassword);
      return { email };
    },
    onSuccess: () => {
      setAuthScreen('login');
      setPendingEmail('');
      console.log('[Auth] Password reset confirmed');
    },
  });

  const { reset: resetSignUp } = signUpMutation;
  const { reset: resetConfirmSignUp } = confirmSignUpMutation;
  const { reset: resetLogin } = loginMutation;
  const { reset: resetResendCode } = resendCodeMutation;
  const { reset: resetForgotPassword } = forgotPasswordMutation;
  const { reset: resetConfirmReset } = confirmResetMutation;

  const logout = useCallback(async () => {
    try {
      await cognitoSignOut();
      console.log('[Auth] Sign out successful');
    } catch (e) {
      console.log('[Auth] SignOut error:', e);
    }
    setUser(null);
    queryClient.setQueryData(['cognito_session'], null);
    queryClient.invalidateQueries({ queryKey: ['cognito_session'] });
    console.log('[Auth] User logged out');
  }, [queryClient]);

  const navigateTo = useCallback((screen: AuthScreen) => {
    setAuthScreen(screen);
    resetSignUp();
    resetConfirmSignUp();
    resetLogin();
    resetResendCode();
    resetForgotPassword();
    resetConfirmReset();
  }, [resetSignUp, resetConfirmSignUp, resetLogin, resetResendCode, resetForgotPassword, resetConfirmReset]);

  const cancelOtp = useCallback(() => {
    navigateTo('login');
    setPendingEmail('');
  }, [navigateTo]);

  return {
    user,
    isAuthenticated: !!user,
    isLoading,

    authScreen,
    pendingEmail,
    navigateTo,

    login: loginMutation.mutateAsync,
    loginError: loginMutation.error ? parseCognitoError(loginMutation.error) : null,
    isLoggingIn: loginMutation.isPending,

    signUpUser: signUpMutation.mutateAsync,
    signUpError: signUpMutation.error ? parseCognitoError(signUpMutation.error) : null,
    isSigningUp: signUpMutation.isPending,

    confirmSignUpUser: confirmSignUpMutation.mutateAsync,
    confirmSignUpError: confirmSignUpMutation.error ? parseCognitoError(confirmSignUpMutation.error) : null,
    isConfirmingSignUp: confirmSignUpMutation.isPending,

    resendCode: resendCodeMutation.mutateAsync,
    isResendingCode: resendCodeMutation.isPending,

    forgotPassword: forgotPasswordMutation.mutateAsync,
    forgotPasswordError: forgotPasswordMutation.error ? parseCognitoError(forgotPasswordMutation.error) : null,
    isForgotPassword: forgotPasswordMutation.isPending,

    confirmReset: confirmResetMutation.mutateAsync,
    confirmResetError: confirmResetMutation.error ? parseCognitoError(confirmResetMutation.error) : null,
    isConfirmingReset: confirmResetMutation.isPending,

    justVerified,
    clearJustVerified: useCallback(() => setJustVerified(false), []),
    clearErrors: useCallback(() => {
      resetSignUp();
      resetConfirmSignUp();
      resetLogin();
      resetResendCode();
      resetForgotPassword();
      resetConfirmReset();
    }, [resetSignUp, resetConfirmSignUp, resetLogin, resetResendCode, resetForgotPassword, resetConfirmReset]),
    cancelOtp,
    logout,
  };
});
