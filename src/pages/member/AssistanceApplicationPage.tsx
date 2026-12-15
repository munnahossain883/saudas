import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  HandHeart,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { ImageUploadField } from '../../components/ImageUploadField';
import { useApp } from '../../contexts/AppContext';
import { signInWithGoogle } from '../../services/authService';
import { createAssistanceApplicationDoc } from '../../services/firestoreService';
import { AssistanceCategory } from '../../types';
import {
  formatBengaliDate,
  formatTaka,
  getAssistanceCategoryLabelBn,
  getStatusLabelBn,
} from '../../utils/logic';

export const AssistanceApplicationPage: React.FC = () => {
  const {
    firebaseUser,
    isApprovedMember,
    ownUserAccount,
    assistanceApplications,
    currentMemberProfile,
    addToast,
  } = useApp();
  const navigate = useNavigate();

  const [applicantName, setApplicantName] = useState(
    currentMemberProfile?.name || ownUserAccount?.displayName || firebaseUser?.displayName || ''
  );
  const [contactPhone, setContactPhone] = useState(currentMemberProfile?.phone || '');
  const [address, setAddress] = useState(currentMemberProfile?.address || '');
  const [area, setArea] = useState(currentMemberProfile?.area || '');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [category, setCategory] = useState<AssistanceCategory>('medical');
  const [requestedAmount, setRequestedAmount] = useState('');
  const [supportDetails, setSupportDetails] = useState('');
  const [description, setDescription] = useState('');
  const [documentUrl, setDocumentUrl] = useState('');
  const [uploadBusy, setUploadBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const todayIso = new Date().toISOString().slice(0, 10);

  const myApplications = useMemo(() => {
    if (!firebaseUser) return [];
    return assistanceApplications
      .filter((a) => a.applicantUid === firebaseUser.uid)
      .slice()
      .sort((a, b) => (b.createdAt || b.submittedDate || '').localeCompare(a.createdAt || a.submittedDate || ''));
  }, [assistanceApplications, firebaseUser]);

  const handleQuickSignIn = async () => {
    try {
      const user = await signInWithGoogle();
      if (!user) return;
      if (!applicantName && user.displayName) setApplicantName(user.displayName);
      addToast({ type: 'success', title: 'Google সাইন-ইন সম্পন্ন হয়েছে' });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'সাইন-ইন ব্যর্থ',
        message: err instanceof Error ? err.message : '',
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || uploadBusy) return;
    if (!firebaseUser) {
      addToast({
        type: 'warning',
        title: 'প্রথমে Google দিয়ে সাইন-ইন করুন',
        message: 'আবেদনের গোপনীয়তা ও অবস্থা ট্র্যাকিংয়ের জন্য লগইন প্রয়োজন। সদস্য হওয়া বাধ্যতামূলক নয়।',
      });
      return;
    }
    if (!applicantName.trim() || !contactPhone.trim() || !address.trim() || description.trim().length < 10) {
      addToast({
        type: 'error',
        title: 'তথ্য অসম্পূর্ণ',
        message: 'অনুগ্রহ করে নাম, মোবাইল, ঠিকানা ও ন্যূনতম ১০ অক্ষরের বিস্তারিত বিবরণ লিখুন।',
      });
      return;
    }

    setSubmitting(true);
    try {
      const created = await createAssistanceApplicationDoc({
        applicantUid: firebaseUser.uid,
        applicantType: isApprovedMember ? 'member' : 'registered_user',
        applicantMemberId: isApprovedMember ? currentMemberProfile?.memberIdCode || '' : '',
        applicantName: applicantName.trim(),
        contactPhone: contactPhone.trim(),
        address: address.trim(),
        area: area.trim() || address.trim(),
        emergencyContact: emergencyContact.trim(),
        supportDetails: supportDetails.trim(),
        submittedDate: todayIso,
        category,
        requestedAmount: requestedAmount ? Number(requestedAmount) : 0,
        description: description.trim(),
        documentUrl: documentUrl || undefined,
      });

      addToast({
        type: 'success',
        title: 'মানবিক সহায়তার আবেদন জমা হয়েছে',
        message: `আবেদন আইডি: ${created.applicationId} — আপনার ড্যাশবোর্ডে লাইভ অবস্থা দেখতে পাবেন।`,
      });
      navigate(`/my-applications/humanitarian/${created.id}`);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'আবেদন জমা ব্যর্থ',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-emerald-400 text-xs font-bold">
            <HandHeart className="w-4 h-4" />
            <span>মানবিক সহায়তা ও ত্রাণ পোর্টাল</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold">গোপনীয় মানবিক সহায়তার আবেদন</h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            চিকিৎসা, খাদ্য, শিক্ষা বা জরুরি প্রয়োজনে মানবিক সহায়তার জন্য আবেদন করুন।{' '}
            <strong className="text-white">SAUDAS-এর সদস্য হওয়া বাধ্যতামূলক নয়</strong> — যেকোনো ব্যক্তি Google অ্যাকাউন্ট দিয়ে সাইন-ইন করে আবেদন করতে পারেন।
          </p>
        </div>

        <div className="bg-slate-800 border border-slate-700 rounded-2xl p-4 text-xs space-y-1 max-w-xs">
          <p className="font-bold text-emerald-400 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>গোপনীয়তা ও ট্র্যাকিং সুরক্ষা</span>
          </p>
          <p className="text-slate-300">
            আবেদন জমা হলে একটি স্থায়ী আবেদন আইডি (HLP) তৈরি হবে এবং আপনার ড্যাশবোর্ডের "আমার আবেদনসমূহ" থেকে সর্বশেষ অবস্থা দেখতে পাবেন।
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-5">
          {!firebaseUser && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-amber-950 space-y-0.5">
                <p className="font-bold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  <span>আবেদন জমা ও লাইভ অবস্থা জানতে Google দিয়ে সাইন-ইন করুন</span>
                </p>
                <p>সদস্য হওয়ার প্রয়োজন নেই — সাধারণ Google সাইন-ইনই যথেষ্ট।</p>
              </div>
              <button
                type="button"
                onClick={handleQuickSignIn}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer shrink-0 transition"
              >
                Google দিয়ে সাইন-ইন
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  আবেদনকারীর / উপকারভোগীর নাম *
                </label>
                <input
                  type="text"
                  required
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  placeholder="পূর্ণ নাম লিখুন"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  যোগাযোগের মোবাইল নম্বর *
                </label>
                <input
                  type="tel"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">সহায়তার ধরন *</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as AssistanceCategory)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="medical">চিকিৎসা সহায়তা</option>
                  <option value="food">খাদ্য ও বাজার সহায়তা</option>
                  <option value="education">শিক্ষা ও বৃত্তি সহায়তা</option>
                  <option value="financial">আর্থিক পুনর্বাসন সহায়তা</option>
                  <option value="emergency_relief">জরুরি দুর্যোগ ত্রাণ</option>
                  <option value="other">অন্যান্য মানবিক সহায়তা</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  প্রত্যাশিত সহায়তার পরিমাণ (টাকা, ঐচ্ছিক)
                </label>
                <input
                  type="number"
                  min={0}
                  value={requestedAmount}
                  onChange={(e) => setRequestedAmount(e.target.value)}
                  placeholder="উদা: ৫০০০"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">এলাকা / উপজেলা *</label>
                <input
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="উদা: মণিরামপুর, যশোর"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  জরুরি যোগাযোগ / বিকল্প নম্বর (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  placeholder="পরিবারের সদস্য বা বিকল্প নম্বর"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">পূর্ণ ঠিকানা *</label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="গ্রাম/মহল্লা, ইউনিয়ন/ওয়ার্ড, থানা, জেলা"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                কী ধরনের সহায়তা প্রয়োজন (সংক্ষেপে)
              </label>
              <input
                type="text"
                value={supportDetails}
                onChange={(e) => setSupportDetails(e.target.value)}
                placeholder="যেমন: জরুরি ওষুধ ও অপারেশন খরচ / ১ মাসের খাদ্য সামগ্রী"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">সমস্যার বিস্তারিত বিবরণ *</label>
              <textarea
                rows={4}
                required
                minLength={10}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="বর্তমান পরিস্থিতি ও কেন সহায়তা প্রয়োজন তা বিস্তারিত লিখুন (অন্তত ১০ অক্ষর)..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <ImageUploadField
              label="প্রমাণপত্র / প্রেসক্রিপশন ছবি (ঐচ্ছিক)"
              hint={`রোগীর প্রেসক্রিপশন বা সহায়ক কাগজপত্রের পরিষ্কার ছবি • আবেদনের তারিখ: ${formatBengaliDate(todayIso)}`}
              folder="assistance"
              previewVariant="card"
              value={documentUrl}
              onChange={setDocumentUrl}
              onBusyChange={setUploadBusy}
              disabled={submitting || !firebaseUser}
            />

            <button
              type="submit"
              disabled={submitting || uploadBusy || !firebaseUser}
              className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-bold cursor-pointer transition"
            >
              {uploadBusy ? 'ছবি আপলোড হচ্ছে...' : submitting ? 'জমা হচ্ছে...' : 'গোপনীয় আবেদন জমা দিন'}
            </button>
          </form>
        </div>

        {/* Own Applications List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-3xl p-6 space-y-4 h-fit">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">আপনার পূর্ববর্তী আবেদনসমূহ</h2>
            {firebaseUser && (
              <Link to="/dashboard" className="text-xs font-bold text-emerald-700 hover:underline">
                সব আবেদন →
              </Link>
            )}
          </div>
          {!firebaseUser ? (
            <p className="text-sm text-slate-500">
              সাইন-ইন করলে শুধুমাত্র আপনার নিজের জমাকৃত সহায়তার আবেদনের অগ্রগতি দেখতে পাবেন।
            </p>
          ) : myApplications.length === 0 ? (
            <p className="text-sm text-slate-500">আপনি এখনো কোনো সহায়তার আবেদন জমা দেননি।</p>
          ) : (
            <div className="space-y-3">
              {myApplications.map((app) => (
                <div key={app.id} className="border border-slate-200 rounded-2xl p-4 space-y-2 bg-slate-50/70">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-bold text-slate-900 block">
                        {getAssistanceCategoryLabelBn(app.category)}
                      </span>
                      {app.applicationId && (
                        <span className="font-mono text-[11px] text-slate-500">{app.applicationId}</span>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                      <CheckCircle2 className="w-3 h-3" />
                      {getStatusLabelBn(app.status)}
                    </span>
                  </div>
                  {app.requestedAmount ? (
                    <p className="text-xs font-bold text-emerald-700 tabular-nums">
                      প্রত্যাশিত পরিমাণ: {formatTaka(app.requestedAmount)}
                    </p>
                  ) : null}
                  <p className="text-xs text-slate-600 line-clamp-2">{app.description}</p>
                  {app.reviewerNotes && (
                    <p className="text-xs bg-white border border-slate-200 rounded-xl p-2.5 text-slate-800">
                      <strong>পর্যালোচনা মন্তব্য:</strong> {app.reviewerNotes}
                    </p>
                  )}
                  <Link
                    to={`/my-applications/humanitarian/${app.id}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>বিস্তারিত ও টাইমলাইন দেখুন</span>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
