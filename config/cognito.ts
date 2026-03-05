import CryptoJS from 'crypto-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

const REGION = process.env.EXPO_PUBLIC_AWS_REGION || '';
const USER_POOL_ID = process.env.EXPO_PUBLIC_COGNITO_USER_POOL_ID || '';
const CLIENT_ID = process.env.EXPO_PUBLIC_COGNITO_APP_CLIENT_ID || '';
const ENDPOINT = `https://cognito-idp.${REGION}.amazonaws.com/`;

const SESSION_KEY = 'cognito_tokens';
const PENDING_USERNAME_KEY = 'cognito_pending_username';

console.log('[Cognito] Config loaded - Region:', REGION ? 'set' : 'missing', 'Pool:', USER_POOL_ID ? 'set' : 'missing', 'Client:', CLIENT_ID ? 'set' : 'missing');

interface CognitoTokens {
  idToken: string;
  accessToken: string;
  refreshToken: string;
  email: string;
  expiresAt: number;
}

interface CognitoAuthResult {
  IdToken: string;
  AccessToken: string;
  RefreshToken?: string;
  ExpiresIn: number;
}

async function cognitoRequest(action: string, body: Record<string, unknown>): Promise<unknown> {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Target': `AWSCognitoIdentityProviderService.${action}`,
    },
    body: JSON.stringify(body),
  });

  const data = await res.json();

  if (!res.ok) {
    const errType = data.__type || 'UnknownError';
    const errMsg = data.message || data.Message || 'Request failed';
    console.log('[Cognito] Error:', errType, errMsg);
    const error = new Error(errMsg);
    (error as any).code = errType;
    throw error;
  }

  return data;
}

function computeSecretHash(email: string): string | undefined {
  const clientSecret = process.env.EXPO_PUBLIC_COGNITO_CLIENT_SECRET;
  if (!clientSecret) return undefined;
  const message = email + CLIENT_ID;
  const hash = CryptoJS.HmacSHA256(message, clientSecret);
  return CryptoJS.enc.Base64.stringify(hash);
}

function buildAuthParams(email: string, extra?: Record<string, unknown>): Record<string, unknown> {
  const params: Record<string, unknown> = { ClientId: CLIENT_ID, ...extra };
  const secretHash = computeSecretHash(email);
  if (secretHash) {
    if (params.AuthParameters && typeof params.AuthParameters === 'object') {
      (params.AuthParameters as Record<string, string>).SECRET_HASH = secretHash;
    } else {
      params.SecretHash = secretHash;
    }
  }
  return params;
}

