import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  BadgeCheck,
  Calendar,
  Download,
  Lock,
  Printer,
  ShieldAlert,
  ShieldCheck,
  UserCog,
} from 'lucide-react';
import { MemberAvatar } from '../../components/MemberAvatar';
import { MembershipVerificationErrorCard } from '../../components/MembershipVerificationErrorCard';
import {
  IdCardInitialAction,
  PrintableMemberCardModal,
} from '../../components/PrintableMemberCardModal';
import { useApp } from '../../contexts/AppContext';
import {
  canMemberAccessOwnIdCard,
  consentFilteredBloodGroup,
  formatBengaliDate,
  getStatusLabelBn,
} from '../../utils/logic';

export const MemberIdCardPage: React.FC = () => {
  const {
    authReady,
    membershipLoading,
    centralMembershipStatus,
    membershipState,
    retryMembershipVerification,
    firebaseUser,
    effectiveRole,
    isApprovedMember,
    currentMemberProfile,
    ownIdCard,
  } = useApp();

  const [showModal, setShowModal] = useState(false);
  const [cardAction, setCardAction] = useState<IdCardInitialAction>('preview');

  const openModalWithAction = (action: IdCardInitialAction) => {
    setCardAction(action);
    setShowModal(true);
  };

  if (!authReady || (firebaseUser && membershipLoading)) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-full border-3 border-emerald-600 border-t-transparent animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-700">সদস্যপদ ও আইডি কার্ড তথ্য যাচাই করা হচ্ছে...</p>
        </div>
      </div>
    );
  }

  // 1. Visitor / Not Signed In -> Strict Deny
  if (!firebaseUser) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div
          data-testid="id-card-access-denied"
          className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4"
        >
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 mx-auto flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">প্রবেশাধিকার সংরক্ষিত</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            সাউদাস ডিজিটাল সদস্য আইডি কার্ড একটি ব্যক্তিগত অফিসিয়াল নথি। এটি কেবল অনুমোদিত ও
            লগইনকৃত সদস্য নিজে দেখতে ও ডাউনলোড করতে পারবেন।
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link
              to="/"
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              হোমপেজ
            </Link>
            <Link
              to="/login"
              className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
            >
              সাইন ইন করুন
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (membershipState.verificationError) {
    return (
      <MembershipVerificationErrorCard
        membershipState={membershipState}
        onRetry={retryMembershipVerification}
      />
    );
  }

  // 2. Non-member / Pending / Rejected / Suspended / Banned / Expired -> Strict Deny
  if (!isApprovedMember || centralMembershipStatus !== 'approved_member') {
    const isUnapplied = centralMembershipStatus === 'registered_user';
    const isRestricted =
      centralMembershipStatus === 'suspended_member' ||
      centralMembershipStatus === 'banned_member' ||
      centralMembershipStatus === 'expired_member';
    const statusLabel = membershipState.statusLabelBn;
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div
          data-testid="id-card-access-denied"
          className="bg-white border border-amber-200 rounded-3xl p-8 text-center space-y-4"
        >
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 mx-auto flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">ডিজিটাল আইডি কার্ড অনুমোদিত নয়</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            আপনার সদস্যপদের বর্তমান অবস্থা:{' '}
            <strong className="text-amber-800">{statusLabel}</strong>। শুধুমাত্র অনুমোদিত ও সক্রিয়
            সদস্যরা নিজস্ব ডিজিটাল আইডি কার্ড দেখতে ও প্রিন্ট করতে পারেন।
          </p>
          {membershipState.statusReason && (
            <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2">
              কারণ: {membershipState.statusReason}
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              to="/dashboard"
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              ড্যাশবোর্ডে ফিরুন
            </Link>
            {isRestricted ? (
              <Link
                to="/contact"
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
              >
                সংস্থার সাথে যোগাযোগ করুন
              </Link>
            ) : isUnapplied ? (
              <Link
                to="/register"
                className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                সদস্যপদ আবেদন করুন
              </Link>
            ) : (
              <Link
                to="/application-status"
                className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                আবেদনের অবস্থা দেখুন
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 3. Approved Member Check against own issued active card
  const canAccess = canMemberAccessOwnIdCard({
    isSignedIn: true,
    viewerUid: firebaseUser.uid,
    memberStatus:
      currentMemberProfile?.status ||
      (centralMembershipStatus === 'approved_member' ? 'approved' : undefined),
    role: effectiveRole,
    card: ownIdCard,
  });

  if (!ownIdCard || !canAccess) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 mx-auto flex items-center justify-center">
            <Award className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">কার্ড এখনো ইস্যু বা সক্রিয় হয়নি</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            আপনার সদস্যপদ অনুমোদিত থাকলেও এখনো কোনো সক্রিয় ডিজিটাল আইডি কার্ড ইস্যু করা হয়নি অথবা
            আপনার পূর্ববর্তী কার্ডটি নিষ্ক্রিয় অবস্থায় আছে। অনুগ্রহ করে এডমিনের সাথে যোগাযোগ করুন।
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>ড্যাশবোর্ডে ফিরুন</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const consentedBlood = consentFilteredBloodGroup(
    ownIdCard.bloodGroup,
    ownIdCard.bloodGroupConsent
  );

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-emerald-700">ব্যক্তিগত অফিসিয়াল নথি</p>
          <h1 className="text-2xl font-bold text-slate-900">আমার ডিজিটাল আইডি কার্ড</h1>
        </div>
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>ড্যাশবোর্ডে ফিরুন</span>
        </Link>
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-6 border-b border-slate-100">
          <div className="flex items-center gap-4">
            <MemberAvatar
              src={ownIdCard.photo}
              thumbUrl={ownIdCard.photoThumbUrl}
              name={ownIdCard.fullName}
              version={ownIdCard.photoUpdatedAt}
              className="w-20 h-20 rounded-2xl object-cover border-2 border-emerald-600 bg-slate-100 shrink-0"
            />
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200">
                <BadgeCheck className="w-3.5 h-3.5" />
                সক্রিয় ডিজিটাল আইডি কার্ড
              </span>
              <h2 className="text-xl font-bold text-slate-900">{ownIdCard.fullName}</h2>
              <p className="text-xs text-slate-600">
                {ownIdCard.designation} • সদস্য আইডি:{' '}
                <strong className="font-mono text-emerald-800">{ownIdCard.memberIdCode}</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {ownIdCard.verificationToken && (
              <Link
                to={`/verify-card/${encodeURIComponent(ownIdCard.verificationToken)}`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs sm:text-sm font-bold whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>QR যাচাই পেজ দেখুন</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => openModalWithAction('preview')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              <Award className="w-4 h-4" />
              <span>আইডি কার্ড দেখুন (দুই পাশ)</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-1">
            <p className="text-slate-500 text-xs">কার্ড নম্বর</p>
            <p className="font-mono font-bold text-slate-900">{ownIdCard.cardNumber}</p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-1">
            <p className="text-slate-500 text-xs flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-emerald-700" />
              ইস্যু ও মেয়াদোত্তীর্ণের তারিখ
            </p>
            <p className="font-bold text-slate-900">
              {formatBengaliDate(ownIdCard.issueDate)} — {formatBengaliDate(ownIdCard.expiryDate)}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-1">
            <p className="text-slate-500 text-xs">কার্ডে রক্তের গ্রুপ প্রদর্শন সম্মতি</p>
            <p className="font-bold text-slate-900">
              {consentedBlood
                ? `সক্রিয় (${consentedBlood} কার্ডে প্রদর্শিত হচ্ছে)`
                : 'বন্ধ (কার্ডে রক্তের গ্রুপ গোপন রাখা হয়েছে)'}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-1">
            <p className="text-slate-500 text-xs flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              গোপনীয়তা সুরক্ষা
            </p>
            <p className="text-xs text-slate-700">
              আপনার কার্ডটি শুধুমাত্র আপনি ও নির্ধারিত এডমিন দেখতে পারবেন; এটি পাবলিক সাইটে কখনো প্রদর্শিত হয় না।
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Link
            to="/profile"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
          >
            <UserCog className="w-4 h-4 text-emerald-700" />
            <span>ছবি ও রক্তের গ্রুপ সম্মতি পরিবর্তন</span>
          </Link>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openModalWithAction('download-pdf')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-800 hover:bg-blue-900 text-white text-xs font-bold cursor-pointer"
            >
              <Download className="w-4 h-4 text-emerald-300" />
              <span>আইডি কার্ড ডাউনলোড (PDF)</span>
            </button>
            <button
              type="button"
              onClick={() => openModalWithAction('print-both')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>আইডি কার্ড প্রিন্ট করুন</span>
            </button>
          </div>
        </div>
      </div>

      {showModal && (
        <PrintableMemberCardModal
          card={ownIdCard}
          initialAction={cardAction}
          onClose={() => setShowModal(false)}
        />
      )}
    </div>
  );
};
