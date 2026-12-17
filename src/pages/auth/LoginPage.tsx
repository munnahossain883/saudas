import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  UserPlus,
} from 'lucide-react';
import { OrgLogo } from '../../components/OrgLogo';
import { useApp } from '../../contexts/AppContext';
import {
  AccountExistsWithDifferentCredentialError,
  AuthServiceError,
  getPendingLinkEmail,
  signInWithEmail,
  signInWithGoogle,
} from '../../services/authService';

interface LoginLocationState {
  passwordResetSuccess?: boolean;
  prefillEmail?: string;
}

export const LoginPage: React.FC = () => {
  const {
    authReady,
    membershipLoading,
    firebaseUser,
    isAdmin,
    isApprovedMember,
    contactSettings,
    addToast,
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state as LoginLocationState | null) || null;
  const searchParams = new URLSearchParams(location.search);
  const passwordResetSuccess =
    Boolean(locationState?.passwordResetSuccess) ||
    searchParams.get('passwordReset') === 'success';

  const [email, setEmail] = useState(
    () =>
      getPendingLinkEmail() ||
      locationState?.prefillEmail ||
      searchParams.get('email') ||
      ''
  );
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [loadingEmail, setLoadingEmail] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorCode, setErrorCode] = useState('');

  useEffect(() => {
    if (!authReady || !firebaseUser || membershipLoading) return;
    if (isAdmin) {
      navigate('/admin', { replace: true });
    } else if (isApprovedMember) {
      navigate('/dashboard', { replace: true });
    } else {
      navigate('/application-status', { replace: true });
    }
  }, [authReady, membershipLoading, firebaseUser, isAdmin, isApprovedMember, navigate]);

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setErrorCode('');
    setLoadingGoogle(true);
    try {
      const user = await signInWithGoogle();
      if (!user) return;
      addToast({ type: 'success', title: 'Google সাইন-ইন সফল হয়েছে' });
    } catch (err) {
      if (err instanceof AccountExistsWithDifferentCredentialError && err.email) {
        setEmail(err.email);
      }
      const code = err instanceof AuthServiceError ? err.code : '';
      const msg = err instanceof Error ? err.message : 'Google সাইন-ইন ব্যর্থ হয়েছে।';
      setErrorCode(code);
      setErrorMsg(msg);
      addToast({ type: 'error', title: 'সাইন-ইন ব্যর্থ', message: msg });
    } finally {
      setLoadingGoogle(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setErrorCode('');
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা লিখুন।');
      return;
    }
    if (!password) {
      setErrorMsg('অনুগ্রহ করে আপনার পাসওয়ার্ড লিখুন।');
      return;
    }
    setLoadingEmail(true);
    try {
      const res = await signInWithEmail(trimmedEmail, password);
      if (res.linkedGoogle) {
        addToast({
          type: 'success',
          title: 'Google ও ইমেইল অ্যাকাউন্ট সংযুক্ত হয়েছে',
          message: 'এখন থেকে আপনি ইমেইল অথবা Google উভয় মাধ্যমেই লগইন করতে পারবেন।',
        });
      } else if (res.needsEmailVerificationForLink) {
        addToast({
          type: 'info',
          title: 'ইমেইল ভেরিফিকেশন প্রয়োজন',
          message: 'Google অ্যাকাউন্ট সংযুক্ত করার আগে অনুগ্রহ করে আপনার ইমেইল ভেরিফাই করুন।',
        });
      } else {
        addToast({ type: 'success', title: 'সফলভাবে সাইন-ইন সম্পন্ন হয়েছে' });
      }
    } catch (err) {
      const code = err instanceof AuthServiceError ? err.code : '';
      const msg = err instanceof Error ? err.message : 'ইমেইল সাইন-ইন ব্যর্থ হয়েছে।';
      setErrorCode(code);
      setErrorMsg(msg);
      addToast({ type: 'error', title: 'লগইন ত্রুটি', message: msg });
    } finally {
      setLoadingEmail(false);
    }
  };

  if (!authReady || (firebaseUser && membershipLoading)) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-3 shadow-xs">
          <div className="w-10 h-10 rounded-full border-3 border-emerald-600 border-t-transparent animate-spin mx-auto" />
          <h1 className="text-lg font-bold text-slate-900">সদস্যপদ তথ্য যাচাই করা হচ্ছে...</h1>
          <p className="text-xs sm:text-sm text-slate-600">
            অনুগ্রহ করে একটু অপেক্ষা করুন, আপনাকে সঠিক পোর্টালে নিয়ে যাওয়া হচ্ছে।
          </p>
        </div>
      </div>
    );
  }

  const isProviderDisabled = errorCode === 'auth/operation-not-allowed';

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-6 sm:py-12">
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 shadow-xs space-y-5 sm:space-y-6">
        <div className="text-center space-y-2.5">
          <OrgLogo
            logoUrl={contactSettings.logoUrl}
            logoUpdatedAt={contactSettings.logoUpdatedAt}
            alt="সাউদাস লোগো"
            className="w-14 h-14 rounded-2xl object-cover border border-emerald-100 bg-white shadow-xs mx-auto"
          />
          <h1 className="text-2xl font-bold text-slate-900">সাউদাস পোর্টালে লগইন করুন</h1>
          <p className="text-sm text-slate-600">
            সদস্য ড্যাশবোর্ড, মেসেঞ্জার, ডিজিটাল আইডি কার্ড ও প্রশাসনিক প্যানেল ব্যবহার করতে সাইন-ইন করুন।
          </p>
        </div>

        {passwordResetSuccess && !errorMsg && (
          <div
            role="status"
            data-testid="login-password-reset-banner"
            className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-900 font-medium flex items-start gap-2.5"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <span>
              পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে! অনুগ্রহ করে আপনার নতুন পাসওয়ার্ড দিয়ে লগইন করুন।
            </span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            data-testid="login-error-alert"
            className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium space-y-1.5 ${
              isProviderDisabled
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            <div className="flex items-start gap-2">
              <AlertTriangle
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  isProviderDisabled ? 'text-amber-700' : 'text-red-600'
                }`}
              />
              <span>{errorMsg}</span>
            </div>
            {isProviderDisabled && (
              <p className="text-xs text-amber-900 pl-6">
                অ্যাডমিন নির্দেশনা: Firebase Console &rarr; Authentication &rarr; Sign-in method &rarr; Email/Password সক্রিয় (Enable) করলে এই ফর্ম দিয়ে সরাসরি লগইন কাজ করবে।
              </p>
            )}
          </div>
        )}

        {/* Email & Password Form */}
        <form onSubmit={handleEmailSignIn} noValidate className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-bold text-slate-700 mb-1.5">
              ইমেইল ঠিকানা *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="example@email.com"
                className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="login-password" className="text-xs font-bold text-slate-700">
                পাসওয়ার্ড *
              </label>
              <Link
                to="/forgot-password"
                state={{ prefillEmail: email.trim() }}
                className="text-xs font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1 py-1"
              >
                <KeyRound className="w-3 h-3" />
                <span>পাসওয়ার্ড ভুলে গেছেন?</span>
              </Link>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="আপনার পাসওয়ার্ড লিখুন"
                className="w-full min-h-[44px] pl-10 pr-12 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loadingEmail || loadingGoogle}
            className="w-full min-h-[44px] py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition"
          >
            {loadingEmail ? (
              <>
                <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                <span>যাচাই করা হচ্ছে...</span>
              </>
            ) : (
              <>
                <span>লগইন করুন</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="relative flex items-center justify-center">
          <div className="border-t border-slate-200 w-full" />
          <span className="bg-white px-3 text-xs text-slate-400 font-medium shrink-0">অথবা</span>
          <div className="border-t border-slate-200 w-full" />
        </div>

        {/* Preserved Google Sign-In */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loadingGoogle || loadingEmail}
          className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2.5 cursor-pointer transition"
        >
          <LogIn className="w-4 h-4 text-emerald-400" />
          <span>{loadingGoogle ? 'Google সংযোগ হচ্ছে...' : 'Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন'}</span>
        </button>

        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <span className="text-slate-600">আপনি কি সাউদাস-এ নতুন?</span>
          <Link
            to="/register"
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 font-bold text-emerald-800 transition"
          >
            <UserPlus className="w-4 h-4" />
            <span>নতুন অ্যাকাউন্ট তৈরি করুন</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
