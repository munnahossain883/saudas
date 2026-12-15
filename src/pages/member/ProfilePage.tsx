import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import {
  Award,
  CheckCircle2,
  Lock,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { ImageUploadField } from '../../components/ImageUploadField';
import { MembershipVerificationErrorCard } from '../../components/MembershipVerificationErrorCard';
import { PrintableMemberCardModal } from '../../components/PrintableMemberCardModal';
import { useApp } from '../../contexts/AppContext';
import { db } from '../../lib/firebase';
import {
  createOrUpdateMemberPublic,
  syncAdminMemberToIdCard,
  syncOwnProfileToIdCard,
  updateOwnMemberPublicProfile,
  upsertOwnMemberPrivate,
} from '../../services/firestoreService';
import { BloodGroup, PhoneVisibilityStatus } from '../../types';
import { getDefaultAvatarDataUrl } from '../../utils/imageUtils';
import {
  canMemberAccessOwnIdCard,
  getPhoneVisibilityStatusLabelBn,
  resolveMemberPhoneVisibilityStatus,
  shouldResetPhoneApprovalOnPhoneChange,
} from '../../utils/logic';

const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

export const ProfilePage: React.FC = () => {
  const {
    authReady,
    membershipLoading,
    membershipState,
    retryMembershipVerification,
    firebaseUser,
    currentMemberProfile,
    effectiveRole,
    ownIdCard,
    isAdmin,
    isApprovedMember,
    addToast,
  } = useApp();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [initialPhone, setInitialPhone] = useState('');
  const [areaAddress, setAreaAddress] = useState('');
  const [profession, setProfession] = useState('');
  const [dob, setDob] = useState('');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');
  const [photo, setPhoto] = useState('');
  const [photoThumbUrl, setPhotoThumbUrl] = useState('');
  const [photoUpdatedAt, setPhotoUpdatedAt] = useState('');
  const [phoneVisibilityConsent, setPhoneVisibilityConsent] = useState(false);
  const [whatsappConsent, setWhatsappConsent] = useState(false);
  const [bloodGroupConsent, setBloodGroupConsent] = useState(true);
  const [isAvailableForBlood, setIsAvailableForBlood] = useState(true);

  const [photoUploadBusy, setPhotoUploadBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showIdCardModal, setShowIdCardModal] = useState(false);

  useEffect(() => {
    if (!currentMemberProfile) return;
    const loadedPhone = (
      currentMemberProfile.phoneNumber ||
      currentMemberProfile.phone ||
      currentMemberProfile.publicPhone ||
      ''
    ).trim();
    const consent =
      currentMemberProfile.phoneVisibilityConsent !== undefined
        ? Boolean(currentMemberProfile.phoneVisibilityConsent)
        : Boolean(currentMemberProfile.publicContactConsent);

    setName(currentMemberProfile.name || '');
    setPhone(loadedPhone);
    setInitialPhone(loadedPhone);
    setAreaAddress(
      currentMemberProfile.area ||
        currentMemberProfile.presentAddress ||
        currentMemberProfile.address ||
        ''
    );
    setProfession(currentMemberProfile.profession || '');
    setDob(currentMemberProfile.dob || '');
    setBloodGroup(currentMemberProfile.bloodGroup || 'O+');
    setPhoto(currentMemberProfile.photo || '');
    setPhotoThumbUrl(currentMemberProfile.photoThumbUrl || '');
    setPhotoUpdatedAt(currentMemberProfile.photoUpdatedAt || '');
    setPhoneVisibilityConsent(consent);
    setWhatsappConsent(Boolean(currentMemberProfile.whatsappConsent));
    setBloodGroupConsent(
      currentMemberProfile.bloodGroupConsent !== undefined
        ? Boolean(currentMemberProfile.bloodGroupConsent)
        : true
    );
    setIsAvailableForBlood(Boolean(currentMemberProfile.isAvailableForBlood));
  }, [currentMemberProfile]);

  if (!authReady || (firebaseUser && membershipLoading)) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-full border-3 border-emerald-600 border-t-transparent animate-spin mx-auto" />
          <h1 className="text-lg font-bold text-slate-900">প্রোফাইল তথ্য লোড করা হচ্ছে...</h1>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4">
          <Lock className="w-10 h-10 text-emerald-700 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900">প্রোফাইল দেখতে লগইন করুন</h1>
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

  const canAccessOwnCard = canMemberAccessOwnIdCard({
    isSignedIn: true,
    viewerUid: firebaseUser.uid,
    memberStatus: currentMemberProfile?.status,
    role: effectiveRole,
    card: ownIdCard,
  });

  const handlePersistUploadedPhoto = async (uploadedUrl: string, uploadedThumbUrl?: string) => {
    const versionStamp = String(Date.now());
    const nextThumbUrl = uploadedUrl ? uploadedThumbUrl || '' : '';
    setPhoto(uploadedUrl);
    setPhotoThumbUrl(nextThumbUrl);
    setPhotoUpdatedAt(versionStamp);

    const privSnap = await getDoc(doc(db, 'members_private', firebaseUser.uid));
    const isNewPrivate = !privSnap.exists();
    const linkedPublic = membershipState.linkedMember;
    const cleanPhone = (phone || currentMemberProfile?.phone || '').trim();
    const cleanArea = (areaAddress || currentMemberProfile?.area || 'যশোর').trim().slice(0, 150);
    const keepApproved = Boolean(
      phoneVisibilityConsent &&
        currentMemberProfile?.phoneVisibilityApproved &&
        !shouldResetPhoneApprovalOnPhoneChange(initialPhone, cleanPhone)
    );
    const keepWhatsappEnabled = Boolean(
      keepApproved && whatsappConsent && currentMemberProfile?.whatsappEnabled
    );

    const writes: Promise<unknown>[] = [
      upsertOwnMemberPrivate(firebaseUser.uid, {
        memberId: linkedPublic?.id,
        memberIdCode: linkedPublic?.memberIdCode || currentMemberProfile?.memberIdCode,
        name: (name || currentMemberProfile?.name || firebaseUser.displayName || 'সদস্য').trim(),
        email: firebaseUser.email || '',
        phone: cleanPhone,
        phoneNumber: cleanPhone,
        address: (areaAddress || currentMemberProfile?.address || cleanArea).trim().slice(0, 300),
        area: cleanArea,
        bloodGroup,
        profession: (profession || currentMemberProfile?.profession || 'সমাজসেবক').trim().slice(0, 120),
        publicContactConsent: phoneVisibilityConsent,
        phoneVisibilityConsent,
        phoneVisibilityApproved: keepApproved,
        whatsappConsent,
        whatsappEnabled: keepWhatsappEnabled,
        bloodGroupConsent,
        isAvailableForBlood,
        photo: uploadedUrl,
        photoThumbUrl: nextThumbUrl,
        photoUpdatedAt: versionStamp,
        isNew: isNewPrivate,
        designation: linkedPublic?.designation || currentMemberProfile?.designation,
        role: isAdmin ? currentMemberProfile?.role : undefined,
        status: isApprovedMember ? 'approved' : undefined,
      }),
    ];

    if (linkedPublic && isApprovedMember) {
      if (linkedPublic.uid === firebaseUser.uid) {
        writes.push(
          updateOwnMemberPublicProfile(linkedPublic.id, {
            photo: uploadedUrl,
            photoThumbUrl: nextThumbUrl,
            photoUpdatedAt: versionStamp,
          }),
          syncOwnProfileToIdCard(linkedPublic.id, {
            photo: uploadedUrl,
            photoThumbUrl: nextThumbUrl,
            photoUpdatedAt: versionStamp,
          })
        );
      } else if (isAdmin) {
        const updatedAdminMember = {
          ...linkedPublic,
          photo: uploadedUrl,
          photoThumbUrl: nextThumbUrl,
          photoUpdatedAt: versionStamp,
        };
        writes.push(
          createOrUpdateMemberPublic(updatedAdminMember, false),
          syncAdminMemberToIdCard(updatedAdminMember)
        );
      }
    }

    await Promise.all(writes);
    addToast({
      type: 'success',
      title: 'প্রোফাইল ছবি আপলোড ও সংরক্ষণ হয়েছে',
      message: 'আপনার নতুন ছবি প্রোফাইল, সদস্য তালিকা ও ডিজিটাল আইডি কার্ডে হালনাগাদ হয়েছে।',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || photoUploadBusy) return;
    if (!name.trim() || !phone.trim() || !areaAddress.trim()) {
      addToast({
        type: 'error',
        title: 'তথ্য অসম্পূর্ণ',
        message: 'পূর্ণ নাম, মোবাইল নম্বর এবং এলাকা / ঠিকানা আবশ্যক।',
      });
      return;
    }

    setSaving(true);
    try {
      const privSnap = await getDoc(doc(db, 'members_private', firebaseUser.uid));
      const isNewPrivate = !privSnap.exists();
      const linkedPublic = membershipState.linkedMember;

      const resolvedStamp = photoUpdatedAt || String(Date.now());
      const cleanArea = areaAddress.trim().slice(0, 150);
      const cleanAddress = areaAddress.trim().slice(0, 300);
      const cleanPhone = phone.trim();
      const phoneChanged = shouldResetPhoneApprovalOnPhoneChange(initialPhone, cleanPhone);
      const existingApproved =
        currentMemberProfile?.phoneVisibilityApproved === true &&
        linkedPublic?.phoneVisibilityApproved === true;
      const existingWhatsappEnabled =
        currentMemberProfile?.whatsappEnabled === true &&
        linkedPublic?.whatsappEnabled === true;

      // Strictly enforce: phone change or consent removal resets admin approval & WhatsApp activation
      const nextApproved = Boolean(!phoneChanged && phoneVisibilityConsent && existingApproved);
      const nextWhatsappConsent = Boolean(phoneVisibilityConsent && whatsappConsent);
      const nextWhatsappEnabled = Boolean(
        nextApproved && nextWhatsappConsent && existingWhatsappEnabled
      );
      const nextVisibilityStatus: PhoneVisibilityStatus = !phoneVisibilityConsent
        ? 'consent_missing'
        : nextApproved
        ? 'approved'
        : 'pending_review';
      const nextPublicPhone = nextApproved
        ? (linkedPublic?.publicPhone || cleanPhone).trim()
        : '';

      const profileWrites: Promise<unknown>[] = [
        upsertOwnMemberPrivate(firebaseUser.uid, {
          memberId: linkedPublic?.id,
          memberIdCode: linkedPublic?.memberIdCode || currentMemberProfile?.memberIdCode,
          name: name.trim(),
          email: firebaseUser.email || '',
          phone: cleanPhone,
          phoneNumber: cleanPhone,
          address: cleanAddress,
          area: cleanArea,
          dob: dob.trim(),
          bloodGroup,
          profession: profession.trim() || 'সমাজসেবক',
          photo,
          photoThumbUrl,
          photoUpdatedAt: resolvedStamp,
          publicContactConsent: phoneVisibilityConsent,
          phoneVisibilityConsent,
          phoneVisibilityApproved: nextApproved,
          phoneVisibilityStatus: nextVisibilityStatus,
          whatsappConsent: nextWhatsappConsent,
          whatsappEnabled: nextWhatsappEnabled,
          bloodGroupConsent,
          isAvailableForBlood,
          isNew: isNewPrivate,
          designation: linkedPublic?.designation || currentMemberProfile?.designation,
          role: isAdmin ? currentMemberProfile?.role : undefined,
          status: isApprovedMember ? 'approved' : undefined,
        }),
      ];

      if (linkedPublic && isApprovedMember) {
        if (linkedPublic.uid === firebaseUser.uid) {
          profileWrites.push(
            updateOwnMemberPublicProfile(linkedPublic.id, {
              name: name.trim(),
              bloodGroup,
              photo,
              photoThumbUrl,
              photoUpdatedAt: resolvedStamp,
              area: cleanArea,
              profession: profession.trim() || 'সমাজসেবক',
              publicContactConsent: phoneVisibilityConsent,
              phoneVisibilityConsent,
              phoneVisibilityApproved: nextApproved,
              phoneVisibilityStatus: nextVisibilityStatus,
              whatsappConsent: nextWhatsappConsent,
              whatsappEnabled: nextWhatsappEnabled,
              bloodGroupConsent,
              publicPhone: nextPublicPhone,
              isAvailableForBlood,
            }),
            syncOwnProfileToIdCard(linkedPublic.id, {
              fullName: name.trim(),
              area: cleanArea,
              presentAddress: cleanAddress,
              dob: dob.trim(),
              bloodGroup,
              bloodGroupConsent,
              publicContactConsent: phoneVisibilityConsent,
              phoneVisibilityConsent,
              phoneVisibilityApproved: nextApproved,
              phoneVisibilityStatus: nextVisibilityStatus,
              whatsappConsent: nextWhatsappConsent,
              whatsappEnabled: nextWhatsappEnabled,
              phone: cleanPhone,
              phoneNumber: cleanPhone,
              photo,
              photoThumbUrl,
              photoUpdatedAt: resolvedStamp,
            })
          );
        } else if (isAdmin) {
          const updatedAdminMember = {
            ...linkedPublic,
            name: name.trim(),
            phone: cleanPhone,
            phoneNumber: cleanPhone,
            area: cleanArea,
            presentAddress: cleanAddress,
            dob: dob.trim(),
            bloodGroup,
            profession: profession.trim() || 'সমাজসেবক',
            photo,
            photoThumbUrl,
            photoUpdatedAt: resolvedStamp,
            publicContactConsent: phoneVisibilityConsent,
            phoneVisibilityConsent,
            phoneVisibilityApproved: nextApproved,
            phoneVisibilityStatus: nextVisibilityStatus,
            whatsappConsent: nextWhatsappConsent,
            whatsappEnabled: nextWhatsappEnabled,
            bloodGroupConsent,
            isAvailableForBlood,
          };
          profileWrites.push(
            createOrUpdateMemberPublic(updatedAdminMember, false),
            syncAdminMemberToIdCard(updatedAdminMember)
          );
        }
      }

      await Promise.all(profileWrites);
      setInitialPhone(cleanPhone);

      addToast({
        type: 'success',
        title: 'প্রোফাইল ও ডিজিটাল আইডি কার্ড হালনাগাদ হয়েছে',
        message: phoneChanged
          ? 'ফোন নম্বর পরিবর্তন করায় পাবলিক প্রদর্শনের জন্য পুনরায় অ্যাডমিন অনুমোদন প্রয়োজন হবে।'
          : 'আপনার ছবি, ব্যক্তিগত তথ্য ও সম্মতি সদস্য তালিকা ও আইডি কার্ডে সিঙ্ক হয়েছে।',
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'সংরক্ষণ ব্যর্থ হয়েছে',
        message: err instanceof Error ? err.message : 'পুনরায় চেষ্টা করুন।',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-emerald-700">আমার প্রোফাইল ও গোপনীয়তা সেটিংস</p>
          <h1 className="text-2xl font-bold text-slate-900">ব্যক্তিগত তথ্য ও প্রোফাইল ছবি সম্পাদনা</h1>
        </div>
        {isApprovedMember && (
          <Link
            to="/id-card"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold shrink-0 transition"
          >
            <Award className="w-4 h-4" />
            <span>আমার ডিজিটাল আইডি কার্ড</span>
          </Link>
        )}
      </div>

      {membershipState.verificationError && (
        <MembershipVerificationErrorCard
          membershipState={membershipState}
          onRetry={retryMembershipVerification}
          compact
        />
      )}

      {/* Direct Access Card inside Profile: আমার প্রোফাইল → আমার ডিজিটাল আইডি কার্ড */}
      {isApprovedMember && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Award className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <h2 className="text-sm font-bold text-emerald-950">আমার ডিজিটাল আইডি কার্ড</h2>
              <p className="text-xs text-emerald-800">
                {canAccessOwnCard && ownIdCard
                  ? `কার্ড নম্বর ${ownIdCard.cardNumber} সক্রিয় রয়েছে। প্রোফাইল ছবি বা তথ্য পরিবর্তন করলে কার্ডে স্বয়ংক্রিয়ভাবে আপডেট হবে।`
                  : 'আপনার প্রাইভেট ডিজিটাল সদস্য আইডি কার্ড পেজ থেকে কার্ডের সর্বশেষ অবস্থা দেখুন।'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {canAccessOwnCard && ownIdCard ? (
              <button
                type="button"
                onClick={() => setShowIdCardModal(true)}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                কার্ড প্রিভিউ / ডাউনলোড
              </button>
            ) : null}
            <Link
              to="/id-card"
              className="px-4 py-2 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-900 text-xs font-bold"
            >
              আমার ডিজিটাল আইডি কার্ড →
            </Link>
          </div>
        </div>
      )}

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 space-y-6">
        {/* Photo Preview & Resumable Upload Section */}
        <div className="pb-5 border-b border-slate-100">
          <ImageUploadField
            label="প্রোফাইল ও ডিজিটাল আইডি কার্ডের ছবি"
            hint="সমর্থিত ফরম্যাট: JPG, JPEG, PNG, WebP (সর্বোচ্চ ৮ মেগাবাইট)। আপলোডের সাথে সাথেই প্রোফাইল ও আইডি কার্ডে সংরক্ষণ হবে।"
            folder="profiles"
            previewVariant="avatar"
            defaultFallbackUrl={getDefaultAvatarDataUrl(name || currentMemberProfile?.name || 'সদস্য')}
            value={photo || currentMemberProfile?.photo || ''}
            onChange={(url) => {
              setPhoto(url);
              if (!url) setPhotoThumbUrl('');
              setPhotoUpdatedAt(String(Date.now()));
            }}
            onThumbnailChange={setPhotoThumbUrl}
            onPersistUrl={handlePersistUploadedPhoto}
            onBusyChange={setPhotoUploadBusy}
            disabled={saving}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">পূর্ণ নাম *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">মোবাইল নম্বর *</label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            {shouldResetPhoneApprovalOnPhoneChange(initialPhone, phone) &&
              currentMemberProfile?.phoneVisibilityApproved && (
                <p className="mt-1.5 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                  ফোন নম্বর পরিবর্তন করলে পাবলিক ডিরেক্টরি ও WhatsApp প্রদর্শনের জন্য পুনরায় অ্যাডমিন অনুমোদন প্রয়োজন হবে।
                </p>
              )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">রক্তের গ্রুপ</label>
            <select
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
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">পেশা</label>
            <input
              type="text"
              value={profession}
              onChange={(e) => setProfession(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">জন্ম তারিখ</label>
            <input
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">এলাকা / ঠিকানা *</label>
          <input
            type="text"
            required
            value={areaAddress}
            onChange={(e) => setAreaAddress(e.target.value)}
            placeholder="উদা: রামপুর, মণিরামপুর, যশোর"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-3 text-xs text-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold text-emerald-950 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>যোগাযোগ নম্বর, WhatsApp ও গোপনীয়তা সম্মতি</span>
            </p>
            {currentMemberProfile && (
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  resolveMemberPhoneVisibilityStatus(currentMemberProfile).status === 'approved'
                    ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                    : resolveMemberPhoneVisibilityStatus(currentMemberProfile).status === 'pending_review'
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                অ্যাডমিন অবস্থা:{' '}
                {getPhoneVisibilityStatusLabelBn(
                  resolveMemberPhoneVisibilityStatus(currentMemberProfile).status
                )}
              </span>
            )}
          </div>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={phoneVisibilityConsent}
              onChange={(e) => {
                const checked = e.target.checked;
                setPhoneVisibilityConsent(checked);
                if (!checked) setWhatsappConsent(false);
              }}
              className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>
              পাবলিক সদস্য ডিরেক্টরি ও রক্তদাতা তালিকায় আমার মোবাইল নম্বর প্রকাশের সম্মতি দিচ্ছি (সম্মতি ও অ্যাডমিন অনুমোদন উভয়ই সক্রিয় থাকলে নম্বর প্রদর্শিত হবে)।
            </span>
          </label>

          <label
            className={`flex items-start gap-2.5 ${
              phoneVisibilityConsent ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'
            }`}
          >
            <input
              type="checkbox"
              disabled={!phoneVisibilityConsent}
              checked={phoneVisibilityConsent && whatsappConsent}
              onChange={(e) => setWhatsappConsent(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>
              আমার দৃশ্যমান ফোন নম্বরের পাশে WhatsApp যোগাযোগ বাটন প্রদর্শনের সম্মতি দিচ্ছি (সম্মতি ও অ্যাডমিন অনুমোদন ছাড়া বাটন দেখাবে না)।
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={bloodGroupConsent}
              onChange={(e) => setBloodGroupConsent(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>
              আমার প্রাইভেট ডিজিটাল আইডি কার্ডে রক্তের গ্রুপ প্রদর্শনের সম্মতি দিচ্ছি (বন্ধ থাকলে কার্ডে রক্তের গ্রুপ গোপন থাকবে)।
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={isAvailableForBlood}
              onChange={(e) => setIsAvailableForBlood(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>আমি বর্তমানে স্বেচ্ছায় রক্তদানে প্রস্তুত আছি।</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Link
            to="/dashboard"
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50"
          >
            ড্যাশবোর্ডে ফিরুন
          </Link>
          <button
            type="submit"
            disabled={saving || photoUploadBusy}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold cursor-pointer transition"
          >
            {saving ? <CheckCircle2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{photoUploadBusy ? 'ছবি আপলোড হচ্ছে...' : saving ? 'সংরক্ষণ হচ্ছে...' : 'পরিবর্তন সংরক্ষণ করুন'}</span>
          </button>
        </div>
      </form>

      {showIdCardModal && ownIdCard && canAccessOwnCard && (
        <PrintableMemberCardModal
          card={ownIdCard}
          onClose={() => setShowIdCardModal(false)}
        />
      )}
    </div>
  );
};
