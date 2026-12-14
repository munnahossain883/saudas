import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, KeyRound, Mail } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { requestPasswordReset } from '../../services/authService';

export const ForgotPasswordPage: React.FC = () => {
  const { addToast } = useApp();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    try {
      await requestPasswordReset(email);
      setSent(true);
      addToast({
        type: 'success',
        title: 'রিসেট লিংক পাঠানো হয়েছে',
        message: 'আপনার ইমেইলের ইনবক্স বা স্প্যাম ফোল্ডার পরীক্ষা করুন।',
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'ত্রুটি হয়েছে',
        message: err instanceof Error ? err.message : 'রিসেট ইমেইল পাঠানো যায়নি।',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 mx-auto flex items-center justify-center">
            <KeyRound className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">পাসওয়ার্ড পুনরুদ্ধার</h1>
          <p className="text-xs sm:text-sm text-slate-600">
            আপনার নিবন্ধিত ইমেইল ঠিকানা লিখুন। পাসওয়ার্ড পরিবর্তনের জন্য একটি নিরাপদ লিংক পাঠানো হবে।
          </p>
        </div>

        {sent ? (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 text-center space-y-3">
            <CheckCircle2 className="w-8 h-8 text-emerald-700 mx-auto" />
            <p className="text-sm font-bold text-emerald-900">
              পাসওয়ার্ড রিসেট ইমেইল পাঠানো হয়েছে!
            </p>
            <p className="text-xs text-emerald-800">
              <strong>{email}</strong> ঠিকানায় পাঠানো নির্দেশনা অনুসরণ করে নতুন পাসওয়ার্ড সেট করুন।
            </p>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline pt-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>লগইন পেজে ফিরে যান</span>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="reset-email" className="block text-xs font-bold text-slate-700 mb-1.5">
                নিবন্ধিত ইমেইল ঠিকানা
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="example@email.com"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-bold cursor-pointer transition"
            >
              {loading ? 'পাঠানো হচ্ছে...' : 'রিসেট লিংক পাঠান'}
            </button>
          </form>
        )}

        <div className="pt-3 border-t border-slate-100 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>সাইন-ইন পেজে ফিরুন</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
