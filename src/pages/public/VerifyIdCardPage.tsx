import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertOctagon,
  ArrowLeft,
  BadgeCheck,
  Building2,
  Calendar,
  Clock,
  Loader2,
  Lock,
  MapPin,
  PauseCircle,
  Phone,
  QrCode,
  Search,
  ShieldBan,
  ShieldCheck,
  ShieldX,
  UserCheck,
} from 'lucide-react';
import { MemberAvatar } from '../../components/MemberAvatar';
import { WhatsAppIcon } from '../../components/MemberContactActions';
import { fetchPublicCardVerification } from '../../services/firestoreService';
import { IdCardValidityStatus, PublicIdCardVerification } from '../../types';
import {
  evaluateIdCardValidity,
  extractVerificationTokenFromInput,
  formatBengaliDate,
  getStatusLabelBn,
  getVisibleVerificationPhone,
  getVisibleVerificationWhatsAppUrl,
} from '../../utils/logic';

interface ValidityPresentation {
  badgeLabel: string;
  headline: string;
  message: string;
  shortStatusLabel: string;
  wrapperClass: string;
  iconBgClass: string;
  badgeClass: string;
  headingClass: string;
  bodyClass: string;
  valueTextClass: string;
}

const getValidityPresentation = (validity: IdCardValidityStatus): ValidityPresentation => {
  switch (validity) {
    case 'valid':
      return {
        badgeLabel: 'বৈধ ও সক্রিয় (Valid & Active)',
        headline: 'এই ডিজিটাল সদস্য আইডি কার্ডটি বৈধ',
        message: 'সদস্যের পরিচয় ও আইডি কার্ড বৈধ এবং সক্রিয়।',
        shortStatusLabel: 'বৈধ ও সক্রিয় (Valid)',
        wrapperClass: 'bg-emerald-50 border-emerald-200',
        iconBgClass: 'bg-emerald-700 text-white',
        badgeClass: 'bg-emerald-700 text-white',
        headingClass: 'text-emerald-950',
        bodyClass: 'text-emerald-900',
        valueTextClass: 'text-emerald-700',
      };
    case 'expired':
      return {
        badgeLabel: 'মেয়াদোত্তীর্ণ (Expired)',
        headline: 'আইডি কার্ডের মেয়াদ শেষ হয়েছে',
        message: 'আইডি কার্ডের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে নবায়নের জন্য সংস্থার প্রশাসনের সাথে যোগাযোগ করুন।',
        shortStatusLabel: 'মেয়াদোত্তীর্ণ (Expired)',
        wrapperClass: 'bg-orange-50 border-orange-200',
        iconBgClass: 'bg-orange-600 text-white',
        badgeClass: 'bg-orange-600 text-white',
        headingClass: 'text-orange-950',
        bodyClass: 'text-orange-900',
        valueTextClass: 'text-orange-700',
      };
    case 'suspended':
      return {
        badgeLabel: 'সাময়িক স্থগিত (Suspended)',
        headline: 'সদস্যপদ বা আইডি কার্ড সাময়িকভাবে স্থগিত',
        message: 'সদস্যপদ বা আইডি কার্ড সাময়িকভাবে স্থগিত।',
        shortStatusLabel: 'সাময়িক স্থগিত (Suspended)',
        wrapperClass: 'bg-amber-50 border-amber-200',
        iconBgClass: 'bg-amber-600 text-white',
        badgeClass: 'bg-amber-600 text-white',
        headingClass: 'text-amber-950',
        bodyClass: 'text-amber-900',
        valueTextClass: 'text-amber-700',
      };
    case 'revoked':
      return {
        badgeLabel: 'বাতিলকৃত (Revoked)',
        headline: 'আইডি কার্ড বাতিল করা হয়েছে',
        message: 'আইডি কার্ড বাতিল করা হয়েছে।',
        shortStatusLabel: 'বাতিলকৃত (Revoked)',
        wrapperClass: 'bg-red-50 border-red-200',
        iconBgClass: 'bg-red-600 text-white',
        badgeClass: 'bg-red-600 text-white',
        headingClass: 'text-red-950',
        bodyClass: 'text-red-900',
        valueTextClass: 'text-red-700',
      };
    case 'invalid':
    default:
      return {
        badgeLabel: 'অবৈধ / যাচাইযোগ্য নয় (Invalid)',
        headline: 'QR Code বা Member ID সঠিক নয়',
        message: 'QR Code বা Member ID সঠিক নয় অথবা যাচাই করা যাচ্ছে না।',
        shortStatusLabel: 'বৈধ নয় (Invalid)',
        wrapperClass: 'bg-slate-100 border-slate-300',
        iconBgClass: 'bg-slate-800 text-white',
        badgeClass: 'bg-slate-800 text-white',
        headingClass: 'text-slate-900',
        bodyClass: 'text-slate-700',
        valueTextClass: 'text-slate-700',
      };
  }
};

