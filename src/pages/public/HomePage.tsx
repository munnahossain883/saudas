import React, { Suspense, lazy, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Compass,
  Droplet,
  HandHeart,
  Heart,
  Info,
  MapPin,
  Phone,
  ShieldCheck,
  Stethoscope,
  Users,
} from 'lucide-react';
import {
  resolveMediaUrl,
  SAUDAS_MEDIA_DIMENSIONS,
} from '../../assets/media';
import { HomepageBannerSlider } from '../../components/HomepageBannerSlider';

const HomepageMediaGallerySection = lazy(() =>
  import('../../components/HomepageMediaGallerySection').then((m) => ({
    default: m.HomepageMediaGallerySection,
  }))
);
import { MemberAvatar } from '../../components/MemberAvatar';
import { MemberContactActions } from '../../components/MemberContactActions';
import { ModuleErrorAlert } from '../../components/ModuleErrorAlert';
import {
  BloodTickerSkeleton,
  HomeHeroStatsSkeleton,
  MemberGridSkeleton,
  NoticeBannerSkeleton,
  SkeletonCard,
} from '../../components/SkeletonCard';
import { useApp } from '../../contexts/AppContext';
import {
  formatBengaliDate,
  getOrganizationLeadership,
  isBloodRequestExpired,
  partitionHomepageEvents,
  toBengaliNumber,
} from '../../utils/logic';

