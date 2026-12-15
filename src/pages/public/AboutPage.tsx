import React from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckCircle2, MapPin, ShieldCheck, Users } from 'lucide-react';
import { SAUDAS_MEDIA, SAUDAS_MEDIA_DIMENSIONS } from '../../assets/media';
import { MemberAvatar } from '../../components/MemberAvatar';
import { MemberGridSkeleton } from '../../components/SkeletonCard';
import { useApp } from '../../contexts/AppContext';
import { getOrganizationLeadership, toBengaliNumber } from '../../utils/logic';

export const AboutPage: React.FC = () => {
  const { members, approvedMembersCount, contactSettings, moduleLoading } = useApp();
  const { president, secretary, treasurer } = getOrganizationLeadership(members);
  const membersLoading = Boolean(moduleLoading.members && members.length === 0);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-12">
      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
        <div className="md:col-span-7 space-y-4">
          <p className="text-xs font-bold text-emerald-700">আমাদের পরিচিতি</p>
          <h1 className="text-3xl font-bold text-slate-900">{contactSettings.orgNameBn}</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            <strong>Social Development Aid Organization – SAUDAS</strong> একটি সম্পূর্ণ অলাভজনক, অরাজনৈতিক ও স্বেচ্ছাসেবী সামাজিক কল্যাণ সংগঠন। সমাজের পিছিয়ে পড়া মানুষ, জরুরি রক্তের প্রয়োজনে থাকা রোগী, সুবিধাবঞ্চিত শিশু এবং প্রাকৃতিক দুর্যোগে ক্ষতিগ্রস্ত মানুষের পাশে দাঁড়াতে আমাদের স্বেচ্ছাসেবী পরিবার নিয়োজিত।
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/mission"
              className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800"
            >
              লক্ষ্য ও উদ্দেশ্য পড়ুন
            </Link>
            <Link
              to="/members"
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50"
            >
              সদস্য ডিরেক্টরি ({membersLoading ? '...' : toBengaliNumber(approvedMembersCount)})
            </Link>
          </div>
        </div>
        <div className="md:col-span-5">
          <img
            src={SAUDAS_MEDIA.educationAid}
            alt="সাউদাস শিক্ষা ও সামাজিক কার্যক্রম"
            width={SAUDAS_MEDIA_DIMENSIONS.card.width}
            height={SAUDAS_MEDIA_DIMENSIONS.card.height}
            loading="eager"
            decoding="async"
            className="w-full aspect-4/3 object-cover rounded-2xl border border-slate-200"
          />
        </div>
      </div>

      <section className="space-y-5">
        <h2 className="text-xl font-bold text-slate-900">কেন্দ্রীয় কার্যনির্বাহী নেতৃত্ব</h2>
        {membersLoading ? (
          <MemberGridSkeleton count={3} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[president, secretary, treasurer].map((leader) => (
              <div key={leader.id} className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3">
                <MemberAvatar
                  src={leader.photo}
                  thumbUrl={leader.photoThumbUrl}
                  name={leader.name}
                  version={leader.photoUpdatedAt}
                  className="w-20 h-20 rounded-2xl object-cover mx-auto border border-emerald-200 bg-slate-100"
                />
                <div>
                  <h3 className="text-base font-bold text-slate-900">{leader.name}</h3>
                  <p className="text-xs font-semibold text-emerald-700">{leader.designation}</p>
                  <p className="text-xs text-slate-500 mt-1 flex items-center justify-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{leader.area}</span>
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-4">
        <h2 className="text-xl font-bold text-slate-900">সাংগঠনিক মূল্যবোধ ও স্বচ্ছতা</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-700">
          {[
            { icon: ShieldCheck, title: 'দাতা ও উপকারভোগীর গোপনীয়তা', desc: 'সকল অনুদান ও মানবিক সহায়তার আবেদন সর্বোচ্চ গোপনীয়তা ও মর্যাদার সাথে সংরক্ষণ করা হয়।' },
            { icon: CheckCircle2, title: 'যাচাইকৃত আর্থিক তহবিল', desc: 'প্রতিটি অনুদান ও ব্যয় অনুমোদিত অর্থ এডমিনের মাধ্যমে যাচাই ও অডিট লগে লিপিবদ্ধ হয়।' },
            { icon: Users, title: 'সুশৃঙ্খল স্বেচ্ছাসেবক নেটওয়ার্ক', desc: 'কেন্দ্রীয় পরিষদ ও এলাকার সদস্যদের সমন্বয়ে দ্রুত ফিল্ড কার্যক্রম পরিচালনা।' },
            { icon: Award, title: 'অরাজনৈতিক মানবিক সেবা', desc: 'ধর্ম-বর্ণ নির্বিশেষে কেবল মানবতার কল্যাণে আমাদের সকল সামাজিক প্রকল্প পরিচালিত।' },
          ].map((item, idx) => {
            const Icon = item.icon;
            return (
              <div key={idx} className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 border border-slate-100">
                <Icon className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-bold text-slate-900">{item.title}</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