export const VerifyIdCardPage: React.FC = () => {
  const { token: paramToken } = useParams<{ token?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const queryToken = searchParams.get('token') || '';
  const activeToken = (paramToken || queryToken).trim();

  const [loading, setLoading] = useState(Boolean(activeToken));
  const [verification, setVerification] = useState<PublicIdCardVerification | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [manualToken, setManualToken] = useState(activeToken);

  useEffect(() => {
    let active = true;
    if (!activeToken) {
      setLoading(false);
      setVerification(null);
      setErrorMsg('');
      return;
    }

    setManualToken(activeToken);
    setLoading(true);
    setErrorMsg('');

    fetchPublicCardVerification(activeToken)
      .then((res) => {
        if (!active) return;
        setVerification(res);
      })
      .catch(() => {
        if (!active) return;
        setVerification(null);
        setErrorMsg('সার্ভার থেকে যাচাইকরণ তথ্য আনতে সাময়িক সমস্যা হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeToken]);

  const validity: IdCardValidityStatus = evaluateIdCardValidity(verification);
  const presentation = getValidityPresentation(validity);
  const visiblePhone = validity !== 'invalid' ? getVisibleVerificationPhone(verification) : '';
  const visibleWhatsappUrl =
    validity !== 'invalid' ? getVisibleVerificationWhatsAppUrl(verification) : '';
  const showMemberCard = validity !== 'invalid' && verification !== null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const extracted = extractVerificationTokenFromInput(manualToken);
    if (!extracted) return;
    navigate(`/verify-card/${encodeURIComponent(extracted)}`);
  };

  return (
    <div className="max-w-xl mx-auto px-3.5 sm:px-6 py-7 sm:py-12 space-y-5">
      <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
        {/* Official Header */}
        <div className="bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-900 text-white px-5 py-6 text-center space-y-2 border-b-2 border-amber-400">
          <div className="w-12 h-12 rounded-2xl bg-white/10 border border-emerald-300/30 mx-auto flex items-center justify-center">
            <QrCode className="w-6 h-6 text-emerald-200" />
          </div>
          <p className="text-xs font-bold text-amber-300">অফিসিয়াল কিউআর কার্ড যাচাইকরণ</p>
          <h1 className="text-lg sm:text-xl font-bold text-white">
            সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস
          </h1>
          <p className="text-xs text-emerald-100">
            গোপনীয়তা-সুরক্ষিত ডিজিটাল পরিচয়পত্র বৈধতা যাচাই পোর্টাল
          </p>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-7 space-y-5">
          {!activeToken ? (
            <div className="text-center space-y-4 py-2">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-600 mx-auto flex items-center justify-center">
                <Search className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-lg font-bold text-slate-900">যাচাইকরণ টোকেন প্রদান করুন</h2>
                <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                  ডিজিটাল আইডি কার্ডের কিউআর কোড স্ক্যান করুন অথবা যাচাইকরণ টোকেন বা যাচাই লিংক নিচে পেস্ট করুন।
                </p>
              </div>
              <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <input
                  type="text"
                  value={manualToken}
                  onChange={(e) => setManualToken(e.target.value)}
                  placeholder="saudas_tk_... অথবা যাচাই লিংক"
                  aria-label="যাচাইকরণ টোকেন"
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  যাচাই করুন
                </button>
              </form>
            </div>
          ) : loading ? (
            <div className="py-12 text-center space-y-3" data-testid="card-verification-loading">
              <Loader2 className="w-9 h-9 text-emerald-700 animate-spin mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                ডিজিটাল আইডি কার্ডের বৈধতা যাচাই করা হচ্ছে...
              </p>
            </div>
          ) : errorMsg ? (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-5 text-center space-y-3">
              <AlertOctagon className="w-8 h-8 text-red-600 mx-auto" />
              <p className="text-sm font-bold text-red-800">{errorMsg}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                পুনরায় চেষ্টা করুন
              </button>
            </div>
          ) : (
            <div className="space-y-5" data-testid="card-verification-result" data-validity={validity}>
              {/* 1. Verification Status Banner (5 Distinct States) */}
              <div className={`border rounded-2xl p-5 text-center space-y-2.5 ${presentation.wrapperClass}`}>
                <div
                  className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center ${presentation.iconBgClass}`}
                >
                  {validity === 'valid' && <ShieldCheck className="w-6 h-6" />}
                  {validity === 'expired' && <Clock className="w-6 h-6" />}
                  {validity === 'suspended' && <PauseCircle className="w-6 h-6" />}
                  {validity === 'revoked' && <ShieldBan className="w-6 h-6" />}
                  {validity === 'invalid' && <ShieldX className="w-6 h-6" />}
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold ${presentation.badgeClass}`}
                >
                  {validity === 'valid' && <BadgeCheck className="w-3.5 h-3.5" />}
                  {presentation.badgeLabel}
                </span>
                <h2 className={`text-base sm:text-lg font-bold ${presentation.headingClass}`}>
                  {presentation.headline}
                </h2>
                <p className={`text-xs sm:text-sm leading-relaxed ${presentation.bodyClass}`}>
                  {presentation.message}
                </p>
              </div>

              {/* Reason callout for suspended / revoked / expired when provided by admin */}
              {(validity === 'suspended' || validity === 'revoked' || validity === 'expired') &&
                verification?.revokedReason && (
                  <div
                    className={`rounded-2xl border p-3.5 text-xs leading-relaxed ${
                      validity === 'suspended'
                        ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                        : validity === 'expired'
                        ? 'bg-orange-50/70 border-orange-200 text-orange-950'
                        : 'bg-red-50/70 border-red-200 text-red-950'
                    }`}
                  >
                    <span className="font-bold">প্রশাসনিক কারণ: </span>
                    {verification.revokedReason}
                  </div>
                )}

              {/* 2. Member Verification Card (Hidden completely when Invalid) */}
              {showMemberCard && verification && (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                  {/* Profile Header */}
                  <div className="p-4 sm:p-5 bg-white border-b border-slate-200 flex items-center gap-3.5 sm:gap-4">
                    <MemberAvatar
                      src={verification.photo}
                      thumbUrl={verification.photoThumbUrl}
                      name={verification.fullName || verification.memberIdCode || 'SAUDAS'}
                      version={verification.photoUpdatedAt}
                      alt={verification.fullName || 'সদস্যের ছবি'}
                      className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover border-2 border-emerald-600 bg-slate-100 shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold font-mono tabular-nums">
                          {verification.memberIdCode}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                            verification.memberStatus === 'suspended'
                              ? 'bg-amber-100 text-amber-800'
                              : verification.memberStatus === 'expired'
                              ? 'bg-orange-100 text-orange-800'
                              : verification.memberStatus === 'banned'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          <UserCheck className="w-3 h-3" />
                          সদস্যপদ: {getStatusLabelBn(verification.memberStatus || 'approved')}
                        </span>
                      </div>
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 break-words">
                        {verification.fullName || 'SAUDAS নিবন্ধিত সদস্য'}
                      </h3>
                      <p className="text-xs sm:text-sm font-semibold text-emerald-800">
                        {verification.designation || 'সদস্য'}
                      </p>
                    </div>
                  </div>

                  {/* Verified Details Rows */}
                  <div className="p-4 sm:p-5 space-y-3 text-xs sm:text-sm">
                    <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-slate-200">
                      <span className="text-slate-500 flex items-center gap-1.5 shrink-0">
                        <Building2 className="w-4 h-4 text-emerald-700" />
                        সংস্থার নাম
                      </span>
                      <span className="font-bold text-slate-900 text-right">
                        {verification.orgName || 'সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস'}
                      </span>
                    </div>

                    {verification.area && (
                      <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-slate-200">
                        <span className="text-slate-500 flex items-center gap-1.5 shrink-0">
                          <MapPin className="w-4 h-4 text-emerald-700" />
                          এলাকা / ঠিকানা
                        </span>
                        <span className="font-semibold text-slate-800 text-right break-words">
                          {verification.area}
                        </span>
                      </div>
                    )}

                    {/* Consent-Gated Phone Number + Click-to-Call */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
                      <span className="text-slate-500 flex items-center gap-1.5 shrink-0">
                        <Phone className="w-4 h-4 text-emerald-700" />
                        মোবাইল নম্বর
                      </span>
                      {visiblePhone ? (
                        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {visiblePhone}
                          </span>
                          <a
                            href={`tel:${visiblePhone.replace(/[^+\d]/g, '')}`}
                            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>কল করুন</span>
                          </a>
                          {visibleWhatsappUrl && (
                            <a
                              href={visibleWhatsappUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap shrink-0 shadow-xs transition-colors"
                            >
                              <WhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
                              <span>WhatsApp</span>
                            </a>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500 sm:text-right">
                          <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>গোপনীয়তা সেটিংস অনুযায়ী প্রদর্শিত নয়</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-slate-200">
                      <span className="text-slate-500 shrink-0">কার্ডের বৈধতা অবস্থা</span>
                      <span className={`font-bold text-right ${presentation.valueTextClass}`}>
                        {presentation.shortStatusLabel}
                      </span>
                    </div>

                    {(verification.issueDate || verification.expiryDate) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
                        <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                          <span className="text-xs text-slate-500 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                            ইস্যু তারিখ
                          </span>
                          <span className="text-xs font-bold text-slate-800 tabular-nums">
                            {verification.issueDate ? formatBengaliDate(verification.issueDate) : '—'}
                          </span>
                        </div>
                        <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                          <span className="text-xs text-slate-500 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                            মেয়াদোত্তীর্ণ তারিখ
                          </span>
                          <span
                            className={`text-xs font-bold tabular-nums ${
                              validity === 'expired' ? 'text-orange-700' : 'text-slate-800'
                            }`}
                          >
                            {verification.expiryDate ? formatBengaliDate(verification.expiryDate) : '—'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* When Invalid, provide instant manual retry search box */}
              {!showMemberCard && (
                <form
                  onSubmit={handleManualSubmit}
                  className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5"
                >
                  <label className="block text-xs font-bold text-slate-700">
                    অন্য টোকেন দিয়ে পুনরায় যাচাই করুন
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={manualToken}
                      onChange={(e) => setManualToken(e.target.value)}
                      placeholder="যাচাইকরণ টোকেন লিখুন..."
                      className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    <button
                      type="submit"
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      যাচাই করুন
                    </button>
                  </div>
                </form>
              )}

              {/* Privacy & Security Assurance */}
              <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-3.5 text-xs text-slate-600 leading-relaxed">
                <strong className="text-emerald-900">নিরাপত্তা ও গোপনীয়তা নীতি:</strong> QR কোডে
                কেবল এনক্রিপ্টেড যাচাইকরণ টোকেন সংরক্ষিত থাকে। সদস্যের অনুমতি থাকলেই কেবল মোবাইল
                নম্বর প্রদর্শিত হয়; ইমেইল, জন্মতারিখ, রক্তের গ্রুপ, মাতা-পিতার নাম ও স্থায়ী ঠিকানা
                সর্বদা সুরক্ষিত ও গোপন রাখা হয়।
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
            <Link
              to="/"
              className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-emerald-700 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>হোমপেজে ফিরুন</span>
            </Link>
            <div className="flex items-center gap-4">
              {activeToken && (
                <Link
                  to="/verify-card"
                  className="min-h-[44px] inline-flex items-center text-xs font-bold text-slate-600 hover:text-emerald-700 whitespace-nowrap shrink-0"
                >
                  নতুন যাচাই
                </Link>
              )}
              <Link
                to="/login"
                className="min-h-[44px] inline-flex items-center text-xs font-bold text-emerald-700 hover:underline whitespace-nowrap shrink-0"
              >
                সদস্য পোর্টাল সাইন-ইন
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
