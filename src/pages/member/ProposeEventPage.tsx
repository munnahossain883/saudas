import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  CalendarPlus,
  ExternalLink,
  Lock,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import { SAUDAS_MEDIA } from '../../assets/media';
import { ImageUploadField } from '../../components/ImageUploadField';
import { MembershipVerificationErrorCard } from '../../components/MembershipVerificationErrorCard';
import { useApp } from '../../contexts/AppContext';
import { createEventProposalDoc } from '../../services/firestoreService';
import { EventCategory } from '../../types';
import {
  canUserProposeEvent,
  formatBengaliDate,
  getEventProposalStatusBadgeClass,
  getEventProposalStatusLabelBn,
  toBengaliNumber,
} from '../../utils/logic';

export const ProposeEventPage: React.FC = () => {
  const {
    authReady,
    membershipLoading,
    centralMembershipStatus,
    membershipState,
    retryMembershipVerification,
    firebaseUser,
    isApprovedMember,
    currentMemberProfile,
    eventProposals,
    addToast,
  } = useApp();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<EventCategory>('community');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('সকাল ১০:০০ ঘটিকা');
  const [location, setLocation] = useState('');
  const [budget, setBudget] = useState('');
  const [registrationDetails, setRegistrationDetails] = useState('');
  const [description, setDescription] = useState('');
  const [bannerImage, setBannerImage] = useState('');
  const [uploadBusy, setUploadBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const myProposals = useMemo(() => {
    if (!firebaseUser) return [];
    return eventProposals
      .filter((p) => p.proposerUid === firebaseUser.uid)
      .slice()
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [eventProposals, firebaseUser]);

  if (!authReady || (firebaseUser && membershipLoading)) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-full border-3 border-emerald-600 border-t-transparent animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-700">সদস্যপদ তথ্য যাচাই করা হচ্ছে...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4">
          <Lock className="w-10 h-10 text-emerald-700 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900">সাইন-ইন প্রয়োজন</h1>
          <p className="text-sm text-slate-600">
            নতুন কর্মসূচি বা ইভেন্ট প্রস্তাব করতে অনুমোদিত SAUDAS সদস্য অ্যাকাউন্টে সাইন-ইন করুন।
          </p>
          <Link
            to="/login"
            className="inline-block px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-bold"
          >
            সাইন ইন করুন
          </Link>
        </div>
      </div>
    );
  }

  const canPropose = canUserProposeEvent({
    isSignedIn: Boolean(firebaseUser),
    isApprovedMember,
  });

  if (membershipState.verificationError) {
    return (
      <MembershipVerificationErrorCard
        membershipState={membershipState}
        onRetry={retryMembershipVerification}
      />
    );
  }

  if (!canPropose) {
    const isUnapplied = centralMembershipStatus === 'registered_user';
    const isRestricted =
      centralMembershipStatus === 'suspended_member' ||
      centralMembershipStatus === 'banned_member' ||
      centralMembershipStatus === 'expired_member';
    const statusLabel = membershipState.statusLabelBn;
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900">শুধুমাত্র অনুমোদিত সদস্যদের জন্য</h1>
          <p className="text-sm text-slate-600">
            বর্তমান অবস্থা: <strong>{statusLabel}</strong>। নতুন ইভেন্ট বা কর্মসূচি প্রস্তাবনা শুধুমাত্র অনুমোদিত SAUDAS সদস্যদের জন্য সংরক্ষিত।
          </p>
          {membershipState.statusReason && (
            <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2">
              কারণ: {membershipState.statusReason}
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Link
              to="/dashboard"
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50"
            >
              ড্যাশবোর্ডে ফিরুন
            </Link>
            {isRestricted ? (
              <Link
                to="/contact"
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
              >
                যোগাযোগ করুন
              </Link>
            ) : isUnapplied ? (
              <Link
                to="/register"
                className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                সদস্যপদ আবেদন করুন
              </Link>
            ) : (
              <Link
                to="/application-status"
                className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                আবেদনের অবস্থা দেখুন
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || uploadBusy) return;
    if (!title.trim() || !location.trim() || description.trim().length < 5) {
      addToast({
        type: 'error',
        title: 'তথ্য অসম্পূর্ণ',
        message: 'অনুগ্রহ করে শিরোনাম, স্থান এবং অন্তত ৫ অক্ষরের বিস্তারিত পরিকল্পনা লিখুন।',
      });
      return;
    }

    setSubmitting(true);
    try {
      await createEventProposalDoc({
        title: title.trim(),
        description: description.trim(),
        date,
        time: time.trim(),
        location: location.trim(),
        category,
        budget: budget.trim(),
        registrationDetails: registrationDetails.trim(),
        bannerImage: bannerImage || SAUDAS_MEDIA.heroHumanitarian,
        organizer: currentMemberProfile?.name || 'সাউদাস সদস্যবৃন্দ',
        proposerUid: firebaseUser.uid,
        proposerName: currentMemberProfile?.name || firebaseUser.displayName || 'সদস্য',
        proposerMemberId: currentMemberProfile?.memberIdCode || '',
      });

      addToast({
        type: 'success',
        title: 'ইভেন্ট প্রস্তাবনা জমা হয়েছে',
        message: 'অ্যাডমিন অনুমোদন করলে এটি হোমপেজ ও কর্মসূচি তালিকায় প্রকাশিত হবে।',
      });
      setTitle('');
      setLocation('');
      setBudget('');
      setRegistrationDetails('');
      setDescription('');
      setBannerImage('');
    } catch (err) {
      addToast({
        type: 'error',
        title: 'জমা দেওয়া যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
      <div className="lg:col-span-7 space-y-6">
        <div>
          <p className="text-xs font-bold text-emerald-700">অনুমোদিত সদস্য উদ্যোগ</p>
          <h1 className="text-2xl font-bold text-slate-900">নতুন ইভেন্ট বা কর্মসূচি প্রস্তাব করুন</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            আপনার প্রস্তাবিত কর্মসূচি অ্যাডমিন কর্তৃক পর্যালোচনা ও অনুমোদনের পর ওয়েবসাইটের আসন্ন কর্মসূচি বিভাগে যুক্ত হবে।
          </p>
        </div>

        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">কর্মসূচির শিরোনাম *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="উদা: রামপুর এলাকায় বিনামূল্যে রক্তের গ্রুপ নির্ণয় ক্যাম্প"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">বিভাগ *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as EventCategory)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="community">সামাজিক উন্নয়ন</option>
                <option value="blood_camp">রক্তদান ক্যাম্প</option>
                <option value="food_distribution">খাদ্য ও শীতবস্ত্র</option>
                <option value="medical">চিকিৎসা সহায়তা</option>
                <option value="education">শিক্ষা কার্যক্রম</option>
                <option value="relief">জরুরি ত্রাণ</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">সম্ভাব্য তারিখ *</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">সময়</label>
              <input
                type="text"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">স্থান *</label>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="উদা: রামপুর বাজার প্রাঙ্গণ, মণিরামপুর, যশোর"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                সম্ভাব্য বাজেট / তহবিল প্রয়োজন (ঐচ্ছিক)
              </label>
              <input
                type="text"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="উদা: ১৫,০০০ টাকা"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              অংশগ্রহণ / রেজিস্ট্রেশন তথ্য (ঐচ্ছিক)
            </label>
            <input
              type="text"
              value={registrationDetails}
              onChange={(e) => setRegistrationDetails(e.target.value)}
              placeholder="উদা: সকল স্থানীয় স্বেচ্ছাসেবক ও সদস্যরা অংশগ্রহণ করতে পারবেন"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">বিস্তারিত পরিকল্পনা *</label>
            <textarea
              rows={4}
              required
              minLength={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="কর্মসূচির লক্ষ্য, উপকারভোগী এবং স্বেচ্ছাসেবক চাহিদা লিখুন..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <ImageUploadField
            label="ব্যানার ছবি (ঐচ্ছিক)"
            hint="সর্বোচ্চ ১,৪০০ পিক্সেল — স্বয়ংক্রিয়ভাবে WebP/কমপ্যাক্ট ফরম্যাটে আপলোড হবে"
            folder="events"
            previewVariant="banner"
            value={bannerImage}
            onChange={setBannerImage}
            onBusyChange={setUploadBusy}
            disabled={submitting}
          />

          <button
            type="submit"
            disabled={submitting || uploadBusy}
            className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>{uploadBusy ? 'ছবি আপলোড হচ্ছে...' : submitting ? 'জমা হচ্ছে...' : 'ইভেন্ট প্রস্তাবনা পাঠান'}</span>
          </button>
        </form>
      </div>

      {/* Member's Own Event Proposals */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-3xl p-6 space-y-4 h-fit">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">
            আমার প্রস্তাবিত কর্মসূচিসমূহ ({toBengaliNumber(myProposals.length)})
          </h2>
          <Link to="/events" className="text-xs font-bold text-emerald-700 hover:underline">
            সকল কর্মসূচি →
          </Link>
        </div>

        {myProposals.length === 0 ? (
          <p className="text-sm text-slate-500">
            আপনি এখনো কোনো কর্মসূচির প্রস্তাবনা জমা দেননি। বাম পাশের ফরম থেকে প্রস্তাবনা পাঠালে এখানে লাইভ অবস্থা দেখতে পাবেন।
          </p>
        ) : (
          <div className="space-y-3">
            {myProposals.map((prop) => {
              const isPublished =
                (prop.status === 'approved_scheduled' ||
                  prop.status === 'approved' ||
                  prop.status === 'completed') &&
                Boolean(prop.linkedEventId);
              return (
                <div
                  key={prop.id}
                  className="border border-slate-200 rounded-2xl p-4 space-y-2 bg-slate-50/70"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 leading-snug">{prop.title}</h3>
                    <span
                      className={`px-2 py-0.5 rounded border text-[11px] font-bold shrink-0 ${getEventProposalStatusBadgeClass(
                        prop.status
                      )}`}
                    >
                      {getEventProposalStatusLabelBn(prop.status)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                      {formatBengaliDate(prop.date)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                      {prop.location}
                    </span>
                  </div>
                  {prop.budget && (
                    <p className="text-[11px] font-semibold text-slate-700">
                      সম্ভাব্য বাজেট: {prop.budget}
                    </p>
                  )}
                  {prop.adminNotes && (
                    <p className="text-xs bg-white border border-slate-200 rounded-xl p-2.5 text-slate-800">
                      <strong>অ্যাডমিন মন্তব্য:</strong> {prop.adminNotes}
                    </p>
                  )}
                  {isPublished && prop.linkedEventId && (
                    <Link
                      to={`/events/${prop.linkedEventId}`}
                      className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>প্রকাশিত কর্মসূচি দেখুন</span>
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
