import React from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Compass, Droplet, Eye, HandHeart, Stethoscope } from 'lucide-react';

export const MissionPage: React.FC = () => {
  const pillars = [
    {
      icon: Droplet,
      title: '১. জরুরি রক্তদান ও জীবন রক্ষা',
      text: 'স্বেচ্ছায় রক্তদাতাদের একটি যাচাইকৃত ডাটাবেজ পরিচালনা করে জরুরি অপারেশন, প্রসূতি মা ও থ্যালাসেমিয়া রোগীদের জন্য দ্রুত রক্ত নিশ্চিত করা।',
    },
    {
      icon: HandHeart,
      title: '২. খাদ্য ও দুর্যোগকালীন ত্রাণ সহায়তা',
      text: 'বন্যা, শীত ও অপ্রত্যাশিত দুর্যোগে ক্ষতিগ্রস্ত পরিবারগুলোকে জরুরি খাদ্য সামগ্রী, কম্বল ও পুনর্বাসন সহায়তা প্রদান।',
    },
    {
      icon: BookOpen,
      title: '৩. সুবিধাবঞ্চিত শিশুদের শিক্ষা উন্নয়ন',
      text: 'দরিদ্র ও এতিম শিক্ষার্থীদের ঝরে পড়া রোধে বিনামূল্যে বই, খাতা, স্কুল ব্যাগ এবং শিক্ষাবৃত্তির ব্যবস্থা করা।',
    },
    {
      icon: Stethoscope,
      title: '৪. মানবিক চিকিৎসা সহায়তা',
      text: 'অর্থাভাবে চিকিৎসা বঞ্চিত রোগীদের জন্য জরুরি ওষুধ, স্বাস্থ্য ক্যাম্প এবং চিকিৎসা তহবিল সমন্বয় করা।',
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div className="space-y-2">
        <p className="text-xs font-bold text-emerald-700">লক্ষ্য ও উদ্দেশ্য</p>
        <h1 className="text-3xl font-bold text-slate-900">মানবতার কল্যাণে আমাদের দৃষ্টিভঙ্গি ও কর্মপরিকল্পনা</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-emerald-900 text-white rounded-2xl p-7 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">
            <Compass className="w-5 h-5 text-amber-300" />
          </div>
          <h2 className="text-xl font-bold">আমাদের লক্ষ্য (Mission)</h2>
          <p className="text-sm text-emerald-100 leading-relaxed">
            স্থানীয় তরুণ ও সচেতন নাগরিকদের ঐক্যবদ্ধ করে স্বচ্ছতা, দ্রুততা ও মর্যাদার সাথে জরুরি রক্তদান, দারিদ্র্য বিমোচন, শিক্ষা বিস্তার এবং চিকিৎসা সহায়তা পৌঁছে দেওয়া।
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-7 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Eye className="w-5 h-5" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">আমাদের রূপকল্প (Vision)</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            একটি মানবিক, বৈষম্যহীন ও স্বনির্ভর সমাজ গড়ে তোলা — যেখানে কোনো মানুষ রক্তের অভাবে, শিক্ষার সুযোগ থেকে বা ন্যূনতম চিকিৎসা ও খাদ্যের অভাবে কষ্ট পাবে না।
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {pillars.map((item, idx) => {
          const Icon = item.icon;
          return (
            <div key={idx} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">{item.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{item.text}</p>
            </div>
          );
        })}
      </div>

      <div className="bg-slate-100 border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <p className="text-sm font-semibold text-slate-800">
          আপনিও কি সাউদাস-এর একজন স্বেচ্ছাসেবক সদস্য হিসেবে যুক্ত হতে চান?
        </p>
        <Link
          to="/register"
          className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold shrink-0"
        >
          সদস্য হতে আবেদন করুন
        </Link>
      </div>
    </div>
  );
};
