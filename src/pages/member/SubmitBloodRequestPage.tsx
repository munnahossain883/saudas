import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Droplet, Lock } from 'lucide-react';
import { ImageUploadField } from '../../components/ImageUploadField';
import { useApp } from '../../contexts/AppContext';
import { signInWithGoogle } from '../../services/authService';
import { createBloodRequestDoc } from '../../services/firestoreService';
import { BloodGroup, BloodRequest } from '../../types';
import { buildBloodRequestIdCode, canCoordinateBlood } from '../../utils/logic';

const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

export const SubmitBloodRequestPage: React.FC = () => {
  const {
    authReady,
    membershipLoading,
    firebaseUser,
    isApprovedMember,
    ownUserAccount,
    effectiveRole,
    effectivePermissions,
    currentMemberProfile,
    addToast,
  } = useApp();
  const navigate = useNavigate();

  const [patientName, setPatientName] = useState('');
  const [isAnonymized, setIsAnonymized] = useState(false);
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');
  const [unitsNeeded, setUnitsNeeded] = useState(1);
  const [hospital, setHospital] = useState('');
  const [hospitalAddress, setHospitalAddress] = useState('');
  const [location, setLocation] = useState('');
  const [neededDate, setNeededDate] = useState(new Date().toISOString().slice(0, 10));
  const [neededTime, setNeededTime] = useState('');
  const [expiresAt, setExpiresAt] = useState(
    new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
  );
  const [contactPerson, setContactPerson] = useState(
    currentMemberProfile?.name || ownUserAccount?.displayName || firebaseUser?.displayName || ''
  );
  const [contactPhone, setContactPhone] = useState(currentMemberProfile?.phone || '');
  const [urgency, setUrgency] = useState<BloodRequest['urgency']>('high');
  const [patientCondition, setPatientCondition] = useState('');
  const [reason, setReason] = useState('');
  const [documentUrl, setDocumentUrl] = useState('');
  const [uploadBusy, setUploadBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!authReady || (firebaseUser && membershipLoading)) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-full border-3 border-emerald-600 border-t-transparent animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-700">অ্যাকাউন্ট তথ্য যাচাই করা হচ্ছে...</p>
        </div>
      </div>
    );
  }

  const handleQuickGoogleSignIn = async () => {
    try {
      const user = await signInWithGoogle();
      if (!user) return;
      if (!contactPerson && user.displayName) {
        setContactPerson(user.displayName);
      }
      addToast({ type: 'success', title: 'Google সাইন-ইন সম্পন্ন হয়েছে' });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'সাইন-ইন ব্যর্থ',
        message: err instanceof Error ? err.message : '',
      });
    }
  };

  if (!firebaseUser) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4">
          <Lock className="w-10 h-10 text-red-600 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900">রক্তের অনুরোধ জমা দিতে সাইন-ইন করুন</h1>
          <p className="text-sm text-slate-600">
            SAUDAS-এর সদস্য হওয়া বাধ্যতামূলক নয়। যেকোনো ব্যক্তি Google অ্যাকাউন্ট দিয়ে সাইন-ইন করে জরুরি রক্তের আবেদন জমা ও লাইভ ট্র্যাক করতে পারবেন।
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleQuickGoogleSignIn}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold cursor-pointer transition"
            >
              Google দিয়ে সাইন-ইন করুন
            </button>
            <Link
              to="/login"
              className="px-5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-bold transition"
            >
              লগইন পেজে যান
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || uploadBusy) return;
    if (!patientName.trim() || !hospital.trim() || !location.trim() || !contactPerson.trim() || !contactPhone.trim()) {
      addToast({ type: 'error', title: 'তথ্য অসম্পূর্ণ', message: 'অনুগ্রহ করে সকল আবশ্যক ঘর পূরণ করুন।' });
      return;
    }

    setSubmitting(true);
    try {
      const autoApprove = canCoordinateBlood(effectiveRole, effectivePermissions);
      const requestIdCode = buildBloodRequestIdCode();
      const docId = await createBloodRequestDoc(
        {
          requestIdCode,
          applicationId: requestIdCode,
          applicationType: 'blood',
          applicantType: isApprovedMember ? 'member' : 'registered_user',
          applicantMemberId: isApprovedMember ? currentMemberProfile?.memberIdCode || '' : '',
          patientName: patientName.trim(),
          isAnonymized,
          bloodGroup,
          unitsNeeded,
          hospital: hospital.trim(),
          hospitalAddress: hospitalAddress.trim(),
          location: location.trim(),
          neededDate,
          neededTime: neededTime.trim(),
          patientCondition: patientCondition.trim(),
          expiresAt,
          contactPerson: contactPerson.trim(),
          contactPhone: contactPhone.trim(),
          urgency,
          reason: reason.trim() || 'জরুরি চিকিৎসা প্রয়োজনে রক্ত আবশ্যক',
          ...(documentUrl ? { documentUrl } : {}),
          status: autoApprove ? 'approved' : 'pending',
          postedByUid: firebaseUser.uid,
          postedBy:
            currentMemberProfile?.name ||
            ownUserAccount?.displayName ||
            firebaseUser.displayName ||
            contactPerson.trim(),
        },
        autoApprove ? 'approved' : 'pending'
      );

      addToast({
        type: 'success',
        title: autoApprove ? 'রক্তের অনুরোধ প্রকাশিত হয়েছে' : 'রক্তের অনুরোধ জমা হয়েছে',
        message: autoApprove
          ? `আবেদন আইডি: ${requestIdCode} — পাবলিক রক্তদান পোর্টালে তালিকাভুক্ত হয়েছে।`
          : `আবেদন আইডি: ${requestIdCode} — সমন্বয়কের যাচাইয়ের অবস্থা "আমার আবেদনসমূহ"-তে দেখতে পাবেন।`,
      });
      navigate(`/my-applications/blood/${docId}`);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'অনুরোধ জমা ব্যর্থ হয়েছে',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="bg-red-700 text-white rounded-3xl p-6 space-y-1.5">
        <div className="inline-flex items-center gap-1.5 text-red-100 text-xs font-bold">
          <Droplet className="w-4 h-4 fill-white" />
          <span>জরুরি রক্তের চাহিদা ফরম</span>
        </div>
        <h1 className="text-2xl font-bold">রক্তের অনুরোধ জমা দিন</h1>
        <p className="text-xs sm:text-sm text-red-100">
          সদস্য ও সাধারণ নিবন্ধিত ব্যবহারকারী উভয়ই জরুরি রক্তের আবেদন করতে পারেন। সমন্বয়কের যাচাইয়ের পর এটি পাবলিক পোর্টালে প্রকাশিত হবে।
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">রোগীর নাম *</label>
            <input
              type="text"
              required
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder="রোগীর নাম লিখুন"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">রক্তের গ্রুপ *</label>
            <select
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-600"
            >
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={isAnonymized}
            onChange={(e) => setIsAnonymized(e.target.checked)}
            className="rounded border-slate-300 text-red-600"
          />
          <span>জনসম্মুখে রোগীর নাম গোপন রাখুন (শুধুমাত্র রক্তের গ্রুপ ও হাসপাতাল প্রদর্শিত হবে)</span>
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">কত ব্যাগ প্রয়োজন *</label>
            <input
              type="number"
              min={1}
              max={15}
              required
              value={unitsNeeded}
              onChange={(e) => setUnitsNeeded(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">জরুরি অবস্থা *</label>
            <select
              value={urgency}
              onChange={(e) => setUrgency(e.target.value as BloodRequest['urgency'])}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-600"
            >
              <option value="critical">অতি জরুরি (Critical)</option>
              <option value="high">জরুরি (High)</option>
              <option value="normal">সাধারণ (Normal)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">হাসপাতাল / ক্লিনিকের নাম *</label>
            <input
              type="text"
              required
              value={hospital}
              onChange={(e) => setHospital(e.target.value)}
              placeholder="উদা: যশোর ২৫০ শয্যা বিশিষ্ট জেনারেল হাসপাতাল"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">এলাকা / শহর *</label>
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="উদা: যশোর সদর / মণিরামপুর"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            হাসপাতালের বিস্তারিত ঠিকানা / ওয়ার্ড ও বেড নম্বর (ঐচ্ছিক)
          </label>
          <input
            type="text"
            value={hospitalAddress}
            onChange={(e) => setHospitalAddress(e.target.value)}
            placeholder="উদা: দোতলা, সার্জারি ওয়ার্ড, বেড নং ১২"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">প্রয়োজনের তারিখ *</label>
            <input
              type="date"
              required
              value={neededDate}
              onChange={(e) => setNeededDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">প্রয়োজনের সময় (ঐচ্ছিক)</label>
            <input
              type="text"
              value={neededTime}
              onChange={(e) => setNeededTime(e.target.value)}
              placeholder="উদা: বিকাল ৪:০০ টা"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">আবেদনের মেয়াদ শেষ *</label>
            <input
              type="date"
              required
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">যোগাযোগকারীর নাম *</label>
            <input
              type="text"
              required
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">যোগাযোগের মোবাইল নম্বর *</label>
            <input
              type="tel"
              required
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="01XXXXXXXXX"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">রোগীর বর্তমান অবস্থা (ঐচ্ছিক)</label>
          <input
            type="text"
            value={patientCondition}
            onChange={(e) => setPatientCondition(e.target.value)}
            placeholder="উদা: হিমোগ্লোবিন কম / অপারেশন পূর্ববর্তী প্রস্তুতি"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">রোগের বিবরণ / কারণ</label>
          <textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="যেমন: জরুরি অপারেশন / থ্যালাসেমিয়া / ডেলিভারি"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
          />
        </div>

        <ImageUploadField
          folder="assistance"
          label="প্রেসক্রিপশন / হাসপাতালের রিকুইজিশন ছবি (ঐচ্ছিক)"
          value={documentUrl}
          onChange={(url) => setDocumentUrl(url)}
          onBusyChange={setUploadBusy}
          hint="সর্বোচ্চ ৫ মেগাবাইট (JPG, PNG, WEBP)। আপলোডের সময় রিয়েল-টাইম শতাংশ প্রদর্শিত হবে।"
        />

        <button
          type="submit"
          disabled={submitting || uploadBusy}
          className="w-full py-3 rounded-xl bg-red-700 hover:bg-red-800 disabled:opacity-60 text-white text-sm font-bold cursor-pointer transition"
        >
          {uploadBusy ? 'ছবি আপলোড সম্পন্ন হচ্ছে...' : submitting ? 'জমা হচ্ছে...' : 'রক্তের অনুরোধ জমা দিন'}
        </button>
      </form>
    </div>
  );
};
