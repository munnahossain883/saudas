import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound, Mail, RefreshCw } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { requestPasswordReset } from '../../services/authService';

interface ForgotLocationState {
  prefillEmail?: string;
}

export const ForgotPasswordPage: React.FC = () => {
  const { addToast } = useApp();
  const location = useLocation();
  const locationState = (location.state as ForgotLocationState | null) || null;
  const searchEmail = new URLSearchParams(location.search).get('email') || '';

  const [email, setEmail] = useState(
    () => locationState?.prefillEmail || searchEmail || ''
  );
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const sendReset = async (targetEmail: string) => {
    setErrorMsg('');
    const cleanEmail = targetEmail.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('অনুগ্রহ করে একটি সঠিক নিবন্ধিত ইমেইল ঠিকানা লিখুন।');
      return;
    }
    setLoading(true);
    try {
      await requestPasswordReset(cleanEmail);
      setSent(true);
      addToast({
        type: 'success',
        title: 'রিসেট লিংক পাঠানো হয়েছে',
        message: 'আপনার ইমেইলের ইনবক্স বা স্প্যাম ফোল্ডার পরীক্ষা করুন।',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'রিসেট ইমেইল পাঠানো যায়নি।';
      setErrorMsg(msg);
      addToast({
        type: 'error',
        title: 'ত্রুটি হয়েছে',
        message: msg,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    await sendReset(email);
  };

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-10 sm:py-12">
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 shadow-xs space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 mx-auto flex items-center justify-center">
            <KeyRound className="w-6 h-6" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">পাসওয়ার্ড পুনরুদ্ধার</h1>
          <p className="text-xs sm:text-sm text-slate-600">
            আপনার নিবন্ধিত ইমেইল ঠিকানা লিখুন। পাসওয়ার্ড পরিবর্তনের জন্য একটি নিরাপদ রিসেট লিংক পাঠানো হবে।
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            data-testid="forgot-password-error"
            className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700 font-medium flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {sent ? (
          <div
            role="status"
            data-testid="forgot-password-sent"
            className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 text-center space-y-3.5"
          >
            <CheckCircle2 className="w-8 h-8 text-emerald-700 mx-auto" />
            <p className="text-sm font-bold text-emerald-950">
              পাসওয়ার্ড রিসেট ইমেইল পাঠানো হয়েছে!
            </p>
            <p className="text-xs text-emerald-900 leading-relaxed">
              <strong className="break-all">{email.trim()}</strong> ঠিকানায় পাঠানো সর্বশেষ ইমেইলটির ইনবক্স বা স্প্যাম ফোল্ডার পরীক্ষা করে নতুন পাসওয়ার্ড সেট করুন।
            </p>
            <p className="text-xs text-emerald-800 bg-white/80 border border-emerald-200 rounded-xl p-2.5">
              সতর্কতা: লিংকটি একবারই ব্যবহারযোগ্য। ইমেইল না পেলে নিচ থেকে পুনরায় পাঠাতে পারেন।
            </p>
            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                disabled={loading}
                onClick={() => sendReset(email)}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-white hover:bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>{loading ? 'পুনরায় পাঠানো হচ্ছে...' : 'পুনরায় রিসেট ইমেইল পাঠান'}</span>
              </button>
              <Link
                to="/login"
                state={{ prefillEmail: email.trim() }}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 text-xs font-bold text-emerald-800 hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>লগইন পেজে ফিরে যান</span>
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="reset-email" className="block text-xs font-bold text-slate-700 mb-1.5">
                নিবন্ধিত ইমেইল ঠিকানা *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reset-email"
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

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  <span>পাঠানো হচ্ছে...</span>
                </>
              ) : (
                <span>রিসেট লিংক পাঠান</span>
              )}
            </button>
          </form>
        )}

        <div className="pt-3 border-t border-slate-100 text-center">
          <Link
            to="/login"
            className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700 px-3"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>সাইন-ইন পেজে ফিরুন</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
