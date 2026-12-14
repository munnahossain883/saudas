import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, MapPin, PlusCircle } from 'lucide-react';
import { resolveMediaUrl, SAUDAS_MEDIA_DIMENSIONS } from '../../assets/media';
import { EmptyState } from '../../components/EmptyState';
import { ModuleErrorAlert } from '../../components/ModuleErrorAlert';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApp } from '../../contexts/AppContext';
import { EventCategory } from '../../types';
import { formatBengaliDate, partitionHomepageEvents, toBengaliNumber } from '../../utils/logic';

const CATEGORIES: { key: EventCategory | 'all'; label: string }[] = [
  { key: 'all', label: 'সকল কার্যক্রম' },
  { key: 'blood_camp', label: 'রক্তদান ক্যাম্প' },
  { key: 'food_distribution', label: 'খাদ্য ও শীতবস্ত্র' },
  { key: 'medical', label: 'চিকিৎসা সহায়তা' },
  { key: 'education', label: 'শিক্ষা কার্যক্রম' },
  { key: 'relief', label: 'জরুরি ত্রাণ' },
  { key: 'community', label: 'সামাজিক উন্নয়ন' },
];

export const EventsPage: React.FC = () => {
  const { events, isApprovedMember, moduleLoading } = useApp();
  const [category, setCategory] = useState<EventCategory | 'all'>('all');
  const [statusTab, setStatusTab] = useState<'all' | 'upcoming' | 'completed'>('all');
  const isLoading = Boolean(moduleLoading.events && events.length === 0);

  const filtered = useMemo(() => {
    const { upcoming, completed } = partitionHomepageEvents(events);
    const ordered =
      statusTab === 'upcoming'
        ? upcoming
        : statusTab === 'completed'
        ? completed
        : [...upcoming, ...completed];
    return ordered.filter((e) => category === 'all' || e.category === category);
  }, [events, category, statusTab]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-emerald-700">কর্মসূচি ও ইভেন্টসমূহ</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            সাউদাস মানবিক কার্যক্রম ও প্রকল্প তালিকা
          </h1>
        </div>
        {isApprovedMember && (
          <Link
            to="/propose-event"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shrink-0"
          >
            <PlusCircle className="w-4 h-4" />
            <span>নতুন ইভেন্ট প্রস্তাব করুন</span>
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCategory(c.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition ${
                category === c.key ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl shrink-0">
          {[
            { key: 'all', label: 'সব' },
            { key: 'upcoming', label: 'আসন্ন' },
            { key: 'completed', label: 'সম্পন্ন' },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setStatusTab(t.key as typeof statusTab)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition ${
                statusTab === t.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <ModuleErrorAlert moduleKey="events" title="কার্যক্রম তালিকা লোড সমস্যা" />

      {isLoading ? (
        <SkeletonCard count={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="কোনো কার্যক্রম পাওয়া যায়নি"
          description="নির্বাচিত বিভাগে বর্তমানে কোনো প্রকাশিত ইভেন্ট বা কর্মসূচি নেই।"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((evt) => (
            <Link
              key={evt.id}
              to={`/events/${evt.id}`}
              className="group bg-white border border-slate-200 rounded-2xl overflow-hidden hover:border-emerald-300 transition flex flex-col"
            >
              <div className="aspect-4/3 bg-slate-100 relative overflow-hidden">
                <img
                  src={resolveMediaUrl(evt.bannerImage, evt.category)}
                  alt={evt.title}
                  width={SAUDAS_MEDIA_DIMENSIONS.card.width}
                  height={SAUDAS_MEDIA_DIMENSIONS.card.height}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                />
                <span
                  className={`absolute top-3 left-3 px-2.5 py-1 rounded-md text-xs font-bold ${
                    evt.status === 'upcoming' ? 'bg-emerald-700 text-white' : 'bg-slate-900/80 text-white'
                  }`}
                >
                  {evt.status === 'upcoming' ? 'আসন্ন কর্মসূচি' : 'সম্পন্ন'}
                </span>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <h2 className="text-base font-bold text-slate-900 group-hover:text-emerald-700 transition">
                    {evt.title}
                  </h2>
                  <p className="text-sm text-slate-600 line-clamp-3 leading-relaxed">
                    {evt.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 space-y-2">
                  <div className="space-y-1">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>
                        {formatBengaliDate(evt.date)} {evt.time && `• ${toBengaliNumber(evt.time)}`}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{evt.location}</span>
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 text-emerald-700 font-bold pt-1">
                    <span>বিস্তারিত দেখুন</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};
