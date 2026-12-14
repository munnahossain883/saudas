import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Droplet,
  FileText,
  HandHeart,
  Hospital,
  Lock,
  MapPin,
  Phone,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { updateBloodRequestStatusDoc } from '../../services/firestoreService';
import {
  filterVisibleActionsForApplicant,
  formatBengaliDate,
  formatTaka,
  getAssistanceCategoryLabelBn,
  getStatusLabelBn,
  toBengaliNumber,
} from '../../utils/logic';

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'approved':
    case 'searching_donor':
    case 'donor_found':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'provided':
    case 'completed':
    case 'fulfilled':
      return 'bg-blue-100 text-blue-800 border-blue-200';
    case 'rejected':
    case 'cancelled':
    case 'expired':
      return 'bg-red-100 text-red-700 border-red-200';
    default:
      return 'bg-amber-100 text-amber-800 border-amber-200';
  }
}

export const ApplicationDetailsPage: React.FC = () => {
  const { appType, id } = useParams<{ appType: string; id: string }>();
  const {
    authReady,
    loadingData,
    firebaseUser,
    assistanceApplications,
    bloodRequests,
    applicationActions,
    hasPermission,
    currentMemberProfile,
    addToast,
  } = useApp();

  const [showDocLightbox, setShowDocLightbox] = useState(false);
  const [updatingBlood, setUpdatingBlood] = useState(false);

  const normalizedType =
    appType === 'humanitarian' || appType === 'blood' ? appType : null;

  const assistanceDoc = useMemo(
    () =>
      normalizedType === 'humanitarian'
        ? assistanceApplications.find((a) => a.id === id) || null
        : null,
    [normalizedType, assistanceApplications, id]
  );

  const bloodDoc = useMemo(
    () =>
      normalizedType === 'blood'
        ? bloodRequests.find((b) => b.id === id) || null
        : null,
    [normalizedType, bloodRequests, id]
  );

  const isAdminViewer =
    (normalizedType === 'humanitarian' && hasPermission('assistance.manage')) ||
    (normalizedType === 'blood' && hasPermission('blood.manage'));

  const isOwner = Boolean(
    firebaseUser &&
      ((normalizedType === 'humanitarian' && assistanceDoc?.applicantUid === firebaseUser.uid) ||
        (normalizedType === 'blood' && bloodDoc?.postedByUid === firebaseUser.uid))
  );

  const timelineActions = useMemo(() => {
    if (!id || !firebaseUser) return [];
    if (isOwner) {
      return filterVisibleActionsForApplicant(applicationActions, firebaseUser.uid, id);
    }
    if (isAdminViewer) {
      return applicationActions
        .filter((a) => a.applicationDocId === id)
        .slice()
        .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
    }
    return [];
  }, [id, firebaseUser, isOwner, isAdminViewer, applicationActions]);

  if (!authReady || (firebaseUser && loadingData)) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-full border-3 border-emerald-600 border-t-transparent animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-700">আবেদনের বিস্তারিত তথ্য লোড হচ্ছে...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4">
          <Lock className="w-10 h-10 text-emerald-700 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900">আবেদনের বিস্তারিত দেখতে সাইন-ইন করুন</h1>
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

  const recordExists = Boolean(assistanceDoc || bloodDoc);
  if (!normalizedType || !recordExists || (!isOwner && !isAdminViewer)) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900">আবেদনটি পাওয়া যায়নি বা প্রবেশাধিকার নেই</h1>
          <p className="text-xs sm:text-sm text-slate-600">
            নিরাপত্তার স্বার্থে শুধুমাত্র আবেদনকারী নিজে এবং দায়িত্বপ্রাপ্ত অ্যাডমিন আবেদনের বিস্তারিত দেখতে পারেন।
          </p>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>ড্যাশবোর্ডে ফিরুন</span>
          </Link>
        </div>
      </div>
    );
  }

  const permanentId =
    normalizedType === 'humanitarian'
      ? assistanceDoc!.applicationId || `HLP-${(assistanceDoc!.createdAt || '').slice(0, 4) || '2026'}-${assistanceDoc!.id.slice(-6).toUpperCase()}`
      : bloodDoc!.applicationId ||
        bloodDoc!.requestIdCode ||
        `BLD-${(bloodDoc!.postedAt || '').slice(0, 4) || '2026'}-${bloodDoc!.id.slice(-6).toUpperCase()}`;

  const currentStatus = normalizedType === 'humanitarian' ? assistanceDoc!.status : bloodDoc!.status;
  const submittedDate =
    normalizedType === 'humanitarian'
      ? assistanceDoc!.createdAt || assistanceDoc!.submittedDate || ''
      : bloodDoc!.postedAt || '';
  const applicantType =
    normalizedType === 'humanitarian' ? assistanceDoc!.applicantType : bloodDoc!.applicantType;
  const applicantMemberId =
    normalizedType === 'humanitarian' ? assistanceDoc!.applicantMemberId : bloodDoc!.applicantMemberId;
  const assignedAdminName =
    normalizedType === 'humanitarian' ? assistanceDoc!.assignedAdminName : bloodDoc!.assignedAdminName;
  const publicComment =
    normalizedType === 'humanitarian' ? assistanceDoc!.reviewerNotes : bloodDoc!.adminRemarks;
  const nextSteps =
    normalizedType === 'humanitarian' ? assistanceDoc!.nextSteps : bloodDoc!.nextSteps;
  const closingRemarks =
    normalizedType === 'humanitarian' ? assistanceDoc!.closingRemarks : bloodDoc!.closingRemarks;

  const handleBloodOwnerUpdate = async (nextStatus: 'fulfilled' | 'cancelled', note: string) => {
    if (!bloodDoc) return;
    setUpdatingBlood(true);
    try {
      await updateBloodRequestStatusDoc(bloodDoc.id, nextStatus, {
        previousHistory: bloodDoc.statusHistory,
        updatedByUid: firebaseUser.uid,
        updatedByName: currentMemberProfile?.name || firebaseUser.displayName || 'আবেদনকারী',
        note,
      });
      addToast({
        type: nextStatus === 'cancelled' ? 'info' : 'success',
        title:
          nextStatus === 'cancelled'
            ? 'রক্তের আবেদন বাতিল করা হয়েছে'
            : 'রক্ত সংগ্রহ সম্পন্ন হিসেবে চিহ্নিত হয়েছে',
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'আপডেট ব্যর্থ হয়েছে',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setUpdatingBlood(false);
    }
  };

  const canMarkBloodComplete =
    Boolean(bloodDoc) &&
    isOwner &&
    (bloodDoc!.status === 'approved' ||
      bloodDoc!.status === 'searching_donor' ||
      bloodDoc!.status === 'donor_found');

  const canCancelBlood =
    Boolean(bloodDoc) &&
    isOwner &&
    (bloodDoc!.status === 'pending' ||
      bloodDoc!.status === 'under_review' ||
      bloodDoc!.status === 'approved' ||
      bloodDoc!.status === 'searching_donor');

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={isAdminViewer && !isOwner ? `/admin/requests?tab=${normalizedType}` : '/dashboard'}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-emerald-700"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isAdminViewer && !isOwner ? 'অ্যাডমিন প্যানেলে ফিরুন' : 'আমার ড্যাশবোর্ডে ফিরুন'}</span>
        </Link>

        {isAdminViewer && (
          <Link
            to={`/admin/requests?tab=${normalizedType}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>অ্যাডমিন ব্যবস্থাপনায় খুলুন</span>
          </Link>
        )}
      </div>

      {/* Header Summary Card */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {normalizedType === 'humanitarian' ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
                  <HandHeart className="w-3.5 h-3.5" />
                  <span>মানবিক সহায়তার আবেদন</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-50 text-red-800 border border-red-200 text-xs font-bold">
                  <Droplet className="w-3.5 h-3.5" />
                  <span>জরুরি রক্তের আবেদন</span>
                </span>
              )}
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-mono text-xs font-bold text-slate-800">
                {permanentId}
              </span>
              <span
                className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${getStatusBadgeClass(
                  currentStatus
                )}`}
              >
                {getStatusLabelBn(currentStatus)}
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              {normalizedType === 'humanitarian'
                ? `${getAssistanceCategoryLabelBn(assistanceDoc!.category)} — ${assistanceDoc!.applicantName}`
                : `${bloodDoc!.bloodGroup} রক্ত (${toBengaliNumber(bloodDoc!.unitsNeeded)} ব্যাগ) — ${bloodDoc!.patientName}`}
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>জমার তারিখ: {submittedDate ? formatBengaliDate(submittedDate) : 'সদ্য জমা'}</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  আবেদনকারীর ধরন:{' '}
                  {applicantType === 'member' || applicantMemberId
                    ? `অনুমোদিত সদস্য${applicantMemberId ? ` (${applicantMemberId})` : ''}`
                    : 'নিবন্ধিত ব্যবহারকারী (সদস্য নন)'}
                </span>
              </span>
              {assignedAdminName && (
                <span className="inline-flex items-center gap-1 text-emerald-800 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>দায়িত্বপ্রাপ্ত সমন্বয়ক: {assignedAdminName}</span>
                </span>
              )}
            </div>
          </div>

          {normalizedType === 'blood' && (canMarkBloodComplete || canCancelBlood) && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canMarkBloodComplete && (
                <button
                  type="button"
                  disabled={updatingBlood}
                  onClick={() =>
                    void handleBloodOwnerUpdate(
                      'fulfilled',
                      'আবেদনকারী রক্ত সংগ্রহ সম্পন্ন হিসেবে চিহ্নিত করেছেন।'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>সম্পন্ন হয়েছে</span>
                </button>
              )}
              {canCancelBlood && (
                <button
                  type="button"
                  disabled={updatingBlood}
                  onClick={() =>
                    void handleBloodOwnerUpdate('cancelled', 'আবেদনকারী কর্তৃক বাতিলকৃত')
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 hover:bg-red-50 disabled:opacity-60 text-red-700 text-xs font-bold cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>বাতিল করুন</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Latest Official Admin Feedback / Next Steps */}
      {(publicComment || nextSteps || closingRemarks) && (
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-3xl p-6 space-y-3">
          <h2 className="text-sm font-bold text-emerald-950 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <span>প্রশাসনের সর্বশেষ মন্তব্য ও নির্দেশনা</span>
          </h2>
          {publicComment && (
            <div className="bg-white border border-emerald-200 rounded-2xl p-3.5 text-xs sm:text-sm text-slate-800">
              <p className="text-[11px] font-bold text-emerald-800 mb-0.5">সর্বশেষ মন্তব্য</p>
              <p>{publicComment}</p>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {nextSteps && (
              <div className="bg-white border border-emerald-200 rounded-2xl p-3.5 text-xs text-slate-800">
                <p className="text-[11px] font-bold text-emerald-800 mb-0.5">পরবর্তী করণীয়</p>
                <p>{nextSteps}</p>
              </div>
            )}
            {closingRemarks && (
              <div className="bg-white border border-blue-200 rounded-2xl p-3.5 text-xs text-slate-800">
                <p className="text-[11px] font-bold text-blue-800 mb-0.5">চূড়ান্ত / সমাপনী মন্তব্য</p>
                <p>{closingRemarks}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Submitted Information */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-3xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-700" />
            <span>জমাকৃত তথ্য</span>
          </h2>

          {normalizedType === 'humanitarian' && assistanceDoc ? (
            <div className="space-y-3 text-xs sm:text-sm text-slate-700">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4">
                <div>
                  <p className="text-[11px] text-slate-500 font-semibold">আবেদনকারী / উপকারভোগী</p>
                  <p className="font-bold text-slate-900">{assistanceDoc.applicantName}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 font-semibold">মোবাইল নম্বর</p>
                  <p className="font-bold text-slate-900 tabular-nums">{toBengaliNumber(assistanceDoc.contactPhone)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 font-semibold">সহায়তার ধরন</p>
                  <p className="font-bold text-emerald-800">{getAssistanceCategoryLabelBn(assistanceDoc.category)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 font-semibold">প্রত্যাশিত পরিমাণ</p>
                  <p className="font-bold text-slate-900 tabular-nums">
                    {assistanceDoc.requestedAmount ? formatTaka(assistanceDoc.requestedAmount) : 'নির্ধারিত নয়'}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs">
                <p className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>ঠিকানা:</strong> {assistanceDoc.address}
                    {assistanceDoc.area && assistanceDoc.area !== assistanceDoc.address
                      ? ` (${assistanceDoc.area})`
                      : ''}
                  </span>
                </p>
                {assistanceDoc.emergencyContact && (
                  <p className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>
                      <strong>জরুরি যোগাযোগ:</strong> {assistanceDoc.emergencyContact}
                    </span>
                  </p>
                )}
              </div>

              {assistanceDoc.supportDetails && (
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-800">প্রয়োজনীয় সহায়তার সারসংক্ষেপ</p>
                  <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
                    {assistanceDoc.supportDetails}
                  </p>
                </div>
              )}

              <div className="space-y-1">
                <p className="text-xs font-bold text-slate-800">বিস্তারিত বিবরণ</p>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded-2xl p-4 whitespace-pre-line">
                  {assistanceDoc.description}
                </p>
              </div>

              {assistanceDoc.documentUrl && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-800">সংযুক্ত কাগজপত্র / ছবি</p>
                  <button
                    type="button"
                    onClick={() => setShowDocLightbox((v) => !v)}
                    className="block w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 cursor-pointer"
                  >
                    <img
                      src={assistanceDoc.documentUrl}
                      alt="সংযুক্ত কাগজপত্র"
                      className={`w-full object-contain ${showDocLightbox ? 'max-h-[520px]' : 'max-h-56'}`}
                    />
                  </button>
                </div>
              )}
            </div>
          ) : bloodDoc ? (
            <div className="space-y-3 text-xs sm:text-sm text-slate-700">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4">
                <div>
                  <p className="text-[11px] text-slate-500 font-semibold">রোগীর নাম</p>
                  <p className="font-bold text-slate-900">{bloodDoc.patientName}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 font-semibold">রক্তের গ্রুপ ও ব্যাগ</p>
                  <p className="font-bold text-red-700">
                    {bloodDoc.bloodGroup} • {toBengaliNumber(bloodDoc.unitsNeeded)} ব্যাগ
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 font-semibold">যোগাযোগকারী</p>
                  <p className="font-bold text-slate-900">{bloodDoc.contactPerson}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 font-semibold">মোবাইল নম্বর</p>
                  <p className="font-bold text-slate-900 tabular-nums">{toBengaliNumber(bloodDoc.contactPhone)}</p>
                </div>
              </div>

              <div className="space-y-1.5 bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs">
                <p className="flex items-start gap-2">
                  <Hospital className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>হাসপাতাল:</strong> {bloodDoc.hospital}
                    {bloodDoc.hospitalAddress ? ` — ${bloodDoc.hospitalAddress}` : ''}
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    <strong>এলাকা:</strong> {bloodDoc.location}
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    <strong>প্রয়োজনের সময়:</strong> {formatBengaliDate(bloodDoc.neededDate)}
                    {bloodDoc.neededTime ? ` (${bloodDoc.neededTime})` : ''}
                  </span>
                </p>
              </div>

              {bloodDoc.patientCondition && (
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-800">রোগীর বর্তমান অবস্থা</p>
                  <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
                    {bloodDoc.patientCondition}
                  </p>
                </div>
              )}

              {bloodDoc.reason && (
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-800">রোগের বিবরণ / কারণ</p>
                  <p className="text-xs sm:text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-2xl p-4">
                    {bloodDoc.reason}
                  </p>
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* Chronological Action Timeline */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-700" />
              <span>প্রশাসনিক কার্যক্রম ও অগ্রগতির টাইমলাইন</span>
            </h2>
            <span className="text-[11px] font-bold text-slate-500 tabular-nums">
              {toBengaliNumber(
                timelineActions.length > 0
                  ? timelineActions.length
                  : bloodDoc?.statusHistory?.length || 1
              )}{' '}
              টি ধাপ
            </span>
          </div>

          {timelineActions.length > 0 ? (
            <ol className="space-y-3">
              {timelineActions.map((act, idx) => (
                <li
                  key={act.id}
                  className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-emerald-700 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                        {toBengaliNumber(idx + 1)}
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-slate-900">
                        {act.actionTitle}
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-bold ${getStatusBadgeClass(
                        act.status
                      )}`}
                    >
                      {getStatusLabelBn(act.status)}
                    </span>
                  </div>

                  {act.publicComment && (
                    <p className="text-xs text-slate-700 leading-relaxed pl-7">{act.publicComment}</p>
                  )}

                  {act.nextSteps && (
                    <p className="text-[11px] text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-2.5 py-1.5 ml-7">
                      <strong>পরবর্তী করণীয়:</strong> {act.nextSteps}
                    </p>
                  )}

                  {act.closingRemarks && (
                    <p className="text-[11px] text-blue-900 bg-blue-50 border border-blue-200 rounded-xl px-2.5 py-1.5 ml-7">
                      <strong>সমাপনী মন্তব্য:</strong> {act.closingRemarks}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pl-7 pt-1 text-[11px] text-slate-400">
                    <span>
                      {act.actorType === 'admin' ? 'হালনাগাদকারী: ' : 'আবেদনকারী: '}
                      {act.actorName}
                    </span>
                    <span className="tabular-nums">{formatBengaliDate(act.createdAt)}</span>
                  </div>
                </li>
              ))}
            </ol>
          ) : bloodDoc?.statusHistory && bloodDoc.statusHistory.length > 0 ? (
            <ol className="space-y-3">
              {bloodDoc.statusHistory.map((item, idx) => (
                <li
                  key={`${item.updatedAt}_${idx}`}
                  className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      {toBengaliNumber(idx + 1)}. {item.labelBn || getStatusLabelBn(item.status)}
                    </span>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {formatBengaliDate(item.updatedAt)}
                    </span>
                  </div>
                  {item.note && <p className="text-xs text-slate-700">{item.note}</p>}
                  {item.updatedByName && (
                    <p className="text-[11px] text-slate-400">হালনাগাদকারী: {item.updatedByName}</p>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <strong className="text-slate-900">১. আবেদন জমা হয়েছে</strong>
                <span className="text-slate-500 tabular-nums">
                  {submittedDate ? formatBengaliDate(submittedDate) : 'সদ্য জমা'}
                </span>
              </div>
              <p className="text-slate-600">
                বর্তমান অবস্থা: <strong>{getStatusLabelBn(currentStatus)}</strong>। অ্যাডমিন কোনো পদক্ষেপ নিলে সাথে সাথে এখানে যুক্ত হবে।
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
