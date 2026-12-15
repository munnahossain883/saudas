import {
  AuthCredential,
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
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { cacheService } from './cacheService';
import { ensureRegisteredUserAccountDoc } from './firestoreService';

let pendingGoogleLinkCredential: AuthCredential | null = null;
let pendingGoogleLinkEmail: string | null = null;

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

export function mapAuthErrorToBengali(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'সাইন-ইন পপআপটি বন্ধ করা হয়েছে। আবার চেষ্টা করুন।';
    case 'auth/popup-blocked':
      return 'ব্রাউজার পপআপ ব্লক করেছে। রিডাইরেক্টের মাধ্যমে আবার চেষ্টা করুন অথবা পপআপ অনুমতি দিন।';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়। অনুগ্রহ করে যাচাই করে আবার চেষ্টা করুন।';
    case 'auth/email-already-in-use':
      return 'এই ইমেইল ঠিকানাটি দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট তৈরি করা হয়েছে। অনুগ্রহ করে লগইন করুন।';
    case 'auth/account-exists-with-different-credential':
      return 'এই ইমেইল দিয়ে পূর্বে ইমেইল ও পাসওয়ার্ড অ্যাকাউন্ট তৈরি করা হয়েছে। অনুগ্রহ করে ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করলে আপনার Google অ্যাকাউন্ট নিরাপদে সংযুক্ত হয়ে যাবে।';
    case 'auth/weak-password':
      return 'পাসওয়ার্ডটি অত্যন্ত দুর্বল। অন্তত ৬ অক্ষরের শক্তিশালী পাসওয়ার্ড দিন।';
    case 'auth/invalid-email':
      return 'অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা লিখুন।';
    case 'auth/operation-not-allowed':
      return 'এই লগইন পদ্ধতিটি বর্তমানে সক্রিয় নয়। অনুগ্রহ করে Google দিয়ে সাইন-ইন ব্যবহার করুন।';
    case 'auth/too-many-requests':
      return 'অতিরিক্ত চেষ্টার কারণে সাময়িকভাবে লগইন স্থগিত আছে। কিছুক্ষণ পর আবার চেষ্টা করুন।';
    case 'auth/network-request-failed':
      return 'ইন্টারনেট সংযোগ বিচ্ছিন্ন। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
    default:
      return error instanceof Error ? error.message : 'অথেনটিকেশন প্রক্রিয়ায় একটি ত্রুটি হয়েছে।';
  }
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
    const code = (error as { code?: string })?.code || '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw new Error(mapAuthErrorToBengali(error));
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
    throw new Error(mapAuthErrorToBengali(error));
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
      await sendEmailVerification(result.user);
    } catch {
      // Verification email best-effort
    }
    return result.user;
  } catch (error) {
    throw new Error(mapAuthErrorToBengali(error));
  }
}

export async function resendVerificationEmail(user?: User | null): Promise<void> {
  const target = user || auth.currentUser;
  if (!target) {
    throw new Error('ভেরিফিকেশন ইমেইল পাঠাতে প্রথমে লগইন করুন।');
  }
  try {
    await sendEmailVerification(target);
  } catch (error) {
    throw new Error(mapAuthErrorToBengali(error));
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (error) {
    throw new Error(mapAuthErrorToBengali(error));
  }
}

export async function logoutCurrentUser(): Promise<void> {
  clearPendingLinkCredential();
  const uid = auth.currentUser?.uid;
  cacheService.purgeUserScopedCache(uid);
  cacheService.purgeUserScopedCache();
  await signOut(auth);
}

