import {
  applyActionCode,
  AuthCredential,
  checkActionCode,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  getRedirectResult,
  linkWithCredential,
  OAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  User,
  verifyPasswordResetCode,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import {
  ActionCodeErrorKind,
  buildEmailVerificationActionCodeSettings,
  buildPasswordResetActionCodeSettings,
  classifyActionCodeError,
  extractAuthErrorCode,
  mapAuthErrorCodeToBengali,
} from '../utils/logic';
import { cacheService } from './cacheService';
import { ensureRegisteredUserAccountDoc } from './firestoreService';

let pendingGoogleLinkCredential: AuthCredential | null = null;
let pendingGoogleLinkEmail: string | null = null;

// Prevent React StrictMode double-mounts or rapid re-renders from double-firing single-use oobCode requests
const inFlightVerifyResetMap = new Map<string, Promise<string>>();
const inFlightApplyActionMap = new Map<string, Promise<void>>();
const completedEmailVerifyCodes = new Set<string>();

export class AuthServiceError extends Error {
  readonly code: string;
  readonly actionKind?: ActionCodeErrorKind;

  constructor(message: string, code = '', actionKind?: ActionCodeErrorKind) {
    super(message);
    this.name = 'AuthServiceError';
    this.code = code;
    this.actionKind = actionKind;
  }
}

export class AccountExistsWithDifferentCredentialError extends Error {
  readonly code = 'auth/account-exists-with-different-credential';
  readonly email: string;

  constructor(message: string, email: string) {
    super(message);
    this.name = 'AccountExistsWithDifferentCredentialError';
    this.email = email;
  }
}

export function getPendingLinkEmail(): string | null {
  return pendingGoogleLinkEmail;
}

export function clearPendingLinkCredential(): void {
  pendingGoogleLinkCredential = null;
  pendingGoogleLinkEmail = null;
}

export function setAuthActionLanguage(lang?: string | null): void {
  const safeLang = (lang || 'bn').trim() || 'bn';
  try {
    auth.languageCode = safeLang;
  } catch {
    // Ignore read-only environments
  }
}

export function mapAuthErrorToBengali(error: unknown): string {
  const code = extractAuthErrorCode(error);
  const fallback =
    error instanceof Error
      ? error.message
      : typeof (error as { message?: unknown })?.message === 'string'
      ? String((error as { message?: string }).message)
      : '';
  return mapAuthErrorCodeToBengali(code, fallback);
}

function toAuthServiceError(error: unknown): AuthServiceError {
  if (error instanceof AuthServiceError) return error;
  const code = extractAuthErrorCode(error);
  const message = mapAuthErrorToBengali(error);
  const actionKind = code ? classifyActionCodeError(code) : undefined;
  return new AuthServiceError(message, code, actionKind);
}

function getRuntimeOrigin(originOverride?: string): string {
  if (originOverride && originOverride.trim()) return originOverride.trim();
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'https://saudas.online';
}

function captureCollisionError(error: unknown): AccountExistsWithDifferentCredentialError | null {
  const authErr = error as {
    code?: string;
    customData?: { email?: string };
  };
  if (authErr?.code !== 'auth/account-exists-with-different-credential') {
    return null;
  }
  const cred = OAuthProvider.credentialFromError(error as never);
  const email = (authErr.customData?.email || '').trim();
  if (cred) {
    pendingGoogleLinkCredential = cred;
    pendingGoogleLinkEmail = email || null;
  }
  return new AccountExistsWithDifferentCredentialError(mapAuthErrorToBengali(error), email);
}

export async function signInWithGoogle(): Promise<User | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    clearPendingLinkCredential();
    ensureRegisteredUserAccountDoc(result.user).catch((err) => {
      console.warn('Google user account tracking warning:', err);
    });
    return result.user;
  } catch (error) {
    const collision = captureCollisionError(error);
    if (collision) {
      throw collision;
    }
    const code = extractAuthErrorCode(error);
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw toAuthServiceError(error);
  }
}

