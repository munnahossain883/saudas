import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import {
  applyEmailActionCode,
  applyRecoverEmailActionCode,
  AuthServiceError,
  completePasswordResetWithCode,
  requestPasswordReset,
  setAuthActionLanguage,
  verifyPasswordResetActionCode,
} from '../../services/authService';
import {
  ActionCodeErrorKind,
  evaluatePasswordStrength,
  parseAuthActionParams,
  resolveSafeContinuePath,
} from '../../utils/logic';

type ResetPagePhase =
  | 'verifying'
  | 'missing_code'
  | 'ready'
  | 'success'
  | 'email_verified'
  | 'email_recovered'
  | 'invalid_link';

export const ResetPasswordPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { addToast } = useApp();

  const parsedParams = useMemo(
    () => parseAuthActionParams(location.search, location.hash),
    [location.search, location.hash]
  );

  const safeContinuePath = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://saudas.online';
    return resolveSafeContinuePath(parsedParams.continueUrl, origin);
  }, [parsedParams.continueUrl]);

  const [phase, setPhase] = useState<ResetPagePhase>('verifying');
  const [targetEmail, setTargetEmail] = useState('');
  const [invalidKind, setInvalidKind] = useState<ActionCodeErrorKind>('used_or_invalid');
  const [statusErrorMsg, setStatusErrorMsg] = useState('');

  // Reset password form states
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submittingReset, setSubmittingReset] = useState(false);
  const [formError, setFormError] = useState('');

  // Inline resend reset email form states (for expired/invalid/missing links)
  const [resendEmail, setResendEmail] = useState('');
  const [resendLoading, setResendLoading] = useState(false);
  const [resendSent, setResendSent] = useState(false);
  const [resendError, setResendError] = useState('');

  const strength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);
  const hasConfirmInput = confirmPassword.length > 0;
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  useEffect(() => {
    let active = true;

    const verifyAction = async () => {
      const { mode, oobCode, lang } = parsedParams;
      setAuthActionLanguage(lang || 'bn');

      if (!oobCode) {
        if (!active) return;
        setPhase('missing_code');
        setStatusErrorMsg(
          'পাসওয়ার্ড রিসেট বা ইমেইল যাচাই করার জন্য কোনো বৈধ অ্যাকশন কোড পাওয়া যায়নি। নিচে আপনার ইমেইল দিয়ে নতুন রিসেট লিংক সংগ্রহ করুন।'
        );
        return;
      }

      setPhase('verifying');
      setStatusErrorMsg('');

      if (mode === 'verifyEmail') {
        try {
          await applyEmailActionCode(oobCode);
          if (!active) return;
          setPhase('email_verified');
          addToast({
            type: 'success',
            title: 'ইমেইল ভেরিফাই সম্পন্ন হয়েছে',
          });
        } catch (err) {
          if (!active) return;
          const kind = err instanceof AuthServiceError && err.actionKind ? err.actionKind : 'used_or_invalid';
          setInvalidKind(kind);
          if (kind === 'expired') {
            setStatusErrorMsg(
              'এই ইমেইল ভেরিফিকেশন লিংকটির মেয়াদ শেষ হয়ে গেছে। অনুগ্রহ করে লগইন করে নতুন ভেরিফিকেশন ইমেইল পাঠান।'
            );
          } else if (kind === 'used_or_invalid') {
            setStatusErrorMsg(
              'এই ইমেইল ভেরিফিকেশন লিংকটি ইতোমধ্যেই ব্যবহৃত হয়েছে অথবা অকার্যকর হয়ে গেছে। ইমেইল যাচাই হয়ে থাকলে আপনি এখনই লগইন করতে পারেন।'
            );
          } else {
            setStatusErrorMsg(
              err instanceof Error
                ? err.message
                : 'ইমেইল ভেরিফিকেশন লিংকটির মেয়াদ শেষ হয়েছে অথবা ইতোমধ্যেই ব্যবহৃত হয়েছে।'
            );
          }
          setPhase('invalid_link');
        }
        return;
      }

      if (mode === 'recoverEmail') {
        try {
          const recoveredEmail = await applyRecoverEmailActionCode(oobCode);
          if (!active) return;
          if (recoveredEmail) {
            setTargetEmail(recoveredEmail);
          }
          setPhase('email_recovered');
          addToast({
            type: 'success',
            title: 'ইমেইল ঠিকানা পুনরুদ্ধার সম্পন্ন হয়েছে',
          });
        } catch (err) {
          if (!active) return;
          const kind = err instanceof AuthServiceError && err.actionKind ? err.actionKind : 'used_or_invalid';
          setInvalidKind(kind);
          if (kind === 'expired') {
            setStatusErrorMsg(
              'এই ইমেইল পুনরুদ্ধার লিংকটির মেয়াদ শেষ হয়ে গেছে। প্রয়োজনে অ্যাডমিন সহায়তার সাথে যোগাযোগ করুন।'
            );
          } else if (kind === 'used_or_invalid') {
            setStatusErrorMsg(
              'এই ইমেইল পুনরুদ্ধার লিংকটি ইতোমধ্যেই ব্যবহৃত হয়েছে অথবা অকার্যকর হয়ে গেছে।'
            );
          } else {
            setStatusErrorMsg(
              err instanceof Error
                ? err.message
                : 'ইমেইল পুনরুদ্ধার লিংকটির মেয়াদ শেষ হয়েছে অথবা ইতোমধ্যেই ব্যবহৃত হয়েছে।'
            );
          }
          setPhase('invalid_link');
        }
        return;
      }

      if (mode && mode !== 'resetPassword') {
        if (!active) return;
        setInvalidKind('used_or_invalid');
        setStatusErrorMsg(
          'অ্যাকশন লিংকটির ধরন সঠিক নয় অথবা লিংকটি ক্ষতিগ্রস্ত হয়েছে। অনুগ্রহ করে নিচ থেকে নতুন পাসওয়ার্ড রিসেট লিংক সংগ্রহ করুন।'
        );
        setPhase('invalid_link');
        return;
      }

      // Default / resetPassword mode
      try {
        const verifiedEmail = await verifyPasswordResetActionCode(oobCode);
        if (!active) return;
        setTargetEmail(verifiedEmail);
        setResendEmail(verifiedEmail);
        setPhase('ready');
      } catch (err) {
        if (!active) return;
        const kind = err instanceof AuthServiceError && err.actionKind ? err.actionKind : 'used_or_invalid';
        setInvalidKind(kind);
        setStatusErrorMsg(
          err instanceof Error
            ? err.message
            : 'পাসওয়ার্ড রিসেট লিংকটির মেয়াদ শেষ হয়েছে অথবা ইতোমধ্যেই ব্যবহৃত হয়েছে।'
        );
        setPhase('invalid_link');
      }
    };

    verifyAction();
    return () => {
      active = false;
    };
  }, [parsedParams, addToast]);

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingReset) return;
    setFormError('');

    if (!newPassword) {
      setFormError('অনুগ্রহ করে নতুন পাসওয়ার্ড লিখুন।');
      return;
    }
    if (newPassword.length < 6) {
      setFormError('পাসওয়ার্ডটি কমপক্ষে ৬ অক্ষরের হতে হবে।');
      return;
    }
    if (!confirmPassword) {
      setFormError('অনুগ্রহ করে পাসওয়ার্ড নিশ্চিত করার ঘরে আবার পাসওয়ার্ড লিখুন।');
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError('নতুন পাসওয়ার্ড ও নিশ্চিতকরণ পাসওয়ার্ড দুটি মিলছে না।');
      return;
    }

    setSubmittingReset(true);
    try {
      await completePasswordResetWithCode(parsedParams.oobCode, newPassword);
      setPhase('success');
      addToast({
        type: 'success',
        title: 'পাসওয়ার্ড পরিবর্তন সফল হয়েছে',
        message: 'এখন নতুন পাসওয়ার্ড দিয়ে লগইন করতে পারবেন।',
      });
    } catch (err) {
      if (err instanceof AuthServiceError && (err.actionKind === 'expired' || err.actionKind === 'used_or_invalid')) {
        setInvalidKind(err.actionKind);
        setStatusErrorMsg(err.message);
        setPhase('invalid_link');
      } else {
        const msg = err instanceof Error ? err.message : 'পাসওয়ার্ড পরিবর্তন করা যায়নি।';
        setFormError(msg);
      }
      addToast({
        type: 'error',
        title: 'পাসওয়ার্ড পরিবর্তন ব্যর্থ',
        message: err instanceof Error ? err.message : 'আবার চেষ্টা করুন।',
      });
    } finally {
      setSubmittingReset(false);
    }
  };

  const handleResendResetEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resendLoading) return;
    setResendError('');
    setResendSent(false);

    const cleanEmail = resendEmail.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setResendError('অনুগ্রহ করে আপনার সঠিক নিবন্ধিত ইমেইল ঠিকানা লিখুন।');
      return;
    }

    setResendLoading(true);
    try {
      await requestPasswordReset(cleanEmail);
      setResendSent(true);
      addToast({
        type: 'success',
        title: 'নতুন রিসেট ইমেইল পাঠানো হয়েছে',
        message: 'আপনার ইনবক্স বা স্প্যাম ফোল্ডার পরীক্ষা করুন।',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'নতুন রিসেট ইমেইল পাঠানো যায়নি।';
      setResendError(msg);
      addToast({
        type: 'error',
        title: 'ইমেইল পাঠানো যায়নি',
        message: msg,
      });
    } finally {
      setResendLoading(false);
    }
  };

  const handleGoToLogin = () => {
    const destination =
      safeContinuePath && safeContinuePath.startsWith('/login')
        ? safeContinuePath
        : '/login?passwordReset=success';
    navigate(destination, {
      replace: true,
      state: {
        passwordResetSuccess: true,
        prefillEmail: targetEmail || resendEmail.trim(),
      },
    });
  };

  const renderResendForm = () => (
    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 text-left">
      <div className="space-y-1">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <RefreshCw className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>নতুন পাসওয়ার্ড রিসেট ইমেইল পাঠান</span>
        </h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          সর্বশেষ রিসেট লিংকটি মেয়াদোত্তীর্ণ বা ব্যবহৃত হয়ে গেলে আপনার নিবন্ধিত ইমেইলে তাৎক্ষণিক নতুন লিংক পাঠান।
        </p>
      </div>

      {resendSent ? (
        <div
          role="status"
          data-testid="reset-resend-success"
          className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1.5"
        >
          <p className="font-bold flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>নতুন রিসেট লিংক পাঠানো হয়েছে!</span>
          </p>
          <p>
            <strong>{resendEmail.trim()}</strong> ঠিকানার ইনবক্স ও স্প্যাম ফোল্ডার পরীক্ষা করুন এবং শুধুমাত্র সর্বশেষ ইমেইলটির লিংক ব্যবহার করুন।
          </p>
        </div>
      ) : (
        <form onSubmit={handleResendResetEmail} noValidate className="space-y-3">
          {resendError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium"
            >
              {resendError}
            </div>
          )}
          <div>
            <label htmlFor="resend-reset-email" className="block text-xs font-bold text-slate-700 mb-1.5">
              নিবন্ধিত ইমেইল ঠিকানা *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="resend-reset-email"
                type="email"
                autoComplete="email"
                value={resendEmail}
                onChange={(e) => setResendEmail(e.target.value)}
                placeholder="example@email.com"
                className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={resendLoading}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition"
          >
            {resendLoading ? (
              <>
                <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                <span>পাঠানো হচ্ছে...</span>
              </>
            ) : (
              <>
                <Mail className="w-4 h-4" />
                <span>নতুন রিসেট ইমেইল পাঠান</span>
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 shadow-xs space-y-6">
        {phase === 'verifying' && (
          <div data-testid="reset-verifying" className="text-center py-6 space-y-3">
            <div className="w-10 h-10 rounded-full border-3 border-emerald-600 border-t-transparent animate-spin mx-auto" />
            <h1 className="text-lg font-bold text-slate-900">রিসেট লিংক যাচাই করা হচ্ছে...</h1>
            <p className="text-xs sm:text-sm text-slate-600">
              অনুগ্রহ করে একটু অপেক্ষা করুন, আপনার নিরাপত্তা কোড পরীক্ষা করা হচ্ছে।
            </p>
          </div>
        )}

        {phase === 'ready' && (
          <>
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 mx-auto flex items-center justify-center">
                <KeyRound className="w-6 h-6" />
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">নতুন পাসওয়ার্ড সেট করুন</h1>
              <p className="text-xs sm:text-sm text-slate-600">
                আপনার সাউদাস অ্যাকাউন্টের জন্য একটি নিরাপদ ও শক্তিশালী নতুন পাসওয়ার্ড লিখুন।
              </p>
              {targetEmail && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
                  <Mail className="w-3.5 h-3.5 text-emerald-700" />
                  <span className="break-all">{targetEmail}</span>
                </div>
              )}
            </div>

            {formError && (
              <div
                role="alert"
                data-testid="reset-form-error"
                className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700 font-medium flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleResetSubmit} noValidate className="space-y-4">
              {/* New Password */}
              <div>
                <label htmlFor="reset-new-password" className="block text-xs font-bold text-slate-700 mb-1.5">
                  নতুন পাসওয়ার্ড *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="reset-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="কমপক্ষে ৬ অক্ষরের নতুন পাসওয়ার্ড"
                    className="w-full min-h-[44px] pl-10 pr-12 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
                    aria-label={showNewPassword ? 'নতুন পাসওয়ার্ড লুকান' : 'নতুন পাসওয়ার্ড দেখুন'}
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Real-time Password Strength Indicator */}
                <div className="mt-2.5 space-y-1.5" data-testid="password-strength-meter">
                  <div className="grid grid-cols-4 gap-1.5">
                    {[1, 2, 3, 4].map((step) => (
                      <div
                        key={step}
                        className={`h-1.5 rounded-full transition-colors ${
                          strength.score >= step ? strength.barColorClass : 'bg-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                    <span className={`font-semibold ${strength.textColorClass}`}>{strength.labelBn}</span>
                    <span className="text-slate-500">ন্যূনতম ৬ অক্ষর</span>
                  </div>
                </div>
              </div>

              {/* Confirm Password */}
              <div>
                <label htmlFor="reset-confirm-password" className="block text-xs font-bold text-slate-700 mb-1.5">
                  পাসওয়ার্ড নিশ্চিত করুন *
                </label>
                <div className="relative">
                  <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="reset-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="নতুন পাসওয়ার্ডটি পুনরায় লিখুন"
                    className="w-full min-h-[44px] pl-10 pr-12 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
                    aria-label={showConfirmPassword ? 'নিশ্চিতকরণ পাসওয়ার্ড লুকান' : 'নিশ্চিতকরণ পাসওয়ার্ড দেখুন'}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Real-time Password Match Validation */}
                {hasConfirmInput && (
                  <p
                    className={`mt-1.5 text-xs font-semibold flex items-center gap-1 ${
                      passwordsMatch ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {passwordsMatch ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>দুটি পাসওয়ার্ড মিলেছে</span>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>পাসওয়ার্ড দুটি মিলছে না</span>
                      </>
                    )}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submittingReset}
                className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition"
              >
                {submittingReset ? (
                  <>
                    <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                    <span>পাসওয়ার্ড সংরক্ষণ হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <span>নতুন পাসওয়ার্ড সংরক্ষণ করুন</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </>
        )}

        {phase === 'success' && (
          <div data-testid="reset-success-screen" className="text-center space-y-4 py-2">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে!
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {targetEmail ? (
                <>
                  আপনার <strong className="text-slate-900">{targetEmail}</strong> অ্যাকাউন্টের পাসওয়ার্ড আপডেট করা হয়েছে। এখন নতুন পাসওয়ার্ড ব্যবহার করে সাউদাস পোর্টালে লগইন করুন।
                </>
              ) : (
                'আপনার অ্যাকাউন্টের পাসওয়ার্ড সফলভাবে আপডেট করা হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।'
              )}
            </p>
            <button
              type="button"
              onClick={handleGoToLogin}
              className="w-full min-h-[44px] py-3 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <span>লগইন পেজে যান</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {phase === 'email_verified' && (
          <div data-testid="email-verified-screen" className="text-center space-y-4 py-2">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              ইমেইল ভেরিফিকেশন সম্পন্ন হয়েছে!
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              আপনার ইমেইল ঠিকানা সফলভাবে যাচাই করা হয়েছে। এখন আপনার আবেদন অবস্থা বা পোর্টালে প্রবেশ করতে পারেন।
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                to={safeContinuePath || '/application-status?emailVerified=1'}
                className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
              >
                <span>আবেদনের অবস্থা দেখুন</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-bold inline-flex items-center justify-center gap-2"
              >
                <span>লগইন পেজে যান</span>
              </Link>
            </div>
          </div>
        )}

        {phase === 'email_recovered' && (
          <div data-testid="email-recovered-screen" className="text-center space-y-4 py-2">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              ইমেইল ঠিকানা পুনরুদ্ধার সম্পন্ন হয়েছে!
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {targetEmail ? (
                <>
                  আপনার পূর্বের ইমেইল ঠিকানা (<strong className="text-slate-900">{targetEmail}</strong>) নিরাপদে পুনরুদ্ধার করা হয়েছে। এখন আপনি আপনার অ্যাকাউন্টে লগইন করতে পারেন।
                </>
              ) : (
                'আপনার পূর্বের ইমেইল ঠিকানা সফলভাবে পুনরুদ্ধার করা হয়েছে। এখন আপনি অ্যাকাউন্টে লগইন করতে পারেন।'
              )}
            </p>
            <button
              type="button"
              onClick={handleGoToLogin}
              className="w-full min-h-[44px] py-3 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <span>লগইন পেজে যান</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {(phase === 'invalid_link' || phase === 'missing_code') && (
          <div data-testid="reset-invalid-screen" className="space-y-5">
            <div className="text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 mx-auto flex items-center justify-center">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                {phase === 'missing_code'
                  ? 'পাসওয়ার্ড রিসেট কোড পাওয়া যায়নি'
                  : invalidKind === 'provider_disabled'
                  ? 'ইমেইল ও পাসওয়ার্ড লগইন পদ্ধতি সক্রিয় নয়'
                  : invalidKind === 'disabled'
                  ? 'অ্যাকাউন্টটি সাময়িকভাবে নিষ্ক্রিয় রয়েছে'
                  : invalidKind === 'expired'
                  ? parsedParams.mode === 'verifyEmail'
                    ? 'ভেরিফিকেশন লিংকটির মেয়াদ শেষ হয়ে গেছে'
                    : 'রিসেট লিংকটির মেয়াদ শেষ হয়ে গেছে'
                  : parsedParams.mode === 'verifyEmail'
                  ? 'ভেরিফিকেশন লিংকটি ইতোমধ্যেই ব্যবহৃত বা অকার্যকর'
                  : 'রিসেট লিংকটি ইতোমধ্যেই ব্যবহৃত বা অকার্যকর'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {statusErrorMsg}
              </p>
              {phase === 'invalid_link' &&
                (invalidKind === 'expired' || invalidKind === 'used_or_invalid') && (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                    নিরাপত্তার জন্য প্রতিটি রিসেট লিংক একবার ব্যবহারের পর বা নির্দিষ্ট সময় পর অকার্যকর হয়ে যায় (কখনো কখনো ইমেইল অ্যাপের নিরাপত্তা স্ক্যানারও পুরোনো লিংক অকার্যকর করে)। নিচ থেকে নতুন ইমেইল পাঠিয়ে সর্বশেষ লিংকে ক্লিক করুন।
                  </p>
                )}
            </div>

            {renderResendForm()}

            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <Link
                to="/login"
                className="min-h-[44px] inline-flex items-center gap-1.5 font-bold text-slate-700 hover:text-emerald-700"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>লগইন পেজে ফিরে যান</span>
              </Link>
              <Link
                to="/forgot-password"
                className="min-h-[44px] inline-flex items-center gap-1.5 font-semibold text-emerald-700 hover:underline"
              >
                <span>ফরগট পাসওয়ার্ড পেজ</span>
              </Link>
            </div>
          </div>
        )}

        {(phase === 'ready' || phase === 'verifying') && (
          <div className="pt-3 border-t border-slate-100 text-center">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700 py-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>লগইন পেজে ফিরে যান</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};
