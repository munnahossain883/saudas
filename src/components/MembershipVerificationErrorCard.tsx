import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Lock,
  RefreshCw,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import { ResolvedMembershipState } from '../types';
import { isRetryableVerificationError } from '../utils/logic';

interface MembershipVerificationErrorCardProps {
  membershipState: ResolvedMembershipState;
  onRetry: () => void | Promise<void>;
  compact?: boolean;
}

export const MembershipVerificationErrorCard: React.FC<
  MembershipVerificationErrorCardProps
> = ({ membershipState, onRetry, compact = false }) => {
  const [retrying, setRetrying] = useState(false);

  if (!membershipState.verificationError) {
    return null;
  }

  const kind = membershipState.verificationErrorKind || 'general';
  const canRetry =
    membershipState.retryableVerificationError ?? isRetryableVerificationError(kind);

  const handleRetryClick = async () => {
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };

  let title = 'সদস্যপদ তথ্য যাচাই করা যায়নি';
  let helperHint = '';
  let Icon = ShieldAlert;
  let containerClass = 'bg-red-50 border-red-200 text-red-950';
  let iconClass = 'bg-red-100 text-red-700';

  if (kind === 'permission') {
    title = 'সদস্যপদ তথ্য যাচাই করা যায়নি (অনুমতি ত্রুটি)';
    helperHint =
      'আপনার অ্যাকাউন্টের বর্তমান অনুমতি দিয়ে এই রেকর্ডটি পড়া যায়নি। প্রয়োজনীয় অনুমতির জন্য অ্যাডমিনের সাথে যোগাযোগ করুন।';
    Icon = ShieldAlert;
    containerClass = 'bg-red-50 border-red-200 text-red-950';
    iconClass = 'bg-red-100 text-red-700';
  } else if (kind === 'auth' || kind === 'unauthenticated') {
    title = 'লগইন সেশন পুনঃযাচাই প্রয়োজন';
    helperHint = 'নিরাপত্তার স্বার্থে আপনার অ্যাকাউন্ট দিয়ে পুনরায় সাইন-ইন করুন।';
    Icon = Lock;
    containerClass = 'bg-amber-50 border-amber-200 text-amber-950';
    iconClass = 'bg-amber-100 text-amber-800';
  } else if (kind === 'missing_uid_mapping') {
    title = 'অ্যাকাউন্ট UID সংযোগ অসম্পূর্ণ';
    helperHint =
      'আপনার লগইন অ্যাকাউন্টটি সদস্য রেকর্ডের সাথে সম্পূর্ণভাবে যুক্ত নয়। অনুগ্রহ করে অ্যাডমিনকে জানান।';
    Icon = AlertTriangle;
    containerClass = 'bg-amber-50 border-amber-200 text-amber-950';
    iconClass = 'bg-amber-100 text-amber-800';
  } else if (kind === 'not_found') {
    title = 'সদস্য রেকর্ড পাওয়া যায়নি';
    helperHint =
      'আপনার অ্যাকাউন্টের সাথে যুক্ত সদস্য ডকুমেন্টটি ডাটাবেজে পাওয়া যায়নি। আবেদনের অবস্থা দেখুন বা অ্যাডমিনের সাথে যোগাযোগ করুন।';
    Icon = AlertCircle;
    containerClass = 'bg-slate-50 border-slate-300 text-slate-900';
    iconClass = 'bg-slate-200 text-slate-700';
  } else if (kind === 'network') {
    title = 'ইন্টারনেট সংযোগ বিচ্ছিন্ন রয়েছে';
    helperHint = 'সংযোগ স্বাভাবিক হলে নিচের বাটনে ক্লিক করে পুনরায় যাচাই করুন।';
    Icon = WifiOff;
    containerClass = 'bg-amber-50 border-amber-200 text-amber-950';
    iconClass = 'bg-amber-100 text-amber-800';
  } else if (kind === 'quota') {
    title = 'ডাটাবেজ রিড কোটা সীমা অতিক্রম করেছে';
    helperHint = 'দৈনিক কোটা রিসেট হওয়ার পর পুনরায় চেষ্টা করুন।';
    Icon = AlertCircle;
    containerClass = 'bg-amber-50 border-amber-200 text-amber-950';
    iconClass = 'bg-amber-100 text-amber-800';
  } else {
    title = 'সার্ভার থেকে সদস্যপদ যাচাইয়ে সাময়িক সমস্যা';
    helperHint = 'কিছুক্ষণ অপেক্ষা করে পুনরায় যাচাই করুন।';
    Icon = AlertCircle;
    containerClass = 'bg-red-50 border-red-200 text-red-950';
    iconClass = 'bg-red-100 text-red-700';
  }

  const actions = (
    <div className="flex flex-wrap items-center gap-2 shrink-0">
      {canRetry && (
        <button
          type="button"
          disabled={retrying}
          onClick={() => void handleRetryClick()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
          <span>{retrying ? 'যাচাই হচ্ছে...' : 'পুনরায় যাচাই করুন'}</span>
        </button>
      )}
      {(kind === 'auth' || kind === 'unauthenticated') && (
        <Link
          to="/login"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>পুনরায় লগইন করুন</span>
        </Link>
      )}
      {(kind === 'permission' || kind === 'missing_uid_mapping' || kind === 'not_found') && (
        <Link
          to="/contact"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
        >
          <span>অ্যাডমিনের সাথে যোগাযোগ করুন</span>
        </Link>
      )}
    </div>
  );

  if (compact) {
    return (
      <div
        role="alert"
        data-testid="membership-verification-error"
        data-error-kind={kind}
        className={`rounded-2xl p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${containerClass}`}
      >
        <div className="flex items-start gap-3">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconClass}`}>
            <Icon className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold">{title}</p>
            <p className="text-xs opacity-90">{membershipState.verificationError}</p>
            {helperHint && <p className="text-[11px] opacity-80">{helperHint}</p>}
          </div>
        </div>
        {actions}
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
      <div
        role="alert"
        data-testid="membership-verification-error"
        data-error-kind={kind}
        className={`bg-white border rounded-3xl p-8 text-center space-y-4 shadow-xs ${
          kind === 'permission' || kind === 'database_temporary' || kind === 'general'
            ? 'border-red-200'
            : 'border-amber-200'
        }`}
      >
        <div className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center ${iconClass}`}>
          <Icon className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">{title}</h1>
        <p className="text-sm text-slate-700 leading-relaxed">
          {membershipState.verificationError}
        </p>
        {helperHint && <p className="text-xs text-slate-500 leading-relaxed">{helperHint}</p>}
        <div className="flex flex-wrap justify-center gap-2.5 pt-1">{actions}</div>
      </div>
    </div>
  );
};