export const HomePage: React.FC = () => {
  const {
    members,
    approvedMembersCount,
    bloodRequests,
    events,
    announcements,
    homepageBanners,
    contactSettings,
    moduleLoading,
  } = useApp();

  const approvedBloodRequests = useMemo(
    () => bloodRequests.filter((r) => r.status === 'approved' && !isBloodRequestExpired(r)),
    [bloodRequests]
  );

  const { upcoming: upcomingEvents, completed: completedEvents } = useMemo(
    () => partitionHomepageEvents(events),
    [events]
  );

  const publicNotices = useMemo(
    () => announcements.filter((a) => a.published && a.audience === 'public').slice(0, 2),
    [announcements]
  );

  const { president, secretary, treasurer } = useMemo(
    () => getOrganizationLeadership(members),
    [members]
  );

  const featuredMembers = useMemo(() => {
    if (members.length === 0) return [];
    const leaders = [president, secretary, treasurer];
    const others = members.filter(
      (m) =>
        m.status === 'approved' &&
        !leaders.some((l) => l.id === m.id) &&
        (m.isFeatured || (m.serialNo && m.serialNo <= 12))
    );
    return [...leaders, ...others].slice(0, 6);
  }, [members, president, secretary, treasurer]);

  const settingsLoading = Boolean(moduleLoading.settings && !contactSettings.headerNoticeText);
  const bloodLoading = Boolean(moduleLoading.blood_requests && bloodRequests.length === 0);
  const eventsLoading = Boolean(moduleLoading.events && events.length === 0);
  const noticesLoading = Boolean(moduleLoading.announcements && announcements.length === 0);
  const membersLoading = Boolean(moduleLoading.members && members.length === 0);
  const bannersLoading = Boolean(moduleLoading.homepage_banners && homepageBanners.length === 0);

  return (
    <div className="pb-16">
      {/* Emergency Approved Blood Donation Ticker */}
      {bloodLoading ? (
        <BloodTickerSkeleton />
      ) : (
        approvedBloodRequests.length > 0 && (
          <section className="bg-red-700 text-white border-b border-red-800">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white text-red-700 text-xs font-bold shrink-0">
                  <Droplet className="w-3.5 h-3.5 fill-red-600" />
                  জরুরি রক্ত প্রয়োজন
                </span>
                <div className="text-xs sm:text-sm font-medium min-w-0 flex-1 truncate">
                  {approvedBloodRequests.slice(0, 3).map((req, idx) => (
                    <Link
                      key={req.id}
                      to="/blood"
                      className="hover:underline mr-4 inline items-center gap-1.5"
                    >
                      <strong className="font-bold">[{req.bloodGroup}]</strong>{' '}
                      <span>
                        {req.hospital} ({toBengaliNumber(req.unitsNeeded)} ব্যাগ)
                      </span>
                      {idx < Math.min(2, approvedBloodRequests.length - 1) && (
                        <span className="text-red-300 ml-2">•</span>
                      )}
                    </Link>
                  ))}
                </div>
              </div>
              <Link
                to="/blood"
                className="text-xs font-bold text-amber-200 hover:text-white inline-flex items-center gap-1 shrink-0"
              >
                <span>সকল অনুরোধ দেখুন ({toBengaliNumber(approvedBloodRequests.length)})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </section>
        )
      )}

      <div className="space-y-14 sm:space-y-16 pt-5 sm:pt-8">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-10 items-center bg-white border border-slate-200 rounded-3xl p-4 sm:p-8 lg:p-10 shadow-xs overflow-hidden">
            <div className="min-w-0 w-full lg:col-span-7 space-y-6">
              <div className="space-y-3">
                <p className="text-xs sm:text-sm font-bold text-emerald-700 tracking-wide">
                  অলাভজনক সামাজিক উন্নয়ন ও মানবকল্যাণমূলক স্বেচ্ছাসেবী সংস্থা
                </p>
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-slate-900 leading-[1.2]">
                  সামাজিক উন্নয়ন দাতব্য সংস্থা – <span className="text-emerald-700">সাউদাস</span>
                </h1>
                {settingsLoading ? (
                  <div className="space-y-2 max-w-2xl animate-pulse" aria-hidden="true">
                    <div className="h-4 bg-slate-200 rounded w-11/12" />
                    <div className="h-4 bg-slate-100 rounded w-3/4" />
                  </div>
                ) : (
                  <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
                    {contactSettings.headerNoticeText ||
                      'মানবতার সেবায় ঐক্যবদ্ধ আমরা — জরুরি রক্তদান, চিকিৎসা, খাদ্য ও শিক্ষা সহায়তায় আপনার পাশে।'}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to="/donate"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold shadow-sm transition whitespace-nowrap shrink-0"
                >
                  <Heart className="w-4 h-4" />
                  <span>অনুদান করুন</span>
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition whitespace-nowrap shrink-0"
                >
                  <Users className="w-4 h-4 text-emerald-400" />
                  <span>সদস্য হতে আবেদন করুন</span>
                </Link>
                <Link
                  to="/blood"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-sm font-bold transition whitespace-nowrap shrink-0"
                >
                  <Droplet className="w-4 h-4" />
                  <span>রক্তদান পোর্টাল</span>
                </Link>
              </div>

              {/* Clean Numeric Snapshot (Uses server aggregate count for members) */}
              {membersLoading && eventsLoading ? (
                <HomeHeroStatsSkeleton />
              ) : (
                <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-100">
                  <div>
                    <p className="text-2xl font-bold text-slate-900 tabular-nums">
                      {membersLoading ? '—' : `${toBengaliNumber(approvedMembersCount)}+`}
                    </p>
                    <p className="text-xs text-slate-500">সক্রিয় অনুমোদিত সদস্য</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-slate-900 tabular-nums">
                      {eventsLoading
                        ? '—'
                        : `${toBengaliNumber(upcomingEvents.length + completedEvents.length)}+`}
                    </p>
                    <p className="text-xs text-slate-500">মানবিক কর্মসূচি ও উদ্যোগ</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-red-600 tabular-nums">
                      {bloodLoading ? '—' : toBengaliNumber(approvedBloodRequests.length)}
                    </p>
                    <p className="text-xs text-slate-500">সক্রিয় রক্তের অনুরোধ</p>
                  </div>
                </div>
              )}
            </div>

            <div className="min-w-0 w-full lg:col-span-5 space-y-4">
              <HomepageBannerSlider banners={homepageBanners} loading={bannersLoading} />

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-500">কেন্দ্রীয় জরুরি সহায়তা হটলাইন</p>
                  {settingsLoading && !contactSettings.hotlineNumber ? (
                    <div className="h-5 w-32 bg-slate-200 rounded animate-pulse mt-1" />
                  ) : (
                    <p className="text-base font-bold text-slate-900 tabular-nums">
                      {toBengaliNumber(contactSettings.hotlineNumber || '০১৭০০-০০০০০০')}
                    </p>
                  )}
                </div>
                {contactSettings.hotlineNumber && (
                  <a
                    href={`tel:${contactSettings.hotlineNumber.replace(/[^0-9+]/g, '')}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>কল করুন</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Public Notices Strip if any */}
        {noticesLoading ? (
          <NoticeBannerSkeleton />
        ) : (
          publicNotices.length > 0 && (
            <section className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-amber-800">অফিশিয়াল নোটিশ ও ঘোষণা</p>
                  <h2 className="text-base font-bold text-slate-900">{publicNotices[0].title}</h2>
                  <p className="text-sm text-slate-700 line-clamp-2">{publicNotices[0].content}</p>
                </div>
                <Link
                  to="/notices"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-amber-300 text-amber-900 text-xs font-bold hover:bg-amber-100 shrink-0 transition"
                >
                  <span>সকল নোটিশ দেখুন</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </section>
          )
        )}

        {/* About & Mission Summary Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700">
                  <Info className="w-4 h-4" />
                  <span>সংস্থা পরিচিতি</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  মানবতার সেবায় প্রতিশ্রুতিবদ্ধ স্বেচ্ছাসেবী প্ল্যাটফর্ম
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস (SAUDAS) সমাজের সুবিধাবঞ্চিত মানুষের চিকিৎসা, জরুরি রক্তদান, দুর্যোগকালীন খাদ্য সহায়তা ও শিক্ষাবিস্তারে স্বচ্ছতার সাথে কাজ করে যাচ্ছে।
                </p>
              </div>
              <div>
                <Link
                  to="/about"
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                >
                  <span>আমাদের সম্পর্কে বিস্তারিত জানুন</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-blue-700">
                  <Compass className="w-4 h-4" />
                  <span>লক্ষ্য ও উদ্দেশ্য</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  স্বচ্ছ ও জবাবদিহিতামূলক মানবকল্যাণ নিশ্চিত করা
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  প্রতিটি অনুদান ও সহায়তা আবেদনের সঠিক যাচাই, দ্রুত রক্তদাতা সমন্বয় এবং শিক্ষাবঞ্চিত শিক্ষার্থীদের পাশে দাঁড়িয়ে একটি সহমর্মী ও স্বনির্ভর সমাজ গঠন করাই আমাদের মূল লক্ষ্য।
                </p>
              </div>
              <div>
                <Link
                  to="/mission"
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-700 hover:text-blue-800 whitespace-nowrap"
                >
                  <span>লক্ষ্য ও উদ্দেশ্য পড়ুন</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Core Programs Overview */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">আমাদের মূল সেবা ও কর্মসূচি</h2>
              <p className="text-sm text-slate-600 mt-1">
                সমাজের অসহায়, দরিদ্র ও জরুরি প্রয়োজনে মানুষের পাশে দাঁড়াতে আমাদের চারটি প্রধান উদ্যোগ
              </p>
            </div>
            <Link
              to="/assistance"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 hover:text-emerald-800"
            >
              <span>মানবিক সহায়তার আবেদন করুন</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
                <Droplet className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">স্বেচ্ছায় রক্তদান নেটওয়ার্ক</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                জরুরি রোগীদের জীবন বাঁচাতে যাচাইকৃত রক্তদাতা ও রক্তের চাহিদার দ্রুত সমন্বয়।
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <HandHeart className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">ত্রাণ ও দারিদ্র্য বিমোচন</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                দুর্যোগকবলিত, কর্মহীন ও অসহায় পরিবারের মাঝে খাদ্য সামগ্রী ও শীতবস্ত্র বিতরণ।
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                <BookOpen className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">শিক্ষা সহায়তা কার্যক্রম</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                সুবিধাবঞ্চিত ও এতিম শিক্ষার্থীদের মাঝে শিক্ষা উপকরণ, বই ও শিক্ষাবৃত্তি প্রদান।
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                <Stethoscope className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">চিকিৎসা ও স্বাস্থ্য ক্যাম্প</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                অসচ্ছল রোগীদের জরুরি চিকিৎসা সহায়তা এবং বিনামূল্যে স্বাস্থ্য পরীক্ষা আয়োজন।
              </p>
            </div>
          </div>
        </section>

        {/* Upcoming Programs Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold text-emerald-700">নির্ধারিত ও অনুমোদিত উদ্যোগ</p>
              <h2 className="text-2xl font-bold text-slate-900">আসন্ন কর্মসূচি</h2>
              <p className="text-sm text-slate-600 mt-1">
                সাউদাস-এর আসন্ন মানবিক ও সমাজকল্যাণমূলক কার্যক্রমের সময়সূচি
              </p>
            </div>
            <Link
              to="/events"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              <span>সকল কর্মসূচি দেখুন</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <ModuleErrorAlert moduleKey="events" title="কার্যক্রম তালিকা লোড সমস্যা" compact />

          {eventsLoading ? (
            <SkeletonCard count={3} />
          ) : upcomingEvents.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              বর্তমানে কোনো আসন্ন কর্মসূচি নির্ধারিত নেই। নতুন কর্মসূচি অনুমোদিত হলে এখানে প্রকাশিত হবে।
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {upcomingEvents.slice(0, 6).map((event) => (
                <div
                  key={event.id}
                  className="group bg-white border border-slate-200 rounded-2xl overflow-hidden hover:border-emerald-300 transition flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-4/3 bg-slate-100 overflow-hidden relative">
                      <img
                        src={resolveMediaUrl(event.bannerImage, event.category)}
                        alt={event.title}
                        width={SAUDAS_MEDIA_DIMENSIONS.card.width}
                        height={SAUDAS_MEDIA_DIMENSIONS.card.height}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-700 text-white">
                        আসন্ন কর্মসূচি
                      </span>
                    </div>
                    <div className="p-4 space-y-2">
                      <h3 className="text-base font-bold text-slate-900 line-clamp-2 group-hover:text-emerald-700 transition">
                        {event.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 line-clamp-2 leading-relaxed">
                        {event.description}
                      </p>
                    </div>
                  </div>
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-3">
                    <div className="text-xs text-slate-500 space-y-1">
                      <p className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span>
                          {formatBengaliDate(event.date)}
                          {event.time ? ` • ${toBengaliNumber(event.time)}` : ''}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5 truncate">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{event.location}</span>
                      </p>
                    </div>
                    <Link
                      to={`/events/${event.id}`}
                      className="inline-flex items-center justify-center gap-1.5 w-full py-2 rounded-xl bg-emerald-50 hover:bg-emerald-700 text-emerald-800 hover:text-white text-xs font-bold transition"
                    >
                      <span>বিস্তারিত দেখুন</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Completed Programs Section */}
        {!eventsLoading && completedEvents.length > 0 && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-slate-500">সফলভাবে বাস্তবায়িত উদ্যোগসমূহ</p>
                <h2 className="text-2xl font-bold text-slate-900">সম্পন্ন কর্মসূচি</h2>
                <p className="text-sm text-slate-600 mt-1">
                  সাউদাস-এর তত্ত্বাবধানে ইতিমধ্যে সম্পন্ন হওয়া সমাজকল্যাণমূলক কার্যক্রমসমূহ
                </p>
              </div>
              <Link
                to="/events"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
              >
                <span>সব কর্মসূচি দেখুন</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {completedEvents.slice(0, 6).map((event) => (
                <div
                  key={event.id}
                  className="group bg-white border border-slate-200 rounded-2xl overflow-hidden hover:border-emerald-300 transition flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-4/3 bg-slate-100 overflow-hidden relative">
                      <img
                        src={resolveMediaUrl(event.bannerImage, event.category)}
                        alt={event.title}
                        width={SAUDAS_MEDIA_DIMENSIONS.card.width}
                        height={SAUDAS_MEDIA_DIMENSIONS.card.height}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md text-[11px] font-bold bg-slate-900/85 text-white">
                        সম্পন্ন
                      </span>
                    </div>
                    <div className="p-4 space-y-2">
                      <h3 className="text-base font-bold text-slate-900 line-clamp-2 group-hover:text-emerald-700 transition">
                        {event.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 line-clamp-2 leading-relaxed">
                        {event.description}
                      </p>
                    </div>
                  </div>
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-3">
                    <div className="text-xs text-slate-500 space-y-1">
                      <p className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span>
                          {formatBengaliDate(event.date)}
                          {event.time ? ` • ${toBengaliNumber(event.time)}` : ''}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5 truncate">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{event.location}</span>
                      </p>
                    </div>
                    <Link
                      to={`/events/${event.id}`}
                      className="inline-flex items-center justify-center gap-1.5 w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-900 text-slate-800 hover:text-white text-xs font-bold transition"
                    >
                      <span>বিস্তারিত দেখুন</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Dynamic Event & Publicity Media Gallery (Lazy Loaded) */}
        <Suspense
          fallback={
            <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6" aria-busy="true">
              <div className="h-7 w-56 bg-slate-200 rounded animate-pulse" />
              <SkeletonCard count={3} />
            </section>
          }
        >
          <HomepageMediaGallerySection />
        </Suspense>

        {/* Featured Members Preview (Privacy & Consent Compliant) */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">কেন্দ্রীয় নেতৃত্ব ও অনুমোদিত সদস্যবৃন্দ</h2>
              <p className="text-sm text-slate-600 mt-1">
                কার্যনির্বাহী পরিষদের সম্মানিত সদস্যবৃন্দ — রক্তদানের তথ্য ও এলাকার প্রতিনিধি দেখতে সদস্য ডিরেক্টরি ভিজিট করুন
              </p>
            </div>
            <Link
              to="/members"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 hover:text-emerald-800"
            >
              <span>
                সকল সদস্য দেখুন ({membersLoading ? '...' : toBengaliNumber(approvedMembersCount)})
              </span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <ModuleErrorAlert moduleKey="members" title="সদস্য তালিকা লোড সমস্যা" compact />

          {membersLoading ? (
            <MemberGridSkeleton count={6} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {featuredMembers.map((member) => (
                  <div
                    key={member.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 flex items-start gap-4 hover:border-emerald-300 transition"
                  >
                    <MemberAvatar
                      src={member.photo}
                      thumbUrl={member.photoThumbUrl}
                      name={member.name}
                      version={member.photoUpdatedAt}
                      className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0 bg-slate-100"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-bold text-slate-900 truncate">{member.name}</h3>
                        <span className="text-xs font-bold text-red-700 bg-red-50 px-2 py-0.5 rounded shrink-0">
                          {member.bloodGroup}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-emerald-700">{member.designation}</p>
                      <p className="text-xs text-slate-500 truncate">{member.area}</p>

                      <MemberContactActions member={member} className="pt-2" />
                    </div>
                  </div>
              ))}
            </div>
          )}
        </section>

      {/* Bottom Assistance & Transparency Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="bg-slate-900 text-white rounded-3xl p-8 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-emerald-400 text-xs font-bold">
              <ShieldCheck className="w-4 h-4" />
              <span>গোপনীয়তা ও মানবিক সহায়তা নিশ্চয়তা</span>
            </div>
            <h2 className="text-2xl font-bold">আপনার আশেপাশে কেউ কি জরুরি চিকিৎসা বা খাদ্য সহায়তার অভাবে আছেন?</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              সম্পূর্ণ গোপনীয়তার সাথে আমাদের মানবিক সহায়তা পোর্টালে আবেদন জমা দিন। আমাদের যাচাই টিম দ্রুত যোগাযোগ করে প্রয়োজনীয় সহায়তার ব্যবস্থা করবে।
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              to="/assistance"
              className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold transition whitespace-nowrap shrink-0"
            >
              সহায়তার আবেদন করুন
            </Link>
            <Link
              to="/submit-blood-request"
              className="px-5 py-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold transition whitespace-nowrap shrink-0"
            >
              রক্তের অনুরোধ করুন
            </Link>
            <Link
              to="/donate"
              className="px-5 py-3 rounded-xl bg-white hover:bg-slate-100 text-slate-900 text-sm font-bold transition whitespace-nowrap shrink-0"
            >
              তহবিলে অনুদান দিন
            </Link>
          </div>
        </div>
        </section>
      </div>
    </div>
  );
};
