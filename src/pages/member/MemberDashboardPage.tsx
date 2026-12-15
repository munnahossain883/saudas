import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BadgeCheck,
  Bell,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Download,
  Droplet,
  Eye,
  FileText,
  HandHeart,
  Heart,
  KeyRound,
  Lock,
  LogOut,
  MailCheck,
  MessageSquare,
  Printer,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  UserCog,
  X,
  XCircle,
} from 'lucide-react';
import { GratitudeCardModal } from '../../components/GratitudeCardModal';
import { MemberAvatar } from '../../components/MemberAvatar';
import { MembershipVerificationErrorCard } from '../../components/MembershipVerificationErrorCard';
import { ModuleErrorAlert } from '../../components/ModuleErrorAlert';
import { MyApplicationsSection } from '../../components/MyApplicationsSection';
import {
  IdCardInitialAction,
  PrintableMemberCardModal,
} from '../../components/PrintableMemberCardModal';
import { useApp } from '../../contexts/AppContext';
import {
  logoutCurrentUser,
  requestPasswordReset,
  resendVerificationEmail,
} from '../../services/authService';
import { updateBloodRequestStatusDoc } from '../../services/firestoreService';
import { BloodRequest, DonationRecord } from '../../types';
import {
  buildBloodRequestIdCode,
  canMemberAccessOwnIdCard,
  consentFilteredBloodGroup,
  filterMemberBloodRequests,
  formatBengaliDate,
  formatTaka,
  getStatusLabelBn,
  MemberBloodRequestFilterTab,
  toBengaliNumber,
} from '../../utils/logic';

