import React from 'react';
import { FileText } from 'lucide-react';

export const TermsPage: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-10 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">ব্যবহারের শর্তাবলি ও আচরণবিধি</h1>
            <p className="text-xs text-slate-500">সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস</p>
          </div>
        </div>

        <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">১. সদস্যপদ ও শৃঙ্খলা</h2>
            <p>
              সাউদাস-এর সকল সদস্যকে অরাজনৈতিক, মানবিক ও শৃঙ্খলাপূর্ণ আচরণ বজায় রাখতে হবে। ভুয়া তথ্য প্রদান, অনৈতিক আচরণ বা সংস্থার নিয়ম ভঙ্গ করলে এডমিন পরিষদ সদস্যপদ স্থগিত বা বাতিল করার অধিকার রাখে।
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">২. রক্তদান ও জরুরি তথ্য</h2>
            <p>
              জরুরি রক্তের অনুরোধে রোগীর প্রকৃত অবস্থা ও সঠিক হাসপাতাল তথ্য দিতে হবে। ভুল বা বিভ্রান্তিকর রক্তের অনুরোধ অনুমোদন করা হবে না।
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">৩. কমিউনিটি মেসেঞ্জার নীতিমালা</h2>
            <p>
              সদস্য মেসেঞ্জার কেবল মানবিক সমন্বয়, রক্তদান ও সাংগঠনিক আলোচনার জন্য উন্মুক্ত। কোনো অশালীন বক্তব্য বা স্প্যামিং করলে বার্তাটি মডারেট বা অ্যাকাউন্ট স্থগিত করা হতে পারে।
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
