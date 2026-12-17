import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { ImageUploadField } from '../../components/ImageUploadField';
import { MembershipVerificationErrorCard } from '../../components/MembershipVerificationErrorCard';
import { OrgLogo } from '../../components/OrgLogo';
import { useApp } from '../../contexts/AppContext';
import { db } from '../../lib/firebase';
import { registerWithEmail, signInWithGoogle } from '../../services/authService';
import {
  submitMemberApplication,
  syncOwnUserMembershipPending,
  upsertOwnMemberPrivate,
} from '../../services/firestoreService';
import { BloodGroup, Member } from '../../types';
import { getDefaultAvatarDataUrl } from '../../utils/imageUtils';
import { normalizePhone, validateRegistrationForm } from '../../utils/logic';

const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

export const RegisterPage: React.FC = () => {
  const {
    authReady,
    membershipLoading,
    centralMembershipStatus,
    membershipState,
    retryMembershipVerification,
    firebaseUser,
    isApprovedMember,
    currentMemberProfile,
    designations,
    contactSettings,
    addToast,
  } = useApp();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(firebaseUser?.displayName || '');
  const [email, setEmail] = useState(firebaseUser?.email || '');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [profession, setProfession] = useState('');
  const [requestedDesignation, setRequestedDesignation] = useState('সাধারণ সদস্য');
  const [committeeType, setCommitteeType] = useState<Member['committeeType']>('general');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');
  const [areaAddress, setAreaAddress] = useState('');
  const [joinReason, setJoinReason] = useState('');

  const [photo, setPhoto] = useState('');
  const [photoUpdatedAt, setPhotoUpdatedAt] = useState('');
  const [publicContactConsent, setPublicContactConsent] = useState(false);
  const [whatsappConsent, setWhatsappConsent] = useState(false);
  const [bloodGroupConsent, setBloodGroupConsent] = useState(true);
  const [isAvailableForBlood, setIsAvailableForBlood] = useState(true);
  const [agreedRules, setAgreedRules] = useState(false);

  const [photoUploadBusy, setPhotoUploadBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [submittedAppId, setSubmittedAppId] = useState<string | null>(null);

  useEffect(() => {
    if (firebaseUser) {
      if (!fullName && firebaseUser.displayName) setFullName(firebaseUser.displayName);
      if (!email && firebaseUser.email) setEmail(firebaseUser.email);
    }
  }, [firebaseUser, fullName, email]);

  const handleQuickGoogleConnect = async () => {
    setFormError('');
    try {
      const user = await signInWithGoogle();
      if (!user) return;
      if (!fullName && user.displayName) setFullName(user.displayName);
      if (!email && user.email) setEmail(user.email);
      addToast({ type: 'success', title: 'Google অ্যাকাউন্ট সংযুক্ত হয়েছে' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google সংযোগ ব্যর্থ হয়েছে।';
      setFormError(msg);
      addToast({ type: 'error', title: 'Google সংযোগ ব্যর্থ', message: msg });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || photoUploadBusy) return;
    setFormError('');

    const validation = validateRegistrationForm({
      isExistingAuthUser: Boolean(firebaseUser),
      fullName,
      email,
      phone,
      password,
      confirmPassword,
      profession,
      areaAddress,
      joinReason,
      agreedRules,
    });

    if (!validation.valid) {
      const msg = validation.error || 'অনুগ্রহ করে সকল প্রয়োজনীয় তথ্য সঠিকভাবে পূরণ করুন।';
      setFormError(msg);
      addToast({ type: 'error', title: 'ফরম যাচাইকরণ ত্রুটি', message: msg });
      return;
    }

    setSubmitting(true);
    try {
      let targetUid = firebaseUser?.uid;
      let resolvedEmail = email.trim() || firebaseUser?.email || '';

      if (!targetUid) {
        const newUser = await registerWithEmail(email.trim(), password, fullName.trim());
        targetUid = newUser.uid;
        resolvedEmail = newUser.email || email.trim();
      }

      const cleanName = fullName.trim();
      const cleanPhone = normalizePhone(phone.trim()) || phone.trim();
      const cleanArea = areaAddress.trim().slice(0, 150);
      const cleanAddress = areaAddress.trim().slice(0, 300);
      const cleanProfession = profession.trim();
      const cleanReason = joinReason.trim();
      const finalPhoto = photo || firebaseUser?.photoURL || getDefaultAvatarDataUrl(cleanName);
      const stamp = photoUpdatedAt || String(Date.now());

      // Check existing private doc first to prevent isNew mismatch PERMISSION_DENIED errors
      const privSnap = await getDoc(doc(db, 'members_private', targetUid));
      const isNewPrivate = !privSnap.exists();

      const [, appId] = await Promise.all([
        upsertOwnMemberPrivate(targetUid, {
          name: cleanName,
          email: resolvedEmail,
          phone: cleanPhone,
          phoneNumber: cleanPhone,
          address: cleanAddress,
          area: cleanArea,
          bloodGroup,
          profession: cleanProfession,
          designation: requestedDesignation || 'আবেদনকারী',
          photo: finalPhoto,
          photoUpdatedAt: stamp,
          publicContactConsent,
          phoneVisibilityConsent: publicContactConsent,
          phoneVisibilityApproved: false,
          phoneVisibilityStatus: publicContactConsent ? 'pending_review' : 'consent_missing',
          whatsappConsent: publicContactConsent && whatsappConsent,
          whatsappEnabled: false,
          bloodGroupConsent,
          isAvailableForBlood,
          isNew: isNewPrivate,
        }),
        submitMemberApplication({
          applicantUid: targetUid,
          fullName: cleanName,
          photo: finalPhoto,
          phone: cleanPhone,
          email: resolvedEmail,
          address: cleanAddress,
          area: cleanArea,
          bloodGroup,
          bloodGroupConsent,
          profession: cleanProfession,
          joinReason: cleanReason,
          requestedDesignation,
          committeeType,
          agreedRules: true,
        }),
        syncOwnUserMembershipPending(targetUid),
      ]);

      setSubmittedAppId(appId);
      addToast({
        type: 'success',
        title: 'আবেদন সফলভাবে জমা হয়েছে',
        message: 'আপনার সদস্যপদের আবেদন সফলভাবে জমা হয়েছে। অ্যাডমিন অনুমোদনের জন্য অপেক্ষা করুন।',
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'আবেদন জমা দিতে সমস্যা হয়েছে। অনুগ্রহ করে সংযোগ পরীক্ষা করে পুনরায় চেষ্টা করুন।';
      setFormError(msg);
      addToast({
        type: 'error',
        title: 'আবেদন জমা দেওয়া যায়নি',
        message: msg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (!authReady || (firebaseUser && membershipLoading)) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-full border-3 border-emerald-600 border-t-transparent animate-spin mx-auto" />
          <h1 className="text-lg font-bold text-slate-900">সদস্যপদ তথ্য যাচাই করা হচ্ছে...</h1>
          <p className="text-xs sm:text-sm text-slate-600">
            অনুগ্রহ করে একটু অপেক্ষা করুন, আপনার বর্তমান সদস্যপদের অবস্থা পরীক্ষা করা হচ্ছে।
          </p>
        </div>
      </div>
    );
  }

  if (firebaseUser && (centralMembershipStatus === 'approved_member' || isApprovedMember)) {
    const activeCode =
      membershipState.linkedMember?.memberIdCode || currentMemberProfile?.memberIdCode;
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-12">
        <div
          data-testid="register-already-member"
          className="bg-white border border-emerald-200 rounded-3xl p-8 text-center space-y-4 shadow-xs"
        >
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">আপনি ইতোমধ্যেই অনুমোদিত সদস্য</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            আপনার সদস্য অ্যাকাউন্ট সক্রিয় রয়েছে
            {activeCode ? ` (সদস্য আইডি: ${activeCode})` : ''}। সদস্য পোর্টাল থেকে আপনার প্রোফাইল ও ডিজিটাল আইডি কার্ড ব্যবহার করতে পারেন।
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold"
            >
              সদস্য পোর্টালে যান
            </Link>
            <Link
              to="/id-card"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-bold"
            >
              ডিজিটাল আইডি কার্ড
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (firebaseUser && centralMembershipStatus === 'pending_member' && !submittedAppId) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-12">
        <div
          data-testid="register-pending-member"
          className="bg-white border border-amber-200 rounded-3xl p-8 text-center space-y-4 shadow-xs"
        >
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 mx-auto flex items-center justify-center">
            <Clock className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">আপনার আবেদন পর্যালোচনাধীন রয়েছে</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            আপনার সদস্যপদ আবেদন বর্তমানে এডমিন প্যানেলে যাচাইয়ের অপেক্ষায় আছে। অনুমোদনের সিদ্ধান্তের আগে পুনরায় নতুন আবেদন জমা দেওয়ার প্রয়োজন নেই।
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Link
              to="/application-status"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold"
            >
              আবেদনের অবস্থা দেখুন
            </Link>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-bold"
            >
              সদস্য পোর্টালে ফিরুন
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (firebaseUser && membershipState.verificationError) {
    return (
      <MembershipVerificationErrorCard
        membershipState={membershipState}
        onRetry={retryMembershipVerification}
      />
    );
  }

  if (
    firebaseUser &&
    (centralMembershipStatus === 'suspended_member' ||
      centralMembershipStatus === 'banned_member' ||
      centralMembershipStatus === 'expired_member')
  ) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-red-200 rounded-3xl p-8 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 mx-auto flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            সদস্যপদ অবস্থা: {membershipState.statusLabelBn}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            আপনার সদস্য অ্যাকাউন্টটি বর্তমানে {membershipState.statusLabelBn} অবস্থায় রয়েছে। বিস্তারিত জানতে সংস্থার কেন্দ্রীয় হটলাইনে যোগাযোগ করুন।
          </p>
          {membershipState.statusReason && (
            <p className="text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
              <strong>কারণ:</strong> {membershipState.statusReason}
            </p>
          )}
          {contactSettings.hotlineNumber && (
            <p className="text-xs text-slate-700">
              হটলাইন: <strong className="font-mono">{contactSettings.hotlineNumber}</strong>
            </p>
          )}
          <Link
            to="/contact"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold"
          >
            যোগাযোগ করুন
          </Link>
        </div>
      </div>
    );
  }

  if (submittedAppId) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-emerald-200 rounded-3xl p-6 sm:p-8 text-center space-y-4 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            আবেদন সফলভাবে গৃহীত হয়েছে
          </h1>
          <p className="text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-2xl p-4 leading-relaxed">
            আপনার সদস্যপদের আবেদন সফলভাবে জমা হয়েছে। অ্যাডমিন অনুমোদনের জন্য অপেক্ষা করুন।
          </p>
          <p className="text-xs text-slate-500 font-mono">আবেদন নম্বর: {submittedAppId}</p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/application-status')}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold cursor-pointer"
            >
              আবেদনের অবস্থা দেখুন
            </button>
            <Link
              to="/"
              className="px-5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-bold"
            >
              হোমপেজে ফিরুন
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="bg-emerald-900 text-white rounded-3xl p-5 sm:p-8 flex items-start gap-4">
        <OrgLogo
          logoUrl={contactSettings.logoUrl}
          logoUpdatedAt={contactSettings.logoUpdatedAt}
          alt="সাউদাস লোগো"
          className="w-14 h-14 rounded-2xl object-cover bg-white/95 p-0.5 shadow-sm shrink-0"
        />
        <div className="space-y-1.5 min-w-0">
          <div className="inline-flex items-center gap-2 text-emerald-300 text-xs font-bold">
            <UserPlus className="w-4 h-4" />
            <span>নতুন অ্যাকাউন্ট ও সদস্যপদ নিবন্ধন</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold">সাউদাস সদস্যপদ আবেদন ফরম</h1>
          <p className="text-xs sm:text-sm text-emerald-100 leading-relaxed">
            সামাজিক উন্নয়ন দাতব্য সংস্থা (সাউদাস)-এর মানবিক কার্যক্রমে যুক্ত হতে নিচের ফরমটি পূরণ করুন। এডমিন অনুমোদনের পর আপনার সদস্য অ্যাকাউন্ট ও ডিজিটাল আইডি কার্ড সক্রিয় হবে।
          </p>
        </div>
      </div>

      {/* Optional Quick Google Connect */}
      {!firebaseUser ? (
        <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-bold flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-emerald-400" />
              <span>দ্রুত নিবন্ধনের জন্য Google ব্যবহার করতে পারেন</span>
            </p>
            <p className="text-xs text-slate-300">
              Google দিয়ে সংযুক্ত হলে আলাদা পাসওয়ার্ড লাগবে না; অথবা নিচে সরাসরি ইমেইল ও পাসওয়ার্ড দিন।
            </p>
          </div>
          <button
            type="button"
            onClick={handleQuickGoogleConnect}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            Google দিয়ে সংযুক্ত হোন
          </button>
        </div>
      ) : (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 text-xs sm:text-sm text-emerald-900">
            <div className="flex items-center gap-2 font-semibold">
              <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>সংযুক্ত অ্যাকাউন্ট: {firebaseUser.email || firebaseUser.displayName}</span>
            </div>
            {centralMembershipStatus === 'rejected_member' ? (
              <p className="text-xs text-red-800 pl-6 flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  বর্তমান অবস্থা: <strong>{membershipState.statusLabelBn}</strong> — সঠিক তথ্য দিয়ে পুনরায় আবেদন করতে পারবেন।
                </span>
              </p>
            ) : (
              <p className="text-xs text-emerald-800 pl-6">
                বর্তমান অবস্থা: <strong>নিবন্ধিত ব্যবহারকারী ({membershipState.statusLabelBn})</strong> — নিচের ফরম পূরণ করে সদস্যপদের আবেদন জমা দিন।
              </p>
            )}
          </div>
          <Link to="/application-status" className="text-xs font-bold text-emerald-700 hover:underline shrink-0">
            আবেদনের অবস্থা দেখুন
          </Link>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 space-y-6"
      >
        {formError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700 font-semibold"
          >
            {formError}
          </div>
        )}

        {/* Photo Upload (Optional) */}
        <div className="pb-5 border-b border-slate-100">
          <ImageUploadField
            label="প্রোফাইল ছবি আপলোড (ঐচ্ছিক)"
            hint="ডিজিটাল সদস্য আইডি কার্ডের জন্য পরিষ্কার ছবি দিন (JPG, JPEG, PNG, WebP — সর্বোচ্চ ৮ মেগাবাইট)"
            folder="profiles"
            previewVariant="avatar"
            defaultFallbackUrl={firebaseUser?.photoURL || getDefaultAvatarDataUrl(fullName || 'সদস্য')}
            value={photo}
            onChange={(url) => {
              setPhoto(url);
              setPhotoUpdatedAt(String(Date.now()));
            }}
            onBusyChange={setPhotoUploadBusy}
            disabled={submitting}
          />
        </div>

        {/* Name & Mobile */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="reg-name" className="block text-xs font-bold text-slate-700 mb-1.5">
              পূর্ণ নাম *
            </label>
            <input
              id="reg-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="আপনার পূর্ণ নাম লিখুন"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label htmlFor="reg-phone" className="block text-xs font-bold text-slate-700 mb-1.5">
              মোবাইল নম্বর *
            </label>
            <input
              id="reg-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01XXXXXXXXX"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        {/* Email & Password + Confirm Password */}
        {!firebaseUser && (
          <div className="space-y-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <div>
              <label htmlFor="reg-email" className="block text-xs font-bold text-slate-700 mb-1.5">
                ইমেইল *
              </label>
              <input
                id="reg-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="example@email.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="reg-password" className="block text-xs font-bold text-slate-700 mb-1.5">
                  পাসওয়ার্ড (ন্যূনতম ৬ অক্ষর) *
                </label>
                <div className="relative">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    minLength={6}
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="ন্যূনতম ৬ অক্ষরের পাসওয়ার্ড"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="reg-confirm-password" className="block text-xs font-bold text-slate-700 mb-1.5">
                  পাসওয়ার্ড নিশ্চিত করুন *
                </label>
                <div className="relative">
                  <input
                    id="reg-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    minLength={6}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="পুনরায় পাসওয়ার্ড লিখুন"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showConfirmPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Profession, Blood Group, Unified Area/Address */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="reg-profession" className="block text-xs font-bold text-slate-700 mb-1.5">
              পেশা *
            </label>
            <input
              id="reg-profession"
              type="text"
              required
              value={profession}
              onChange={(e) => setProfession(e.target.value)}
              placeholder="উদা: শিক্ষার্থী / শিক্ষক / ব্যবসায়ী"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label htmlFor="reg-blood" className="block text-xs font-bold text-slate-700 mb-1.5">
              রক্তের গ্রুপ *
            </label>
            <select
              id="reg-blood"
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Requested Designation & Committee */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="reg-designation" className="block text-xs font-bold text-slate-700 mb-1.5">
              আবেদনকৃত পদবী (ঐচ্ছিক)
            </label>
            <select
              id="reg-designation"
              value={requestedDesignation}
              onChange={(e) => setRequestedDesignation(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="সাধারণ সদস্য">সাধারণ সদস্য</option>
              {designations
                .filter((d) => d.title !== 'সাধারণ সদস্য')
                .map((d) => (
                  <option key={d.id} value={d.title}>
                    {d.title}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label htmlFor="reg-committee" className="block text-xs font-bold text-slate-700 mb-1.5">
              কমিটি নির্বাচন *
            </label>
            <select
              id="reg-committee"
              value={committeeType}
              onChange={(e) => setCommitteeType(e.target.value as Member['committeeType'])}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="general">সাধারণ সদস্য</option>
              <option value="executive">কার্যনির্বাহী পরিষদ</option>
              <option value="advisory">উপদেষ্টা পরিষদ</option>
            </select>
          </div>
        </div>

        {/* Single Unified Area / Address Field */}
        <div>
          <label htmlFor="reg-area-address" className="block text-xs font-bold text-slate-700 mb-1.5">
            এলাকা / ঠিকানা *
          </label>
          <input
            id="reg-area-address"
            type="text"
            required
            value={areaAddress}
            onChange={(e) => setAreaAddress(e.target.value)}
            placeholder="উদা: রামপুর, মণিরামপুর, যশোর"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        {/* Join Reason */}
        <div>
          <label htmlFor="reg-reason" className="block text-xs font-bold text-slate-700 mb-1.5">
            সংস্থায় যোগদানের কারণ *
          </label>
          <textarea
            id="reg-reason"
            rows={3}
            required
            value={joinReason}
            onChange={(e) => setJoinReason(e.target.value)}
            placeholder="আপনি কীভাবে সাউদাস-এর মানবিক কাজে অংশগ্রহণ করতে চান তা লিখুন..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        {/* Consent & Terms */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5 text-xs text-slate-700">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={isAvailableForBlood}
              onChange={(e) => setIsAvailableForBlood(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>জরুরি প্রয়োজনে আমি স্বেচ্ছায় রক্তদাতা হিসেবে তালিকাভুক্ত হতে ইচ্ছুক।</span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={bloodGroupConsent}
              onChange={(e) => setBloodGroupConsent(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>আমার ডিজিটাল সদস্য আইডি কার্ডে রক্তের গ্রুপ প্রদর্শনের সম্মতি দিচ্ছি।</span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={publicContactConsent}
              onChange={(e) => {
                const checked = e.target.checked;
                setPublicContactConsent(checked);
                if (!checked) setWhatsappConsent(false);
              }}
              className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>
              সদস্য ডিরেক্টরি ও রক্তদাতা তালিকায় আমার মোবাইল নম্বর প্রদর্শনের অনুমতি দিচ্ছি (অ্যাডমিন অনুমোদন সাপেক্ষে প্রদর্শিত হবে)।
            </span>
          </label>

          <label
            className={`flex items-start gap-2.5 ${
              publicContactConsent ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'
            }`}
          >
            <input
              type="checkbox"
              disabled={!publicContactConsent}
              checked={publicContactConsent && whatsappConsent}
              onChange={(e) => setWhatsappConsent(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>
              আমার দৃশ্যমান ফোন নম্বরের পাশে সরাসরি WhatsApp যোগাযোগ বাটন প্রদর্শনের সম্মতি দিচ্ছি (ঐচ্ছিক, অ্যাডমিন অনুমোদন সাপেক্ষে)।
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer font-semibold text-slate-900">
            <input
              type="checkbox"
              checked={agreedRules}
              onChange={(e) => setAgreedRules(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>
              শর্তাবলিতে সম্মতি *: আমি সাউদাস-এর গঠনতন্ত্র,{' '}
              <Link to="/privacy" className="text-emerald-700 underline">
                গোপনীয়তা নীতিমালা
              </Link>{' '}
              ও{' '}
              <Link to="/terms" className="text-emerald-700 underline">
                শর্তাবলি
              </Link>{' '}
              মেনে চলতে অঙ্গীকারবদ্ধ।
            </span>
          </label>
        </div>

        <button
          type="submit"
          disabled={submitting || photoUploadBusy}
          className="w-full py-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>{photoUploadBusy ? 'ছবি আপলোড হচ্ছে...' : submitting ? 'আবেদন জমা হচ্ছে...' : 'আবেদন ও অ্যাকাউন্ট জমা দিন'}</span>
        </button>

        <p className="text-center text-xs text-slate-600">
          ইতোমধ্যে অ্যাকাউন্ট আছে?{' '}
          <Link to="/login" className="font-bold text-emerald-700 hover:underline">
            লগইন করুন
          </Link>
        </p>
      </form>
    </div>
  );
};