function generateUsername(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = 'user_';
  for (let i = 0; i < 16; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

export async function signUp(email: string, password: string): Promise<{ userConfirmed: boolean }> {
  const normalizedEmail = email.trim().toLowerCase();
  const username = generateUsername();
  console.log('[Cognito] SignUp:', normalizedEmail, 'with username:', username);

  const params = buildAuthParams(username, {
    Username: username,
    Password: password,
    UserAttributes: [
      { Name: 'email', Value: normalizedEmail },
      { Name: 'phone_number', Value: '+10000000000' },
    ],
  });

  const data = await cognitoRequest('SignUp', params) as { UserConfirmed: boolean };
  await AsyncStorage.setItem(PENDING_USERNAME_KEY, username);
  console.log('[Cognito] SignUp result, confirmed:', data.UserConfirmed, 'stored username:', username);
  return { userConfirmed: data.UserConfirmed };
}

export async function confirmSignUp(email: string, code: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  const storedUsername = await AsyncStorage.getItem(PENDING_USERNAME_KEY);
  const username = storedUsername || normalizedEmail;
  console.log('[Cognito] ConfirmSignUp:', normalizedEmail, 'using username:', username);

  const params = buildAuthParams(username, {
    Username: username,
    ConfirmationCode: code,
  });

  await cognitoRequest('ConfirmSignUp', params);
  await AsyncStorage.removeItem(PENDING_USERNAME_KEY);
  console.log('[Cognito] ConfirmSignUp success');
}

export async function resendConfirmationCode(email: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  const storedUsername = await AsyncStorage.getItem(PENDING_USERNAME_KEY);
  const username = storedUsername || normalizedEmail;
  console.log('[Cognito] ResendConfirmationCode:', normalizedEmail, 'using username:', username);

  const params = buildAuthParams(username, {
    Username: username,
  });

  await cognitoRequest('ResendConfirmationCode', params);
  console.log('[Cognito] ResendConfirmationCode success');
}

export async function signIn(email: string, password: string): Promise<CognitoTokens> {
  const normalizedEmail = email.trim().toLowerCase();
  console.log('[Cognito] SignIn:', normalizedEmail);

  const params = buildAuthParams(normalizedEmail, {
    AuthFlow: 'USER_PASSWORD_AUTH',
    AuthParameters: {
      USERNAME: normalizedEmail,
      PASSWORD: password,
    },
  });

  const data = await cognitoRequest('InitiateAuth', params) as { AuthenticationResult: CognitoAuthResult };

  if (!data.AuthenticationResult) {
    throw new Error('Authentication failed: No result received.');
  }

  const result = data.AuthenticationResult;
  const tokens: CognitoTokens = {
    idToken: result.IdToken,
    accessToken: result.AccessToken,
    refreshToken: result.RefreshToken || '',
    email: normalizedEmail,
    expiresAt: Date.now() + result.ExpiresIn * 1000,
  };

  await saveSession(tokens);
  console.log('[Cognito] SignIn success:', normalizedEmail);
  return tokens;
}

export async function forgotPassword(email: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  console.log('[Cognito] ForgotPassword:', normalizedEmail);

  const params = buildAuthParams(normalizedEmail, {
    Username: normalizedEmail,
  });

  await cognitoRequest('ForgotPassword', params);
  console.log('[Cognito] ForgotPassword code sent');
}

export async function confirmForgotPassword(email: string, code: string, newPassword: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  console.log('[Cognito] ConfirmForgotPassword:', normalizedEmail);

  const params = buildAuthParams(normalizedEmail, {
    Username: normalizedEmail,
    ConfirmationCode: code,
    Password: newPassword,
  });

  await cognitoRequest('ConfirmForgotPassword', params);
  console.log('[Cognito] ConfirmForgotPassword success');
}

export async function refreshSession(tokens: CognitoTokens): Promise<CognitoTokens> {
  console.log('[Cognito] Refreshing session for:', tokens.email);

  const params = buildAuthParams(tokens.email, {
    AuthFlow: 'REFRESH_TOKEN_AUTH',
    AuthParameters: {
      REFRESH_TOKEN: tokens.refreshToken,
    },
  });

  const data = await cognitoRequest('InitiateAuth', params) as { AuthenticationResult: CognitoAuthResult };

  if (!data.AuthenticationResult) {
    throw new Error('Token refresh failed.');
  }

  const result = data.AuthenticationResult;
  const newTokens: CognitoTokens = {
    idToken: result.IdToken,
    accessToken: result.AccessToken,
    refreshToken: result.RefreshToken || tokens.refreshToken,
    email: tokens.email,
    expiresAt: Date.now() + result.ExpiresIn * 1000,
  };

  await saveSession(newTokens);
  console.log('[Cognito] Session refreshed');
  return newTokens;
}

export async function signOut(): Promise<void> {
  console.log('[Cognito] SignOut');
  try {
    const tokens = await loadSession();
    if (tokens?.accessToken) {
      await cognitoRequest('GlobalSignOut', {
        AccessToken: tokens.accessToken,
      }).catch((e) => console.log('[Cognito] GlobalSignOut API error (ignored):', e));
    }
  } catch (e) {
    console.log('[Cognito] SignOut cleanup error (ignored):', e);
  }
  await AsyncStorage.removeItem(SESSION_KEY);
  console.log('[Cognito] Session cleared');
}

export async function saveSession(tokens: CognitoTokens): Promise<void> {
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(tokens));
}

export async function loadSession(): Promise<CognitoTokens | null> {
  try {
    const stored = await AsyncStorage.getItem(SESSION_KEY);
    if (!stored) return null;
    return JSON.parse(stored) as CognitoTokens;
  } catch {
    return null;
  }
}

export function parseCognitoError(err: unknown): string {
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message: string; code?: string }).message;
    const code = (err as { code?: string }).code || '';

    if (code === 'NotAuthorizedException' || msg.includes('Incorrect username or password')) return 'Incorrect email or password.';
    if (code === 'UserNotFoundException') return 'No account found with this email.';
    if (code === 'UsernameExistsException') return 'An account with this email already exists. Try signing in.';
    if (code === 'UserNotConfirmedException') return 'Please verify your email before signing in.';
    if (code === 'CodeMismatchException') return 'Invalid verification code. Please try again.';
    if (code === 'ExpiredCodeException') return 'Verification code has expired. Please request a new one.';
    if (code === 'LimitExceededException' || code === 'TooManyRequestsException') return 'Too many attempts. Please wait and try again.';
    if (code === 'InvalidPasswordException' || msg.includes('Password did not conform')) return 'Password does not meet requirements. Use at least 8 characters with uppercase, lowercase, numbers, and special characters.';
    if (code === 'InvalidParameterException') return msg;
    return msg;
  }
  if (err instanceof Error) return err.message;
  return 'An unexpected error occurred.';
}

export type { CognitoTokens };
