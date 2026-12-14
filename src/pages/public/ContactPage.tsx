import React from 'react';
import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { toBengaliNumber } from '../../utils/logic';

export const ContactPage: React.FC = () => {
  const { contactSettings, moduleLoading } = useApp();
  const isLoading = Boolean(moduleLoading.settings && !contactSettings.hotlineNumber);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-2">
        <p className="text-xs font-bold text-emerald-700">যোগাযোগ</p>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">কেন্দ্রীয় কার্যালয় ও জরুরি যোগাযোগ</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <MapPin className="w-5 h-5" />
          </div>
          <h2 className="text-sm font-bold text-slate-900">কেন্দ্রীয় ঠিকানা</h2>
          {isLoading ? (
            <div className="h-4 w-40 bg-slate-200 rounded animate-pulse" />
          ) : (
            <p className="text-sm text-slate-600 leading-relaxed">
              {contactSettings.centralOfficeAddress}
            </p>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
            <Phone className="w-5 h-5" />
          </div>
          <h2 className="text-sm font-bold text-slate-900">জরুরি হটলাইন</h2>
          {isLoading ? (
            <div className="h-5 w-32 bg-slate-200 rounded animate-pulse" />
          ) : (
            <a
              href={`tel:${contactSettings.hotlineNumber.replace(/[^0-9+]/g, '')}`}
              className="text-base font-bold text-emerald-700 hover:underline block tabular-nums"
            >
              {toBengaliNumber(contactSettings.hotlineNumber)}
            </a>
          )}
          <p className="text-xs text-slate-500">রক্তদান ও জরুরি মানবিক সহায়তার জন্য</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <Mail className="w-5 h-5" />
          </div>
          <h2 className="text-sm font-bold text-slate-900">অফিসিয়াল ইমেইল</h2>
          {isLoading ? (
            <div className="h-4 w-44 bg-slate-200 rounded animate-pulse" />
          ) : (
            <a href={`mailto:${contactSettings.email}`} className="text-sm font-semibold text-slate-800 hover:underline break-all">
              {contactSettings.email}
            </a>
          )}
        </div>
      </div>

      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-bold text-emerald-950 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <span>জরুরি মানবিক সহায়তার আবেদন করতে চান?</span>
          </p>
          <p className="text-xs text-emerald-800">
            চিকিৎসা, খাদ্য বা শিক্ষা সহায়তার জন্য গোপনীয় আবেদন পোর্টাল ব্যবহার করুন।
          </p>
        </div>
        <Link
          to="/assistance"
          className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shrink-0"
        >
          সহায়তা পোর্টালে যান
        </Link>
      </div>
    </div>
  );
};
