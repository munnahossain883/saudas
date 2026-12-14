import React from 'react';
import { ShieldCheck } from 'lucide-react';

export const PrivacyPage: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-10 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">গোপনীয়তা নীতিমালা (Privacy Policy)</h1>
            <p className="text-xs text-slate-500">সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস</p>
          </div>
        </div>

        <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">১. ব্যক্তিগত তথ্যের সুরক্ষা</h2>
            <p>
              সাউদাস সদস্যদের মোবাইল নম্বর, ঠিকানা, জন্মতারিখ ও ব্যক্তিগত তথ্য পৃথক সংরক্ষিত ডাটাবেজে রাখা হয়। কোনো সদস্য স্পষ্টভাবে সম্মতি (Public Contact Consent) প্রদান না করলে তার ফোন নম্বর পাবলিক ডিরেক্টরিতে প্রকাশ করা হয় না।
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">২. দাতা ও অনুদানের তথ্যের গোপনীয়তা</h2>
            <p>
              অনুদানকারীর মোবাইল নম্বর, প্রেরকের অ্যাকাউন্ট নম্বর, ট্রানজেকশন আইডি এবং লেনদেনের তারিখ সম্পূর্ণ গোপন রাখা হয়। অনুমোদিত অর্থ এডমিন এবং সংশ্লিষ্ট দাতা নিজে ছাড়া অন্য কোনো সদস্য বা দর্শক এই তথ্য দেখতে পারেন না।
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">৩. মানবিক সহায়তার আবেদন ও মর্যাদা রক্ষা</h2>
            <p>
              সহায়তা প্রার্থীদের আবেদনপত্র, নথিপত্র ও ছবি কেবল যাচাইকারী এডমিনদের জন্য সীমাবদ্ধ। উপকারভোগীর সম্মতি ছাড়া কোনো ছবি গ্যালারিতে প্রকাশ করা হয় না।
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