export const MemberDashboardPage: React.FC = () => {
  const {
    authReady,
    membershipLoading,
    centralMembershipStatus,
    membershipState,
    retryMembershipVerification,
    firebaseUser,
    currentMemberProfile,
    effectiveRole,
    effectiveRoleNameBn,
    ownUidMemberLink,
    isAdmin,
    isApprovedMember,
    ownIdCard,
    donations,
    assistanceApplications,
    bloodRequests,
    unreadNotificationsCount,
    contactSettings,
    addToast,
  } = useApp();

  const [showIdCard, setShowIdCard] = useState(false);
  const [cardInitialAction, setCardInitialAction] = useState<IdCardInitialAction>('preview');
  const [selectedGratitude, setSelectedGratitude] = useState<DonationRecord | null>(null);
  const [bloodTab, setBloodTab] = useState<MemberBloodRequestFilterTab>('all');
  const [selectedBloodReq, setSelectedBloodReq] = useState<BloodRequest | null>(null);
  const [cancelConfirmReq, setCancelConfirmReq] = useState<BloodRequest | null>(null);
  const [updatingBloodReqId, setUpdatingBloodReqId] = useState<string | null>(null);
  const [sendingReset, setSendingReset] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);

  const openIdCardWithAction = (action: IdCardInitialAction) => {
    setCardInitialAction(action);
    setShowIdCard(true);
  };

  const myDonations = useMemo(() => {
    if (!firebaseUser) return [];
    return donations.filter((d) => d.donorUid === firebaseUser.uid);
  }, [donations, firebaseUser]);

  const myAssistance = useMemo(() => {
    if (!firebaseUser) return [];
    return assistanceApplications.filter((a) => a.applicantUid === firebaseUser.uid);
  }, [assistanceApplications, firebaseUser]);

  const myAllBloodRequests = useMemo(
    () => filterMemberBloodRequests(bloodRequests, firebaseUser?.uid, 'all'),
    [bloodRequests, firebaseUser?.uid]
  );

  const filteredBloodRequests = useMemo(
    () => filterMemberBloodRequests(bloodRequests, firebaseUser?.uid, bloodTab),
    [bloodRequests, firebaseUser?.uid, bloodTab]
  );

  const latestBloodReq = myAllBloodRequests[0] || null;

  if (!authReady || (firebaseUser && membershipLoading)) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-full border-3 border-emerald-600 border-t-transparent animate-spin mx-auto" />
          <h1 className="text-lg font-bold text-slate-900">সদস্য পোর্টালের তথ্য যাচাই হচ্ছে...</h1>
          <p className="text-xs sm:text-sm text-slate-600">
            অনুগ্রহ করে একটু অপেক্ষা করুন, আপনার সদস্যপদ ও প্রোফাইল তথ্য লোড করা হচ্ছে।
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4">
          <ShieldCheck className="w-10 h-10 text-emerald-700 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900">সদস্য পোর্টালে প্রবেশ করতে সাইন-ইন করুন</h1>
          <p className="text-sm text-slate-600">
            আপনার প্রোফাইল, ডিজিটাল আইডি কার্ড, নোটিফিকেশন এবং ব্যক্তিগত সেবা ব্যবহার করতে সাইন-ইন প্রয়োজন।
          </p>
          <Link
            to="/login"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-bold"
          >
            সাইন ইন করুন
          </Link>
        </div>
      </div>
    );
  }

  const handleLogout = async () => {
    await logoutCurrentUser();
    addToast({ type: 'info', title: 'সফলভাবে সাইন আউট হয়েছে' });
  };

  const handleMemberBloodStatusChange = async (
    req: BloodRequest,
    nextStatus: 'cancelled' | 'fulfilled',
    note: string
  ) => {
    setUpdatingBloodReqId(req.id);
    try {
      await updateBloodRequestStatusDoc(req.id, nextStatus, {
        previousHistory: req.statusHistory,
        updatedByUid: firebaseUser.uid,
        updatedByName: currentMemberProfile?.name || firebaseUser.displayName || 'আবেদনকারী',
        note,
      });
      addToast({
        type: nextStatus === 'cancelled' ? 'info' : 'success',
        title:
          nextStatus === 'cancelled'
            ? 'রক্তের আবেদন বাতিল করা হয়েছে'
            : 'রক্তের আবেদন সম্পন্ন হিসেবে চিহ্নিত হয়েছে',
      });
      setCancelConfirmReq(null);
      if (selectedBloodReq?.id === req.id) {
        setSelectedBloodReq(null);
      }
    } catch (err) {
      addToast({
        type: 'error',
        title: 'রক্তের আবেদন আপডেট করা যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setUpdatingBloodReqId(null);
    }
  };

  const handleSendPasswordReset = async () => {
    if (!firebaseUser.email) return;
    setSendingReset(true);
    try {
      await requestPasswordReset(firebaseUser.email);
      addToast({
        type: 'success',
        title: 'পাসওয়ার্ড রিসেট ইমেইল পাঠানো হয়েছে',
        message: `${firebaseUser.email} ঠিকানায় আপনার ইনবক্স/স্প্যাম ফোল্ডার দেখুন।`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'ইমেইল পাঠানো যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setSendingReset(false);
    }
  };

  const handleResendVerification = async () => {
    setResendingVerification(true);
    try {
      await resendVerificationEmail(firebaseUser);
      addToast({
        type: 'success',
        title: 'ভেরিফিকেশন ইমেইল পাঠানো হয়েছে',
        message: 'আপনার ইমেইলের ইনবক্স বা স্প্যাম ফোল্ডার যাচাই করে লিংকে ক্লিক করুন।',
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'ভেরিফিকেশন ইমেইল পাঠানো যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setResendingVerification(false);
    }
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const isUnappliedRegisteredUser = centralMembershipStatus === 'registered_user';
  const canApplyNow =
    centralMembershipStatus === 'registered_user' || centralMembershipStatus === 'rejected_member';
  const resolvedStatusLabel = membershipState.statusLabelBn;

  const canAccessOwnCard = canMemberAccessOwnIdCard({
    isSignedIn: true,
    viewerUid: firebaseUser.uid,
    memberStatus:
      centralMembershipStatus === 'approved_member'
        ? 'approved'
        : currentMemberProfile?.status,
    role: effectiveRole,
    card: ownIdCard,
  });

  const bloodTabItems: { key: MemberBloodRequestFilterTab; label: string; count: number }[] = [
    { key: 'all', label: 'সব আবেদন', count: myAllBloodRequests.length },
    {
      key: 'pending',
      label: 'অপেক্ষমাণ',
      count: filterMemberBloodRequests(bloodRequests, firebaseUser.uid, 'pending').length,
    },
    {
      key: 'approved',
      label: 'অনুমোদিত',
      count: filterMemberBloodRequests(bloodRequests, firebaseUser.uid, 'approved').length,
    },
    {
      key: 'completed',
      label: 'সম্পন্ন',
      count: filterMemberBloodRequests(bloodRequests, firebaseUser.uid, 'completed').length,
    },
    {
      key: 'cancelled',
      label: 'বাতিল',
      count: filterMemberBloodRequests(bloodRequests, firebaseUser.uid, 'cancelled').length,
    },
  ];

  const getBloodStatusBadgeClass = (status: BloodRequest['status']) => {
    if (status === 'approved' || status === 'searching_donor' || status === 'donor_found') {
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    }
    if (status === 'completed' || status === 'fulfilled') {
      return 'bg-blue-100 text-blue-800 border-blue-200';
    }
    if (status === 'rejected' || status === 'cancelled' || status === 'expired') {
      return 'bg-red-100 text-red-700 border-red-200';
    }
    return 'bg-amber-100 text-amber-800 border-amber-200';
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Member Identity Banner */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-center gap-4 sm:gap-5">
          <MemberAvatar
            src={currentMemberProfile?.photo}
            thumbUrl={currentMemberProfile?.photoThumbUrl}
            name={currentMemberProfile?.name || 'সদস্য'}
            version={currentMemberProfile?.photoUpdatedAt}
            className="w-20 h-20 rounded-2xl object-cover border-2 border-emerald-200 bg-slate-100 shrink-0"
          />
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2.5 py-0.5 rounded-md text-xs font-bold border ${
                  centralMembershipStatus === 'approved_member'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : centralMembershipStatus === 'suspended_member'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : centralMembershipStatus === 'banned_member'
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : centralMembershipStatus === 'expired_member'
                    ? 'bg-slate-100 text-slate-800 border-slate-300'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}
              >
                {effectiveRoleNameBn}
              </span>
              {currentMemberProfile?.memberIdCode && (
                <span className="text-xs font-mono text-slate-500">
                  {currentMemberProfile.memberIdCode}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 truncate">
              {currentMemberProfile?.name}
            </h1>
            <p className="text-sm text-slate-600">
              {currentMemberProfile?.designation} • রক্তের গ্রুপ:{' '}
              <strong className="text-red-700">{currentMemberProfile?.bloodGroup}</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canAccessOwnCard && ownIdCard && (
            <button
              type="button"
              onClick={() => openIdCardWithAction('preview')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold cursor-pointer transition"
            >
              <Award className="w-4 h-4" />
              <span>ডিজিটাল আইডি কার্ড</span>
            </button>
          )}
          <Link
            to="/profile"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold transition"
          >
            <UserCog className="w-4 h-4 text-emerald-700" />
            <span>প্রোফাইল সম্পাদনা</span>
          </Link>
          {isAdmin && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold transition"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>এডমিন প্যানেল</span>
            </Link>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-red-200 hover:bg-red-50 text-red-700 text-xs sm:text-sm font-bold cursor-pointer transition"
          >
            <LogOut className="w-4 h-4" />
            <span>লগআউট</span>
          </button>
        </div>
      </div>

      {/* Email Verification Alert Banner for Unverified Email/Password Users */}
      {firebaseUser.email &&
        !firebaseUser.emailVerified &&
        firebaseUser.providerData.some((p) => p.providerId === 'password') && (
          <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-blue-950">
              <MailCheck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">ইমেইল ভেরিফিকেশন সম্পন্ন করুন ({firebaseUser.email})</p>
                <p className="text-blue-800 mt-0.5">
                  অ্যাকাউন্টের নিরাপত্তা নিশ্চিত করতে আপনার ইমেইলে পাঠানো ভেরিফিকেশন লিংকে ক্লিক করুন।
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={resendingVerification}
              onClick={handleResendVerification}
              className="px-3.5 py-2 rounded-xl bg-blue-800 hover:bg-blue-900 disabled:opacity-60 text-white text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer transition"
            >
              {resendingVerification ? 'পাঠানো হচ্ছে...' : 'ভেরিফিকেশন ইমেইল পুনরায় পাঠান'}
            </button>
          </div>
        )}

      {/* 7-Item Essential Member Navigation Strip */}
      <nav
        aria-label="সদস্য পোর্টাল নেভিগেশন"
        className="bg-white border border-slate-200 rounded-2xl p-2.5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2"
      >
        <Link
          to="/profile"
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl hover:bg-emerald-50 text-slate-800 text-xs font-bold border border-transparent hover:border-emerald-200 transition text-center"
        >
          <UserCog className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>আমার প্রোফাইল</span>
        </Link>
        <Link
          to="/id-card"
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl hover:bg-emerald-50 text-slate-800 text-xs font-bold border border-transparent hover:border-emerald-200 transition text-center"
        >
          <Award className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>আমার ডিজিটাল আইডি কার্ড</span>
          {!isApprovedMember && <Lock className="w-3 h-3 text-amber-600 shrink-0" />}
        </Link>
        <button
          type="button"
          onClick={() => scrollToSection('my-applications')}
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl hover:bg-emerald-50 text-slate-800 text-xs font-bold border border-transparent hover:border-emerald-200 transition cursor-pointer text-center"
        >
          <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>আমার আবেদনসমূহ</span>
        </button>
        <Link
          to="/submit-blood-request"
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl hover:bg-red-50 text-slate-800 text-xs font-bold border border-transparent hover:border-red-200 transition text-center"
        >
          <Droplet className="w-4 h-4 text-red-600 shrink-0" />
          <span>নতুন রক্তের আবেদন</span>
        </Link>
        <Link
          to="/messenger"
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl hover:bg-emerald-50 text-slate-800 text-xs font-bold border border-transparent hover:border-emerald-200 transition text-center"
        >
          <MessageSquare className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>সদস্যদের মেসেঞ্জার</span>
          {!isApprovedMember && <Lock className="w-3 h-3 text-amber-600 shrink-0" />}
        </Link>
        <Link
          to="/notifications"
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl hover:bg-amber-50 text-slate-800 text-xs font-bold border border-transparent hover:border-amber-200 transition text-center"
        >
          <Bell className="w-4 h-4 text-amber-600 shrink-0" />
          <span>বিজ্ঞপ্তি</span>
          {unreadNotificationsCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold tabular-nums">
              {toBengaliNumber(unreadNotificationsCount)}
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={() => scrollToSection('account-settings')}
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl hover:bg-slate-100 text-slate-800 text-xs font-bold border border-transparent hover:border-slate-300 transition cursor-pointer text-center col-span-2 sm:col-span-1"
        >
          <KeyRound className="w-4 h-4 text-slate-700 shrink-0" />
          <span>অ্যাকাউন্ট সেটিংস</span>
        </button>
      </nav>

      {/* Dedicated Private "My Digital ID Card" Section */}
      <section
        data-testid="my-digital-id-card-section"
        className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">আমার ডিজিটাল আইডি কার্ড</h2>
              <p className="text-xs text-slate-500">
                ব্যক্তিগত অফিসিয়াল সদস্য পরিচয়পত্র (গোপনীয়তা-সুরক্ষিত)
              </p>
            </div>
          </div>

          {canAccessOwnCard && (
            <Link
              to="/id-card"
              className="text-xs font-bold text-emerald-700 hover:underline"
            >
              পূর্ণ পেজে দেখুন →
            </Link>
          )}
        </div>

        <ModuleErrorAlert moduleKey="member_id_cards" title="আইডি কার্ড তথ্য লোড সমস্যা" compact />

        {canAccessOwnCard && ownIdCard ? (
          <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 text-xs sm:text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-700 text-white text-[11px] font-bold">
                  <BadgeCheck className="w-3.5 h-3.5" />
                  সক্রিয় ও বৈধ
                </span>
                <span className="font-mono font-bold text-slate-800">{ownIdCard.cardNumber}</span>
              </div>
              <p className="text-slate-700">
                ইস্যু: {formatBengaliDate(ownIdCard.issueDate)} • মেয়াদ:{' '}
                {formatBengaliDate(ownIdCard.expiryDate)} • রক্তের গ্রুপ প্রদর্শন:{' '}
                <strong>
                  {consentFilteredBloodGroup(ownIdCard.bloodGroup, ownIdCard.bloodGroupConsent) ||
                    'লুকানো (সম্মতি বন্ধ)'}
                </strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openIdCardWithAction('preview')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                <Award className="w-3.5 h-3.5" />
                <span>আইডি কার্ড দেখুন</span>
              </button>
              <button
                type="button"
                onClick={() => openIdCardWithAction('download-pdf')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-800 hover:bg-blue-900 text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-300" />
                <span>আইডি কার্ড ডাউনলোড করুন</span>
              </button>
              <button
                type="button"
                onClick={() => openIdCardWithAction('print-both')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-emerald-700" />
                <span>আইডি কার্ড প্রিন্ট করুন</span>
              </button>
            </div>
          </div>
        ) : !isApprovedMember || centralMembershipStatus !== 'approved_member' ? (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
            <div className="flex items-start gap-3">
              <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  ডিজিটাল আইডি কার্ড বর্তমানে সংরক্ষিত ({resolvedStatusLabel})
                </p>
                <p className="mt-0.5">
                  {isUnappliedRegisteredUser
                    ? 'আপনি বর্তমানে নিবন্ধিত ব্যবহারকারী (সদস্য নন)। সদস্যপদের আবেদন অনুমোদিত হওয়ার পরই ব্যক্তিগত ডিজিটাল আইডি কার্ড ইস্যু করা হয়।'
                    : 'শুধুমাত্র অনুমোদিত সক্রিয় সদস্যরা নিজেদের ডিজিটাল আইডি কার্ড দেখতে ও প্রিন্ট করতে পারেন। স্থগিত বা অপেক্ষমাণ অবস্থায় কার্ড সক্রিয় থাকে না।'}
                </p>
              </div>
            </div>
            {canApplyNow && (
              <Link
                to="/register"
                className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shrink-0 self-start sm:self-center"
              >
                সদস্যপদ আবেদন করুন
              </Link>
            )}
          </div>
        ) : (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs text-slate-600">
            আপনার সদস্যপদ অনুমোদিত হয়েছে, তবে এডমিন প্যানেল থেকে এখনো সক্রিয় ডিজিটাল আইডি কার্ড ইস্যু করা হয়নি।
          </div>
        )}
      </section>

      {/* Membership Verification Section (Error State OR Verified Single-Source-of-Truth Card) */}
      {membershipState.verificationError ? (
        <MembershipVerificationErrorCard
          membershipState={membershipState}
          onRetry={retryMembershipVerification}
          compact
        />
      ) : !isApprovedMember ? (
        <div
          data-testid="member-status-banner"
          className={`rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border ${
            centralMembershipStatus === 'banned_member' || centralMembershipStatus === 'rejected_member'
              ? 'bg-red-50 border-red-200'
              : centralMembershipStatus === 'expired_member'
              ? 'bg-slate-100 border-slate-300'
              : isUnappliedRegisteredUser
              ? 'bg-emerald-50/70 border-emerald-200'
              : 'bg-amber-50 border-amber-200'
          }`}
        >
          <div className="flex items-start gap-3">
            {centralMembershipStatus === 'banned_member' ||
            centralMembershipStatus === 'suspended_member' ||
            centralMembershipStatus === 'expired_member' ? (
              <ShieldAlert
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  centralMembershipStatus === 'banned_member'
                    ? 'text-red-600'
                    : centralMembershipStatus === 'expired_member'
                    ? 'text-slate-700'
                    : 'text-amber-700'
                }`}
              />
            ) : (
              <Clock
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  isUnappliedRegisteredUser ? 'text-emerald-700' : 'text-amber-700'
                }`}
              />
            )}
            <div className="space-y-1">
              <p
                className={`text-sm font-bold ${
                  centralMembershipStatus === 'banned_member' || centralMembershipStatus === 'rejected_member'
                    ? 'text-red-950'
                    : centralMembershipStatus === 'expired_member'
                    ? 'text-slate-900'
                    : isUnappliedRegisteredUser
                    ? 'text-emerald-950'
                    : 'text-amber-950'
                }`}
              >
                {isUnappliedRegisteredUser
                  ? 'অ্যাকাউন্ট অবস্থা: নিবন্ধিত ব্যবহারকারী (সদস্য নন)'
                  : `সদস্যপদ অবস্থা: ${resolvedStatusLabel}`}
              </p>
              <p
                className={`text-xs ${
                  centralMembershipStatus === 'banned_member' || centralMembershipStatus === 'rejected_member'
                    ? 'text-red-900'
                    : centralMembershipStatus === 'expired_member'
                    ? 'text-slate-700'
                    : isUnappliedRegisteredUser
                    ? 'text-emerald-900'
                    : 'text-amber-900'
                }`}
              >
                {isUnappliedRegisteredUser
                  ? 'আপনি Google অ্যাকাউন্ট দিয়ে সফলভাবে সাইন-ইন করেছেন। ডিজিটাল আইডি কার্ড, সদস্য মেসেঞ্জার ও সদস্য-সংরক্ষিত সেবা পেতে অনুগ্রহ করে সদস্যপদের আবেদন ফরম পূরণ করুন।'
                  : centralMembershipStatus === 'suspended_member'
                  ? 'প্রশাসনিক সিদ্ধান্তে আপনার সদস্যপদ সাময়িকভাবে স্থগিত রয়েছে। বিস্তারিত জানতে সংস্থার সাথে যোগাযোগ করুন।'
                  : centralMembershipStatus === 'banned_member'
                  ? 'প্রশাসনিক সিদ্ধান্তে আপনার সদস্যপদ স্থায়ীভাবে বাতিল বা নিষিদ্ধ করা হয়েছে।'
                  : centralMembershipStatus === 'expired_member'
                  ? 'আপনার সদস্যপদের নির্ধারিত মেয়াদ উত্তীর্ণ হয়েছে। নবায়ন করতে সংস্থার প্রশাসনের সাথে যোগাযোগ করুন।'
                  : centralMembershipStatus === 'rejected_member'
                  ? 'আপনার সদস্যপদের আবেদনটি অনুমোদিত হয়নি। সঠিক তথ্য দিয়ে পুনরায় আবেদন করতে পারবেন।'
                  : 'আপনার সদস্যপদের আবেদন বর্তমানে পর্যালোচনার অপেক্ষায় রয়েছে। অনুমোদন সম্পন্ন হলে সকল সদস্য সুবিধা চালু হবে।'}
              </p>
              {membershipState.statusReason && (
                <p className="text-xs font-semibold text-slate-800 bg-white/80 border border-slate-200 rounded-xl px-3 py-1.5 inline-block">
                  কারণ: {membershipState.statusReason}
                </p>
              )}
              {(centralMembershipStatus === 'suspended_member' ||
                centralMembershipStatus === 'banned_member' ||
                centralMembershipStatus === 'expired_member') &&
                contactSettings.hotlineNumber && (
                  <p className="text-xs text-slate-700">
                    সংস্থা হটলাইন: <strong className="font-mono">{contactSettings.hotlineNumber}</strong>
                  </p>
                )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canApplyNow && (
              <Link
                to="/register"
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                সদস্যপদ আবেদন করুন
              </Link>
            )}
            {(centralMembershipStatus === 'suspended_member' ||
              centralMembershipStatus === 'banned_member' ||
              centralMembershipStatus === 'expired_member') && (
              <Link
                to="/contact"
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
              >
                যোগাযোগ করুন
              </Link>
            )}
            <Link
              to="/application-status"
              className={`px-4 py-2 rounded-xl bg-white border text-xs font-bold ${
                isUnappliedRegisteredUser
                  ? 'border-emerald-300 text-emerald-900'
                  : 'border-amber-300 text-amber-900'
              }`}
            >
              আবেদনের অবস্থা দেখুন
            </Link>
          </div>
        </div>
      ) : null}

      {!membershipState.verificationError &&
        (isApprovedMember || Boolean(membershipState.linkedMember)) && (
          <section
            data-testid="membership-verification-section"
            className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    isApprovedMember
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900">
                    সদস্যপদ যাচাইকরণ ও অ্যাকাউন্ট সিঙ্ক অবস্থা
                  </h2>
                  <p className="text-xs text-slate-500">
                    Admin প্যানেল, ডিজিটাল আইডি কার্ড এবং সদস্য প্রোফাইলের একক যাচাইকৃত তথ্য
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold border ${
                  isApprovedMember
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isApprovedMember ? 'যাচাইকৃত ও সক্রিয়' : resolvedStatusLabel}</span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1">
                <span className="text-[11px] font-semibold text-slate-500">সদস্য আইডি (Member ID)</span>
                <p className="font-mono font-bold text-slate-900">
                  {currentMemberProfile?.memberIdCode || membershipState.linkedMember?.memberIdCode || '—'}
                </p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1">
                <span className="text-[11px] font-semibold text-slate-500">সদস্যপদ স্ট্যাটাস</span>
                <p
                  className={`font-bold ${
                    isApprovedMember ? 'text-emerald-800' : 'text-amber-800'
                  }`}
                >
                  {resolvedStatusLabel}
                </p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1">
                <span className="text-[11px] font-semibold text-slate-500">Firebase UID সংযোগ</span>
                <p
                  className={`font-bold ${
                    membershipState.isMissingUidMapping || membershipState.hasUidConflict
                      ? 'text-amber-800'
                      : 'text-emerald-800'
                  }`}
                >
                  {membershipState.hasUidConflict
                    ? 'একাধিক UID সংযোগ (যাচাই প্রয়োজন)'
                    : membershipState.isMissingUidMapping
                    ? 'UID ম্যাপিং আংশিক (অ্যাডমিন সিঙ্ক প্রয়োজন)'
                    : ownUidMemberLink || membershipState.linkedMember?.uid
                    ? 'সঠিক UID সংযুক্ত'
                    : 'যাচাইকৃত অ্যাকাউন্ট'}
                </p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1">
                <span className="text-[11px] font-semibold text-slate-500">ডিজিটাল আইডি কার্ড সিঙ্ক</span>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-slate-900">
                    {ownIdCard && canAccessOwnCard
                      ? `সক্রিয় (${ownIdCard.cardNumber})`
                      : isApprovedMember
                      ? 'ইস্যু অপেক্ষমাণ'
                      : resolvedStatusLabel}
                  </p>
                  {ownIdCard?.verificationToken && canAccessOwnCard && (
                    <Link
                      to={`/verify-card/${encodeURIComponent(ownIdCard.verificationToken)}`}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline shrink-0"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>QR যাচাই</span>
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

      {/* Unified My Applications Section ("আমার আবেদনসমূহ") */}
      <MyApplicationsSection />

      {/* Quick Action Portal Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        <Link
          to="/messenger"
          className="bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-5 flex items-start gap-4 transition"
        >
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">কমিউনিটি মেসেঞ্জার</h2>
            <p className="text-xs text-slate-600 mt-1">
              সদস্যদের সাথে রিয়েল-টাইম আলোচনা ও জরুরি সমন্বয় (অনুমোদিত সদস্যদের জন্য)।
            </p>
          </div>
        </Link>

        <Link
          to="/notifications"
          className="bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-5 flex items-start gap-4 transition"
        >
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 relative">
            <Bell className="w-5 h-5" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {toBengaliNumber(unreadNotificationsCount)}
              </span>
            )}
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">নোটিফিকেশন কেন্দ্র</h2>
            <p className="text-xs text-slate-600 mt-1">
              রক্তের জরুরি বার্তা, ইভেন্ট ও প্রশাসনিক বিজ্ঞপ্তি দেখুন।
            </p>
          </div>
        </Link>

        <Link
          to="/submit-blood-request"
          className="bg-white border border-slate-200 hover:border-red-300 rounded-2xl p-5 flex items-start gap-4 transition"
        >
          <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
            <Droplet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">রক্তের অনুরোধ জমা দিন</h2>
            <p className="text-xs text-slate-600 mt-1">
              জরুরি রোগীর জন্য রক্তের আবেদন জমা দিন ও সমন্বয়কের অনুমোদন নিন।
            </p>
          </div>
        </Link>

        <Link
          to="/propose-event"
          className="bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-5 flex items-start gap-4 transition"
        >
          <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <CalendarPlus className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">নতুন ইভেন্ট প্রস্তাব করুন</h2>
            <p className="text-xs text-slate-600 mt-1">
              এলাকাভিত্তিক মানবিক কর্মসূচি বা স্বাস্থ্য ক্যাম্পের প্রস্তাব পাঠান।
            </p>
          </div>
        </Link>

        <Link
          to="/assistance"
          className="bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-5 flex items-start gap-4 transition"
        >
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <HandHeart className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">মানবিক সহায়তার আবেদন</h2>
            <p className="text-xs text-slate-600 mt-1">
              চিকিৎসা, শিক্ষা বা জরুরি ত্রাণ সহায়তার জন্য গোপনীয় আবেদন ও অবস্থা ট্র্যাকিং।
            </p>
          </div>
        </Link>

        <Link
          to="/donate"
          className="bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-5 flex items-start gap-4 transition"
        >
          <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <Heart className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">তহবিলে অনুদান দিন</h2>
            <p className="text-xs text-slate-600 mt-1">
              মানবিক কল্যাণ তহবিলে অনুদান জমা দিন ও যাচাইকৃত সনদপত্র সংগ্রহ করুন।
            </p>
          </div>
        </Link>
      </section>

      {/* My Blood Requests Live Tracking & History Section */}
      <section
        id="my-blood-requests"
        className="bg-white border border-slate-200 rounded-3xl p-6 space-y-5 scroll-mt-20"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <Droplet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">আমার রক্তের আবেদন ও লাইভ ট্র্যাকিং</h2>
              <p className="text-xs text-slate-500">
                জমাকৃত জরুরি রক্তের আবেদনের বর্তমান অবস্থা, প্রশাসকের মন্তব্য ও ইতিহাস দেখুন।
              </p>
            </div>
          </div>

          <Link
            to="/submit-blood-request"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold shrink-0 transition"
          >
            <Droplet className="w-3.5 h-3.5" />
            <span>নতুন রক্তের আবেদন</span>
          </Link>
        </div>

        <ModuleErrorAlert moduleKey="blood_requests" title="রক্তের আবেদন লোড সমস্যা" compact />

        {/* Highlight Live Tracking Card */}
        {latestBloodReq && (
          <div className="rounded-2xl border border-red-200 bg-red-50/40 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-red-700 text-white text-xs font-bold">
                  {latestBloodReq.bloodGroup}
                </span>
                <span className="font-mono text-xs font-bold text-slate-700 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                  {latestBloodReq.requestIdCode ||
                    buildBloodRequestIdCode(latestBloodReq.postedAt, latestBloodReq.id.slice(-6).toUpperCase())}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${getBloodStatusBadgeClass(
                    latestBloodReq.status
                  )}`}
                >
                  {getStatusLabelBn(latestBloodReq.status)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBloodReq(latestBloodReq)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-emerald-700" />
                <span>বিস্তারিত ও টাইমলাইন</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-700">
              <p>
                রোগী: <strong>{latestBloodReq.patientName}</strong> ({toBengaliNumber(latestBloodReq.unitsNeeded)} ব্যাগ)
              </p>
              <p>হাসপাতাল: {latestBloodReq.hospital}</p>
              <p>প্রয়োজনের তারিখ: {formatBengaliDate(latestBloodReq.neededDate)}</p>
            </div>

            {latestBloodReq.adminRemarks && (
              <p className="text-xs bg-white border border-emerald-200 text-emerald-950 rounded-xl px-3 py-2">
                <strong>সমন্বয়কের মন্তব্য:</strong> {latestBloodReq.adminRemarks}
              </p>
            )}
          </div>
        )}

        {/* Filter Tabs */}
        <div className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-sm font-bold text-slate-800">পূর্ববর্তী রক্তের আবেদন</h3>
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="রক্তের আবেদনের ধাপ ফিল্টার">
              {bloodTabItems.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={bloodTab === tab.key}
                  onClick={() => setBloodTab(tab.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                    bloodTab === tab.key
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {tab.label} ({toBengaliNumber(tab.count)})
                </button>
              ))}
            </div>
          </div>

          {filteredBloodRequests.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs sm:text-sm text-slate-500">
              {myAllBloodRequests.length === 0
                ? 'আপনি এখনো কোনো রক্তের আবেদন জমা দেননি। জরুরি প্রয়োজনে উপরের বাটন থেকে আবেদন করুন।'
                : 'নির্বাচিত ফিল্টারে আপনার কোনো রক্তের আবেদন নেই।'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredBloodRequests.map((req) => {
                const canCancel =
                  req.status === 'pending' ||
                  req.status === 'under_review' ||
                  req.status === 'approved' ||
                  req.status === 'searching_donor';
                const canMarkComplete =
                  req.status === 'approved' ||
                  req.status === 'searching_donor' ||
                  req.status === 'donor_found';
                return (
                  <div
                    key={req.id}
                    className="border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-red-600 text-white text-xs font-bold">
                          {req.bloodGroup}
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-700">
                          {req.requestIdCode || req.id.slice(0, 12)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-bold ${getBloodStatusBadgeClass(
                            req.status
                          )}`}
                        >
                          {getStatusLabelBn(req.status)}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900">
                        {req.patientName} — {toBengaliNumber(req.unitsNeeded)} ব্যাগ • {req.hospital}
                      </p>
                      <p className="text-xs text-slate-500">
                        স্থান: {req.location} • প্রয়োজনের তারিখ: {formatBengaliDate(req.neededDate)}
                      </p>
                      {req.adminRemarks && (
                        <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1 inline-block">
                          প্রশাসকের মন্তব্য: {req.adminRemarks}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSelectedBloodReq(req)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-emerald-700" />
                        <span>বিস্তারিত</span>
                      </button>
                      {canMarkComplete && (
                        <button
                          type="button"
                          disabled={updatingBloodReqId === req.id}
                          onClick={() =>
                            void handleMemberBloodStatusChange(
                              req,
                              'fulfilled',
                              'আবেদনকারী রক্ত সংগ্রহ সম্পন্ন হিসেবে চিহ্নিত করেছেন।'
                            )
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>সম্পন্ন হয়েছে</span>
                        </button>
                      )}
                      {canCancel && (
                        <button
                          type="button"
                          disabled={updatingBloodReqId === req.id}
                          onClick={() => setCancelConfirmReq(req)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-red-200 hover:bg-red-50 disabled:opacity-60 text-red-700 text-xs font-bold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>বাতিল করুন</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Personal Activity Ledgers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* My Donations */}
        <section className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">আপনার অনুদান ও সম্মাননা সনদ</h2>
            <Link to="/donate" className="text-xs font-bold text-emerald-700 hover:underline">
              নতুন অনুদান
            </Link>
          </div>
          <ModuleErrorAlert moduleKey="donations" title="অনুদান তথ্য লোড সমস্যা" compact />
          {myDonations.length === 0 ? (
            <p className="text-sm text-slate-500">আপনার অ্যাকাউন্ট থেকে এখনো কোনো অনুদান জমা দেওয়া হয়নি।</p>
          ) : (
            <div className="space-y-3">
              {myDonations.map((don) => (
                <div key={don.id} className="border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatTaka(don.amount)} — {don.purpose}
                    </p>
                    <p className="text-xs text-slate-500">
                      {don.paymentMethod} • {toBengaliNumber(don.paymentDate)} • {getStatusLabelBn(don.status)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedGratitude(don)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold cursor-pointer shrink-0"
                  >
                    সম্মাননা সনদ
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* My Assistance Applications */}
        <section className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">আপনার মানবিক সহায়তার আবেদনসমূহ</h2>
            <Link to="/assistance" className="text-xs font-bold text-emerald-700 hover:underline">
              নতুন আবেদন
            </Link>
          </div>
          <ModuleErrorAlert moduleKey="assistance_applications" title="সহায়তার আবেদন লোড সমস্যা" compact />
          {myAssistance.length === 0 ? (
            <p className="text-sm text-slate-500">আপনি কোনো মানবিক সহায়তার আবেদন জমা দেননি।</p>
          ) : (
            <div className="space-y-3">
              {myAssistance.map((app) => (
                <Link
                  key={app.id}
                  to={`/my-applications/humanitarian/${app.id}`}
                  className="block border border-slate-200 hover:border-emerald-300 rounded-2xl p-4 space-y-1.5 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {app.applicantName}{' '}
                      {app.applicationId && (
                        <span className="font-mono text-[11px] text-slate-500">
                          ({app.applicationId})
                        </span>
                      )}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                      {getStatusLabelBn(app.status)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2">{app.description}</p>
                  {app.reviewerNotes && (
                    <p className="text-xs text-emerald-800 bg-emerald-50 rounded-lg p-2">
                      মন্তব্য: {app.reviewerNotes}
                    </p>
                  )}
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Account Settings Section */}
      <section
        id="account-settings"
        className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4 scroll-mt-20"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5 text-emerald-700" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">অ্যাকাউন্ট সেটিংস ও নিরাপত্তা</h2>
              <p className="text-xs text-slate-500">
                লগইন ইমেইল, পাসওয়ার্ড পরিবর্তন ও গোপনীয়তা নিয়ন্ত্রণ পরিচালনা করুন।
              </p>
            </div>
          </div>
          <Link
            to="/profile"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-800 shrink-0"
          >
            <UserCog className="w-3.5 h-3.5 text-emerald-700" />
            <span>প্রোফাইল ও গোপনীয়তা সেটিংস</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-1">
            <p className="text-slate-500 font-semibold">নিবন্ধিত লগইন ইমেইল</p>
            <p className="font-mono font-bold text-slate-900 break-all">{firebaseUser.email || '—'}</p>
            <span
              className={`inline-block mt-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                firebaseUser.emailVerified
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {firebaseUser.emailVerified ? 'ইমেইল যাচাইকৃত ✓' : 'ইমেইল যাচাই বাকি'}
            </span>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-1">
            <p className="text-slate-500 font-semibold">সদস্যপদ ও ভূমিকা</p>
            <p className="font-bold text-slate-900">{effectiveRoleNameBn}</p>
            <p className="text-slate-600">
              অবস্থা: <strong>{resolvedStatusLabel}</strong>
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-2">
            <div>
              <p className="text-slate-500 font-semibold">পাসওয়ার্ড পরিবর্তন</p>
              <p className="text-slate-600 mt-0.5">আপনার ইমেইলে নিরাপদ পাসওয়ার্ড রিসেট লিংক পাঠানো হবে।</p>
            </div>
            <button
              type="button"
              disabled={sendingReset || !firebaseUser.email}
              onClick={() => void handleSendPasswordReset()}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition"
            >
              {sendingReset ? 'পাঠানো হচ্ছে...' : 'পাসওয়ার্ড রিসেট ইমেইল পাঠান'}
            </button>
          </div>
        </div>
      </section>

      {/* Blood Request Details & Status History Timeline Modal */}
      {selectedBloodReq && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-3 sm:p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white rounded-3xl max-w-xl w-full max-h-[90dvh] flex flex-col overflow-hidden border border-slate-200"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <p className="text-xs font-mono font-bold text-red-700">
                  {selectedBloodReq.requestIdCode || selectedBloodReq.id}
                </p>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  রক্তের আবেদনের বিস্তারিত ও অগ্রগতি
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBloodReq(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs sm:text-sm">
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    রোগী: {selectedBloodReq.patientName} ({selectedBloodReq.bloodGroup})
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded border text-xs font-bold ${getBloodStatusBadgeClass(
                      selectedBloodReq.status
                    )}`}
                  >
                    {getStatusLabelBn(selectedBloodReq.status)}
                  </span>
                </div>
                <p className="text-xs text-slate-700">
                  পরিমাণ: {toBengaliNumber(selectedBloodReq.unitsNeeded)} ব্যাগ • হাসপাতাল:{' '}
                  {selectedBloodReq.hospital} ({selectedBloodReq.location})
                </p>
                <p className="text-xs text-slate-600">
                  প্রয়োজনের তারিখ: {formatBengaliDate(selectedBloodReq.neededDate)} • মেয়াদ:{' '}
                  {selectedBloodReq.expiresAt ? formatBengaliDate(selectedBloodReq.expiresAt) : 'নির্ধারিত নয়'}
                </p>
                <p className="text-xs text-slate-600">
                  যোগাযোগ: {selectedBloodReq.contactPerson} ({toBengaliNumber(selectedBloodReq.contactPhone)})
                </p>
                {selectedBloodReq.reason && (
                  <p className="text-xs text-slate-600">কারণ: {selectedBloodReq.reason}</p>
                )}
              </div>

              {selectedBloodReq.adminRemarks && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 text-xs text-emerald-950">
                  <p className="font-bold">অ্যাডমিন / সমন্বয়কের মন্তব্য:</p>
                  <p className="mt-0.5">{selectedBloodReq.adminRemarks}</p>
                </div>
              )}

              <div className="space-y-2.5">
                <p className="text-xs font-bold text-slate-900">অবস্থা পরিবর্তনের ইতিহাস (টাইমলাইন)</p>
                {Array.isArray(selectedBloodReq.statusHistory) && selectedBloodReq.statusHistory.length > 0 ? (
                  <div className="space-y-2 border-l-2 border-emerald-200 pl-3.5">
                    {selectedBloodReq.statusHistory.map((item, idx) => (
                      <div key={`${item.updatedAt}_${idx}`} className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-emerald-900">{item.labelBn || getStatusLabelBn(item.status)}</strong>
                          <span className="text-[11px] text-slate-500">
                            {formatBengaliDate(item.updatedAt)}
                          </span>
                        </div>
                        {item.note && <p className="text-slate-700">{item.note}</p>}
                        {item.updatedByName && (
                          <p className="text-[11px] text-slate-400">হালনাগাদকারী: {item.updatedByName}</p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    আবেদন জমার তারিখ: {formatBengaliDate(selectedBloodReq.postedAt)} — বর্তমান অবস্থা:{' '}
                    {getStatusLabelBn(selectedBloodReq.status)}
                  </p>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 flex justify-end gap-2 bg-white">
              <button
                type="button"
                onClick={() => setSelectedBloodReq(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Blood Request Confirmation Modal */}
      {cancelConfirmReq && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200"
          >
            <div className="flex items-center gap-2 text-red-700">
              <XCircle className="w-5 h-5" />
              <h3 className="text-base font-bold">রক্তের আবেদন বাতিল করবেন?</h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              আবেদন আইডি <strong>{cancelConfirmReq.requestIdCode || cancelConfirmReq.id}</strong> ({cancelConfirmReq.bloodGroup}, {cancelConfirmReq.patientName}) বাতিল করলে এটি পাবলিক রক্তদান পোর্টাল থেকে সরে যাবে।
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={updatingBloodReqId === cancelConfirmReq.id}
                onClick={() => setCancelConfirmReq(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                ফিরে যান
              </button>
              <button
                type="button"
                disabled={updatingBloodReqId === cancelConfirmReq.id}
                onClick={() =>
                  void handleMemberBloodStatusChange(
                    cancelConfirmReq,
                    'cancelled',
                    'আবেদনকারী কর্তৃক বাতিলকৃত'
                  )
                }
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {updatingBloodReqId === cancelConfirmReq.id ? 'বাতিল হচ্ছে...' : 'হ্যাঁ, বাতিল করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showIdCard && ownIdCard && canAccessOwnCard && (
        <PrintableMemberCardModal
          card={ownIdCard}
          initialAction={cardInitialAction}
          onClose={() => setShowIdCard(false)}
        />
      )}

      {selectedGratitude && (
        <GratitudeCardModal
          donation={selectedGratitude}
          onClose={() => setSelectedGratitude(null)}
        />
      )}
    </div>
  );
};
