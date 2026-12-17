import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  FileSearch,
  LayoutDashboard,
  MailCheck,
  ShieldAlert,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { MembershipVerificationErrorCard } from '../../components/MembershipVerificationErrorCard';
import { useApp } from '../../contexts/AppContext';
import { resendVerificationEmail } from '../../services/authService';
import { formatBengaliDate, getStatusLabelBn } from '../../utils/logic';

export const ApplicationStatusPage: React.FC = () => {
  const {
    authReady,
    membershipLoading,
    centralMembershipStatus,
    membershipState,
    retryMembershipVerification,
    firebaseUser,
    memberApplications,
    currentMemberProfile,
    isApprovedMember,
    isAdmin,
    contactSettings,
    addToast,
  } = useApp();
  const location = useLocation();
  const emailVerifiedJustNow =
    new URLSearchParams(location.search).get('emailVerified') === '1';
  const [resendingVerification, setResendingVerification] = useState(false);

  if (!authReady || (firebaseUser && membershipLoading)) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-full border-3 border-emerald-600 border-t-transparent animate-spin mx-auto" />
          <h1 className="text-lg font-bold text-slate-900">সদস্যপদ ও আবেদনের তথ্য যাচাই হচ্ছে...</h1>
          <p className="text-xs sm:text-sm text-slate-600">
            অনুগ্রহ করে একটু অপেক্ষা করুন, সর্বশেষ অবস্থা লোড করা হচ্ছে।
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4">
          <Clock className="w-10 h-10 text-emerald-700 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900">আবেদনের অবস্থা দেখতে লগইন করুন</h1>
          <p className="text-sm text-slate-600">
            আপনার সদস্যপদ আবেদনের বর্তমান অবস্থা জানতে আপনার নিবন্ধিত অ্যাকাউন্ট দিয়ে লগইন করুন।
          </p>
          <Link
            to="/login"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-bold"
          >
            লগইন করুন
          </Link>
        </div>
      </div>
    );
  }

  const latestApp = membershipState.latestApplication || memberApplications[0] || null;
  const linkedMember = membershipState.linkedMember || currentMemberProfile;

  const handleResendVerification = async () => {
    setResendingVerification(true);
    try {
      await resendVerificationEmail(firebaseUser);
      addToast({
        type: 'success',
        title: 'ভেরিফিকেশন ইমেইল পাঠানো হয়েছে',
        message: 'আপনার ইমেইলের ইনবক্স বা স্প্যাম ফোল্ডার পরীক্ষা করুন।',
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'ইমেইল পাঠানো যায়নি',
        message: err instanceof Error ? err.message : 'কিছুক্ষণ পর আবার চেষ্টা করুন।',
      });
    } finally {
      setResendingVerification(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-bold text-emerald-700">সদস্যপদ যাচাই ট্র্যাকার</p>
            <h1 className="text-2xl font-bold text-slate-900">আপনার আবেদনের সর্বশেষ অবস্থা</h1>
          </div>
          {(isApprovedMember || isAdmin) && (
            <Link
              to={isAdmin ? '/admin' : '/dashboard'}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold shrink-0"
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>{isAdmin ? 'এডমিন প্যানেল' : 'সদস্য পোর্টাল'}</span>
            </Link>
          )}
        </div>

        {/* Email Verified confirmation banner */}
        {emailVerifiedJustNow && firebaseUser.emailVerified && (
          <div
            role="status"
            className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center gap-2.5 text-xs sm:text-sm text-emerald-900 font-semibold"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>আপনার ইমেইল সফলভাবে ভেরিফাই হয়েছে!</span>
          </div>
        )}

        {/* Email Verification Banner if not verified */}
        {firebaseUser.email && !firebaseUser.emailVerified && (
          <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-blue-950">
              <MailCheck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">ইমেইল ভেরিফিকেশন সম্পন্ন করুন ({firebaseUser.email})</p>
                <p className="text-blue-800 mt-0.5">
                  আপনার ইমেইলে পাঠানো ভেরিফিকেশন লিংকে ক্লিক করে অ্যাকাউন্টটি নিশ্চিত করুন।
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={resendingVerification}
              onClick={handleResendVerification}
              className="px-3.5 py-2 rounded-xl bg-blue-800 hover:bg-blue-900 disabled:opacity-60 text-white text-xs font-bold shrink-0 cursor-pointer"
            >
              {resendingVerification ? 'পাঠানো হচ্ছে...' : 'ভেরিফিকেশন লিংক পাঠান'}
            </button>
          </div>
        )}

        {membershipState.verificationError ? (
          <MembershipVerificationErrorCard
            membershipState={membershipState}
            onRetry={retryMembershipVerification}
            compact
          />
        ) : centralMembershipStatus === 'suspended_member' ||
          centralMembershipStatus === 'banned_member' ||
          centralMembershipStatus === 'expired_member' ? (
          <div
            className={`rounded-2xl p-5 border flex items-start gap-3.5 text-xs sm:text-sm ${
              centralMembershipStatus === 'banned_member'
                ? 'bg-red-50 border-red-200 text-red-900'
                : centralMembershipStatus === 'expired_member'
                ? 'bg-slate-100 border-slate-300 text-slate-900'
                : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            <ShieldAlert
              className={`w-6 h-6 shrink-0 mt-0.5 ${
                centralMembershipStatus === 'banned_member'
                  ? 'text-red-600'
                  : centralMembershipStatus === 'expired_member'
                  ? 'text-slate-700'
                  : 'text-amber-700'
              }`}
            />
            <div className="space-y-1.5">
              <h2 className="text-base font-bold">আপনার সদস্যপদ {membershipState.statusLabelBn}</h2>
              <p>
                আপনার অ্যাকাউন্টটি বর্তমানে{' '}
                <strong>{getStatusLabelBn(linkedMember?.status || 'suspended')}</strong> অবস্থায় রয়েছে।{' '}
                {centralMembershipStatus === 'expired_member'
                  ? 'সদস্যপদ নবায়নের জন্য সংস্থার কেন্দ্রীয় কার্যালয় বা হটলাইনে যোগাযোগ করুন।'
                  : 'বিস্তারিত জানতে সংস্থার কেন্দ্রীয় হটলাইনে যোগাযোগ করুন।'}
              </p>
              {membershipState.statusReason && (
                <p className="bg-white/80 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800">
                  <strong>কারণ:</strong> {membershipState.statusReason}
                </p>
              )}
              {contactSettings.hotlineNumber && (
                <p className="text-xs">
                  সংস্থা হটলাইন: <strong className="font-mono">{contactSettings.hotlineNumber}</strong>
                </p>
              )}
              <Link to="/contact" className="inline-block mt-1 font-bold underline">
                যোগাযোগ পেজে যান
              </Link>
            </div>
          </div>
        ) : centralMembershipStatus === 'approved_member' || isApprovedMember ? (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 flex items-start gap-3.5">
            <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-base font-bold text-emerald-950">অভিনন্দন! আপনার সদস্যপদ অনুমোদিত হয়েছে</h2>
              <p className="text-xs sm:text-sm text-emerald-800">
                সদস্য আইডি: <strong className="font-mono">{linkedMember?.memberIdCode || 'SAUDAS'}</strong> • পদবী:{' '}
                <strong>{linkedMember?.designation || 'সদস্য'}</strong>
              </p>
              <Link
                to="/dashboard"
                className="inline-block mt-2 text-xs font-bold text-emerald-700 underline"
              >
                ডিজিটাল আইডি কার্ড ও সদস্য পোর্টালে প্রবেশ করুন
              </Link>
            </div>
          </div>
        ) : centralMembershipStatus === 'registered_user' && !latestApp ? (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 text-center space-y-3">
            <UserPlus className="w-8 h-8 text-emerald-700 mx-auto" />
            <div className="space-y-1">
              <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 inline-block px-3 py-1 rounded-lg">
                সদস্যপদের অবস্থা: {membershipState.statusLabelBn} (নিবন্ধিত ব্যবহারকারী)
              </p>
              <h2 className="text-base font-bold text-slate-900">
                এখনো কোনো সদস্যপদ আবেদন জমা দেওয়া হয়নি
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600">
              আপনি সফলভাবে সাইন-ইন করেছেন, তবে শুধু সাইন-ইন করলে SAUDAS-এর সদস্যপদ পাওয়া যায় না। অনুমোদিত সদস্য হতে নিচের বাটন থেকে আবেদন ফরম পূরণ করুন।
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                সদস্যপদ আবেদন ফরম পূরণ করুন
              </Link>
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50"
              >
                ড্যাশবোর্ডে ফিরুন
              </Link>
            </div>
          </div>
        ) : !latestApp ? (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex items-start gap-3.5">
            <Clock className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900">
                বর্তমান অবস্থা: {membershipState.statusLabelBn}
              </h2>
              <p className="text-xs sm:text-sm text-slate-700">
                {centralMembershipStatus === 'rejected_member'
                  ? 'আপনার পূর্ববর্তী আবেদন অনুমোদিত হয়নি। চাইলে সঠিক তথ্য দিয়ে পুনরায় আবেদন করতে পারেন।'
                  : 'আপনার সদস্যপদ আবেদনটি বর্তমানে পর্যালোচনার অপেক্ষায় রয়েছে। অনুমোদন হলে এখানে দেখতে পাবেন।'}
              </p>
              {centralMembershipStatus === 'rejected_member' && (
                <Link
                  to="/register"
                  className="inline-block mt-2 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold"
                >
                  পুনরায় আবেদন করুন
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div
              className={`rounded-2xl p-5 border flex items-start gap-3.5 ${
                centralMembershipStatus === 'rejected_member' || latestApp.status === 'rejected'
                  ? 'bg-red-50 border-red-200'
                  : latestApp.status === 'under_review'
                  ? 'bg-blue-50 border-blue-200'
                  : 'bg-amber-50 border-amber-200'
              }`}
            >
              {centralMembershipStatus === 'rejected_member' || latestApp.status === 'rejected' ? (
                <XCircle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
              ) : latestApp.status === 'under_review' ? (
                <FileSearch className="w-6 h-6 text-blue-600 shrink-0 mt-0.5" />
              ) : (
                <Clock className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
              )}

              <div className="space-y-1 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900">
                    বর্তমান অবস্থা: {membershipState.statusLabelBn}
                  </h2>
                  <span className="text-xs font-mono text-slate-500">
                    জমার তারিখ: {formatBengaliDate(latestApp.createdAt)}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-700">
                  {centralMembershipStatus === 'pending_member' &&
                    latestApp.status === 'under_review' &&
                    'সদস্য অনুমোদন এডমিন আপনার তথ্য যাচাই করছেন। অনুমোদন হলে নোটিফিকেশন পাবেন।'}
                  {centralMembershipStatus === 'pending_member' &&
                    latestApp.status !== 'under_review' &&
                    'আপনার সদস্যপদের আবেদন সফলভাবে জমা হয়েছে। অ্যাডমিন অনুমোদনের জন্য অপেক্ষা করুন।'}
                  {(centralMembershipStatus === 'rejected_member' || latestApp.status === 'rejected') &&
                    'দুঃখিত, আপনার আবেদনটি অনুমোদিত হয়নি। নিচে পর্যালোচকের মন্তব্য দেখুন।'}
                </p>
                {latestApp.reviewNotes && (
                  <p className="text-xs bg-white/80 border border-slate-200 rounded-xl p-3 mt-2 text-slate-800">
                    <strong>পর্যালোচনা মন্তব্য:</strong> {latestApp.reviewNotes}
                  </p>
                )}
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block">আবেদনকারীর নাম</span>
                <strong className="text-slate-900">{latestApp.fullName}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">রক্তের গ্রুপ ও পেশা</span>
                <strong className="text-slate-900">
                  {latestApp.bloodGroup} • {latestApp.profession}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">এলাকা / ঠিকানা</span>
                <strong className="text-slate-900">{latestApp.address || latestApp.area}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">আবেদনকৃত পদবী</span>
                <strong className="text-slate-900">
                  {latestApp.requestedDesignation || 'সাধারণ সদস্য'}
                </strong>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