export async function completeGoogleRedirectSignIn(): Promise<{
  user: User | null;
  collisionError: AccountExistsWithDifferentCredentialError | null;
}> {
  try {
    const result = await getRedirectResult(auth);
    if (!result?.user) {
      return { user: null, collisionError: null };
    }
    clearPendingLinkCredential();
    await ensureRegisteredUserAccountDoc(result.user).catch((err) => {
      console.warn('Redirect sign-in user tracking warning:', err);
    });
    return { user: result.user, collisionError: null };
  } catch (error) {
    const collision = captureCollisionError(error);
    if (collision) {
      return { user: null, collisionError: collision };
    }
    console.warn('Google redirect result warning:', mapAuthErrorToBengali(error));
    return { user: null, collisionError: null };
  }
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<{ user: User; linkedGoogle: boolean; needsEmailVerificationForLink: boolean }> {
  try {
    const cleanEmail = email.trim();
    const result = await signInWithEmailAndPassword(auth, cleanEmail, password);
    let linkedGoogle = false;
    let needsEmailVerificationForLink = false;

    if (
      pendingGoogleLinkCredential &&
      (!pendingGoogleLinkEmail ||
        pendingGoogleLinkEmail.toLowerCase() === (result.user.email || cleanEmail).toLowerCase())
    ) {
      if (result.user.emailVerified === true) {
        try {
          await linkWithCredential(result.user, pendingGoogleLinkCredential);
          linkedGoogle = true;
        } catch (linkErr) {
          console.warn('Safe linkWithCredential warning:', linkErr);
        } finally {
          clearPendingLinkCredential();
        }
      } else {
        needsEmailVerificationForLink = true;
        clearPendingLinkCredential();
      }
    }

    ensureRegisteredUserAccountDoc(result.user).catch((err) => {
      console.warn('Email sign-in user tracking warning:', err);
    });

    return { user: result.user, linkedGoogle, needsEmailVerificationForLink };
  } catch (error) {
    throw toAuthServiceError(error);
  }
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<User> {
  try {
    const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (displayName.trim()) {
      await updateProfile(result.user, { displayName: displayName.trim() });
    }
    await ensureRegisteredUserAccountDoc(result.user).catch((err) => {
      console.warn('Email register user tracking warning:', err);
    });
    try {
      const actionSettings = buildEmailVerificationActionCodeSettings(getRuntimeOrigin());
      await sendEmailVerification(result.user, actionSettings);
    } catch (verifyErr) {
      const code = extractAuthErrorCode(verifyErr);
      if (code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri') {
        try {
          await sendEmailVerification(result.user);
        } catch {
          // Verification email best-effort
        }
      }
    }
    return result.user;
  } catch (error) {
    throw toAuthServiceError(error);
  }
}

export async function resendVerificationEmail(user?: User | null): Promise<void> {
  const target = user || auth.currentUser;
  if (!target) {
    throw new AuthServiceError(
      'ভেরিফিকেশন ইমেইল পাঠাতে প্রথমে লগইন করুন।',
      'auth/unauthenticated'
    );
  }
  const actionSettings = buildEmailVerificationActionCodeSettings(getRuntimeOrigin());
  try {
    await sendEmailVerification(target, actionSettings);
  } catch (error) {
    const code = extractAuthErrorCode(error);
    if (code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri') {
      try {
        await sendEmailVerification(target);
        return;
      } catch (fallbackErr) {
        throw toAuthServiceError(fallbackErr);
      }
    }
    throw toAuthServiceError(error);
  }
}

export async function requestPasswordReset(email: string, originOverride?: string): Promise<void> {
  const cleanEmail = email.trim();
  const actionSettings = buildPasswordResetActionCodeSettings(getRuntimeOrigin(originOverride));
  try {
    await sendPasswordResetEmail(auth, cleanEmail, actionSettings);
  } catch (error) {
    const code = extractAuthErrorCode(error);
    if (code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri') {
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        return;
      } catch (fallbackErr) {
        throw toAuthServiceError(fallbackErr);
      }
    }
    throw toAuthServiceError(error);
  }
}

export async function verifyPasswordResetActionCode(oobCode: string): Promise<string> {
  const cleanCode = oobCode.trim();
  if (!cleanCode) {
    throw new AuthServiceError(
      'পাসওয়ার্ড রিসেট কোডটি পাওয়া যায়নি বা অকার্যকর। অনুগ্রহ করে নতুন রিসেট লিংক সংগ্রহ করুন।',
      'auth/invalid-action-code',
      'used_or_invalid'
    );
  }

  const existing = inFlightVerifyResetMap.get(cleanCode);
  if (existing) {
    return existing;
  }

  const promise = verifyPasswordResetCode(auth, cleanCode)
    .catch((error) => {
      throw toAuthServiceError(error);
    })
    .finally(() => {
      inFlightVerifyResetMap.delete(cleanCode);
    });

  inFlightVerifyResetMap.set(cleanCode, promise);
  return promise;
}

export async function completePasswordResetWithCode(
  oobCode: string,
  newPassword: string
): Promise<void> {
  const cleanCode = oobCode.trim();
  if (!cleanCode) {
    throw new AuthServiceError(
      'পাসওয়ার্ড রিসেট কোডটি পাওয়া যায়নি বা অকার্যকর। অনুগ্রহ করে নতুন রিসেট লিংক সংগ্রহ করুন।',
      'auth/invalid-action-code',
      'used_or_invalid'
    );
  }
  try {
    await confirmPasswordReset(auth, cleanCode, newPassword);
    inFlightVerifyResetMap.delete(cleanCode);
  } catch (error) {
    throw toAuthServiceError(error);
  }
}

export async function applyEmailActionCode(oobCode: string): Promise<void> {
  const cleanCode = oobCode.trim();
  if (!cleanCode) {
    throw new AuthServiceError(
      'ভেরিফিকেশন কোডটি পাওয়া যায়নি বা অকার্যকর।',
      'auth/invalid-action-code',
      'used_or_invalid'
    );
  }

  if (completedEmailVerifyCodes.has(cleanCode)) {
    return;
  }

  const existing = inFlightApplyActionMap.get(cleanCode);
  if (existing) {
    return existing;
  }

  const promise = applyActionCode(auth, cleanCode)
    .then(() => {
      completedEmailVerifyCodes.add(cleanCode);
    })
    .catch((error) => {
      throw toAuthServiceError(error);
    })
    .finally(() => {
      inFlightApplyActionMap.delete(cleanCode);
    });

  inFlightApplyActionMap.set(cleanCode, promise);
  return promise;
}

export async function applyRecoverEmailActionCode(oobCode: string): Promise<string | null> {
  const cleanCode = oobCode.trim();
  if (!cleanCode) {
    throw new AuthServiceError(
      'ইমেইল পুনরুদ্ধার কোডটি পাওয়া যায়নি বা অকার্যকর।',
      'auth/invalid-action-code',
      'used_or_invalid'
    );
  }
  try {
    const info = await checkActionCode(auth, cleanCode);
    await applyActionCode(auth, cleanCode);
    return info.data.email || null;
  } catch (error) {
    throw toAuthServiceError(error);
  }
}

export async function logoutCurrentUser(): Promise<void> {
  clearPendingLinkCredential();
  const uid = auth.currentUser?.uid;
  cacheService.purgeUserScopedCache(uid);
  cacheService.purgeUserScopedCache();
  await signOut(auth);
}
