import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  Heart,
  Lock,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { GratitudeCardModal } from '../../components/GratitudeCardModal';
import { useApp } from '../../contexts/AppContext';
import { signInWithGoogle } from '../../services/authService';
import { createDonationDoc } from '../../services/firestoreService';
import { DonationRecord } from '../../types';
import { formatTaka, getStatusLabelBn, toBengaliNumber } from '../../utils/logic';

export const DonatePage: React.FC = () => {
  const { firebaseUser, paymentAccounts, donations, addToast, moduleLoading } = useApp();
  const activeAccounts = useMemo(
    () => paymentAccounts.filter((p) => p.isActive),
    [paymentAccounts]
  );
  const accountsLoading = Boolean(moduleLoading.payment_accounts && paymentAccounts.length === 0);

  const [donorName, setDonorName] = useState(firebaseUser?.displayName || '');
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState(activeAccounts[0]?.name || '');
  const [senderAccountNumber, setSenderAccountNumber] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [purpose, setPurpose] = useState('সাধারণ কল্যাণ তহবিল');
  const [notes, setNotes] = useState('');
  const [publicRecognitionConsent, setPublicRecognitionConsent] = useState(false);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedGratitude, setSelectedGratitude] = useState<DonationRecord | null>(null);

  useEffect(() => {
    if (activeAccounts.length > 0 && !activeAccounts.some((acc) => acc.name === paymentMethod)) {
      setPaymentMethod(activeAccounts[0].name);
    }
  }, [activeAccounts, paymentMethod]);

  const myDonations = useMemo(() => {
    if (!firebaseUser) return [];
    return donations.filter((d) => d.donorUid === firebaseUser.uid);
  }, [donations, firebaseUser]);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      addToast({ type: 'success', title: 'অ্যাকাউন্ট নম্বর কপি করা হয়েছে', message: text });
    } catch {
      addToast({ type: 'info', title: 'নম্বর', message: text });
    }
  };

  const handleQuickSignIn = async () => {
    try {
      const user = await signInWithGoogle();
      if (!user) return;
      if (!donorName && user.displayName) setDonorName(user.displayName);
      addToast({ type: 'success', title: 'সাইন-ইন সম্পন্ন হয়েছে', message: 'এখন আপনি নিরাপদে অনুদানের তথ্য জমা দিতে পারবেন।' });
    } catch (err) {
      addToast({ type: 'error', title: 'সাইন-ইন ব্যর্থ হয়েছে', message: err instanceof Error ? err.message : '' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      addToast({ type: 'warning', title: 'প্রথমে সাইন-ইন করুন', message: 'নিরাপদ রেকর্ড ও রসিদ ট্র্যাকিংয়ের জন্য সাইন-ইন প্রয়োজন।' });
      return;
    }

    const numAmount = Number(amount);
    if (!donorName.trim() || !phone.trim() || !numAmount || numAmount < 10 || !transactionId.trim() || !senderAccountNumber.trim()) {
      addToast({ type: 'error', title: 'তথ্য অসম্পূর্ণ', message: 'অনুগ্রহ করে সকল আবশ্যক ঘর সঠিকভাবে পূরণ করুন (সর্বনিম্ন ১০ টাকা)।' });
      return;
    }

    setSubmitting(true);
    try {
      await createDonationDoc({
        donorUid: firebaseUser.uid,
        donorName: donorName.trim(),
        phone: phone.trim(),
        amount: numAmount,
        paymentMethod: paymentMethod || activeAccounts[0]?.name || 'বিকাশ',
        transactionId: transactionId.trim(),
        senderAccountNumber: senderAccountNumber.trim(),
        paymentDate,
        purpose,
        notes: notes.trim(),
        publicRecognitionConsent,
        isAnonymous,
      });

      addToast({
        type: 'success',
        title: 'অনুদানের তথ্য সফলভাবে জমা হয়েছে',
        message: 'অর্থ এডমিন যাচাই করার পর আপনার অনুদান অনুমোদিত হবে ও সনদপত্র প্রস্তুত হবে।',
      });

      setAmount('');
      setSenderAccountNumber('');
      setTransactionId('');
      setNotes('');
    } catch (err) {
      addToast({
        type: 'error',
        title: 'অনুদান জমা দিতে সমস্যা হয়েছে',
        message: err instanceof Error ? err.message : 'পুনরায় চেষ্টা করুন।',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      <div className="bg-emerald-900 text-white rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-emerald-200 text-xs font-bold">
            <Heart className="w-4 h-4" />
            <span>মানবকল্যাণে আপনার সাদকা ও অনুদান</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold">সাউদাস মানবিক তহবিলে অনুদান করুন</h1>
          <p className="text-sm text-emerald-100 leading-relaxed">
            আপনার প্রতিটি দান অসহায় পরিবারের খাদ্য, চিকিৎসা, শিক্ষা ও জরুরি ত্রাণ কার্যক্রমে ব্যয় হয়। দাতার সকল ব্যক্তিগত তথ্য ও লেনদেন নম্বর সম্পূর্ণ গোপনীয় রাখা হয়।
          </p>
        </div>

        <div className="bg-emerald-950/60 border border-emerald-700 rounded-2xl p-4 text-xs space-y-1.5 max-w-xs">
          <p className="font-bold text-amber-300 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>১০০% গোপনীয়তা নীতি</span>
          </p>
          <p className="text-emerald-100 leading-relaxed">
            আপনার মোবাইল নম্বর, প্রেরকের অ্যাকাউন্ট নম্বর ও ট্রানজেকশন আইডি জনসম্মুখে কখনো প্রকাশ করা হয় না। শুধুমাত্র অর্থ এডমিন যাচাইয়ের জন্য তা দেখেন।
          </p>
        </div>
      </div>

      {/* Dynamic Active Payment Accounts */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">অফিসিয়াল অনুদান গ্রহণের মাধ্যমসমূহ</h2>
        {accountsLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="bg-white border border-slate-200 rounded-2xl p-5 animate-pulse space-y-3">
                <div className="h-4 w-24 bg-emerald-100 rounded" />
                <div className="h-10 bg-slate-100 rounded-xl" />
                <div className="h-3 w-3/4 bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {activeAccounts.map((acc) => {
              const isBank = acc.type === 'bank';
              return (
                <div key={acc.id} className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-emerald-700 font-bold text-sm">
                      {isBank ? <Building2 className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
                      <span>{acc.name}</span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-slate-900 text-sm break-all">
                        {acc.accountNumber}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(acc.accountNumber)}
                        className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 cursor-pointer shrink-0"
                        aria-label={`${acc.name} নম্বর কপি করুন`}
                        title="নম্বর কপি করুন"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>
                    {acc.accountHolder && (
                      <p className="text-xs font-semibold text-slate-700">হিসাবধারী: {acc.accountHolder}</p>
                    )}
                    {acc.branch && <p className="text-xs text-slate-500">শাখা: {acc.branch}</p>}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-2">
                    {acc.instructions}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Donation Verification Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="text-xl font-bold text-slate-900">অনুদান জমা ও যাচাই ফর্ম</h2>
            <p className="text-xs text-slate-500 mt-1">
              টাকা পাঠানোর পর নিচের ফর্মে ট্রানজেকশন আইডি জমা দিন।
            </p>
          </div>

          {!firebaseUser && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-amber-900 space-y-0.5">
                <p className="font-bold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  <span>গোপনীয় অনুদান জমা ও স্ট্যাটাস ট্র্যাক করতে সাইন-ইন প্রয়োজন</span>
                </p>
                <p>আপনার অনুদানের তথ্য সুরক্ষিত রাখতে Google অ্যাকাউন্ট দিয়ে দ্রুত সাইন-ইন করুন।</p>
              </div>
              <button
                type="button"
                onClick={handleQuickSignIn}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shrink-0 cursor-pointer"
              >
                Google দিয়ে সাইন-ইন
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">দাতার পূর্ণ নাম *</label>
                <input
                  type="text"
                  required
                  value={donorName}
                  onChange={(e) => setDonorName(e.target.value)}
                  placeholder="আপনার নাম লিখুন"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">মোবাইল নম্বর (গোপনীয়) *</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">অনুদানের পরিমাণ (টাকা) *</label>
                <input
                  type="number"
                  min={10}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="উদা: ১০০০"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">পেমেন্ট মাধ্যম *</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {activeAccounts.map((acc) => (
                    <option key={acc.id} value={acc.name}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">প্রেরকের নম্বর / হিসাব *</label>
                <input
                  type="text"
                  required
                  value={senderAccountNumber}
                  onChange={(e) => setSenderAccountNumber(e.target.value)}
                  placeholder="যে নম্বর থেকে পাঠিয়েছেন"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">ট্রানজেকশন আইডি (TrxID) *</label>
                <input
                  type="text"
                  required
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  placeholder="উদা: 8N7A6B5C4D"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">লেনদেনের তারিখ *</label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">অনুদানের খাত</label>
                <select
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="সাধারণ কল্যাণ তহবিল">সাধারণ কল্যাণ তহবিল</option>
                  <option value="বন্যা ও দুর্যোগ ত্রাণ তহবিল">বন্যা ও দুর্যোগ ত্রাণ তহবিল</option>
                  <option value="চিকিৎসা সহায়তা তহবিল">চিকিৎসা সহায়তা তহবিল</option>
                  <option value="শিক্ষা উপকরণ ও বৃত্তি">শিক্ষা উপকরণ ও বৃত্তি</option>
                  <option value="জরুরি রক্তদান তহবিল">জরুরি রক্তদান তহবিল</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">অতিরিক্ত মন্তব্য (ঐচ্ছিক)</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="বিশেষ কোনো নির্দেশনা থাকলে লিখুন..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-2 pt-1 text-xs text-slate-700">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span>আমার নাম সম্পূর্ণ গোপন রাখুন (Anonymous Donor)</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={publicRecognitionConsent}
                  onChange={(e) => setPublicRecognitionConsent(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span>যাচাইয়ের পর সম্মাননা পত্রে আমার নাম প্রদর্শনের সম্মতি দিচ্ছি</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting || !firebaseUser}
              className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-bold transition cursor-pointer"
            >
              {submitting ? 'জমা দেওয়া হচ্ছে...' : 'অনুদানের তথ্য জমা দিন'}
            </button>
          </form>
        </div>

        {/* Signed-in User's Private Donation History ONLY */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-emerald-700" />
              <h2 className="text-lg font-bold text-slate-900">আপনার জমাকৃত অনুদানসমূহ</h2>
            </div>

            {!firebaseUser ? (
              <p className="text-sm text-slate-500 leading-relaxed">
                সাইন-ইন করলে শুধুমাত্র আপনার নিজের জমাকৃত অনুদানের যাচাই অবস্থা ও ডিজিটাল কৃতজ্ঞতা সনদপত্র এখানে দেখতে পাবেন। অন্য কোনো দাতার তথ্য এখানে প্রদর্শিত হয় না।
              </p>
            ) : myDonations.length === 0 ? (
              <p className="text-sm text-slate-500">আপনি এখনো কোনো অনুদানের তথ্য জমা দেননি।</p>
            ) : (
              <div className="space-y-3">
                {myDonations.map((don) => (
                  <div key={don.id} className="border border-slate-200 rounded-2xl p-4 space-y-2 bg-slate-50/70">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-bold text-emerald-800 tabular-nums">
                        {formatTaka(don.amount)}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          don.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : don.status === 'rejected'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {getStatusLabelBn(don.status)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 font-medium">{don.purpose}</p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      TrxID: {don.transactionId} • {toBengaliNumber(don.paymentDate)}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSelectedGratitude(don)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline pt-1 cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>কৃতজ্ঞতা সনদ দেখুন / ডাউনলোড</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 space-y-2 text-xs text-emerald-900">
            <p className="font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span>হিসাবের স্বচ্ছতা</span>
            </p>
            <p className="leading-relaxed">
              সকল অনুদান কোষাধ্যক্ষ ও অর্থ এডমিন কর্তৃক ব্যাংক/মোবাইল ব্যাংকিং স্টেটমেন্টের সাথে মিলিয়ে যাচাই করার পর চূড়ান্ত হিসেবে যুক্ত হয়।
            </p>
          </div>
        </div>
      </div>

      {selectedGratitude && (
        <GratitudeCardModal
          donation={selectedGratitude}
          onClose={() => setSelectedGratitude(null)}
        />
      )}
    </div>
  );
};
