import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { cacheService } from './cacheService';
import { trackGoogleUserSignUp } from './firestoreService';

export function mapAuthErrorToBengali(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'সাইন-ইন পপআপটি বন্ধ করা হয়েছে। আবার চেষ্টা করুন।';
    case 'auth/popup-blocked':
      return 'ব্রাউজার পপআপ ব্লক করেছে। অনুগ্রহ করে পপআপ অনুমতি দিয়ে আবার চেষ্টা করুন।';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়। অনুগ্রহ করে যাচাই করে আবার চেষ্টা করুন।';
    case 'auth/email-already-in-use':
      return 'এই ইমেইল ঠিকানাটি দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট তৈরি করা হয়েছে।';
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

export async function signInWithGoogle(): Promise<User> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    try {
      await trackGoogleUserSignUp(result.user);
    } catch (trackErr) {
      console.warn('Google sign-up tracking warning:', trackErr);
    }
    return result.user;
  } catch (error) {
    throw new Error(mapAuthErrorToBengali(error));
  }
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  try {
    const result = await signInWithEmailAndPassword(auth, email.trim(), password);
    return result.user;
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

export async function requestPasswordReset(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (error) {
    throw new Error(mapAuthErrorToBengali(error));
  }
}

export async function logoutCurrentUser(): Promise<void> {
  const uid = auth.currentUser?.uid;
  cacheService.purgeUserScopedCache(uid);
  cacheService.purgeUserScopedCache();
  await signOut(auth);
}
