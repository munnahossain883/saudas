import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  Droplet,
  Hospital,
  MapPin,
  Phone,
  PlusCircle,
  Search,
  User,
} from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { MemberContactActions } from '../../components/MemberContactActions';
import { ModuleErrorAlert } from '../../components/ModuleErrorAlert';
import { MemberGridSkeleton, SkeletonCard } from '../../components/SkeletonCard';
import { useApp } from '../../contexts/AppContext';
import { BloodGroup } from '../../types';
import {
  filterBloodRequests,
  formatBengaliDate,
  getStatusLabelBn,
  getVisibleMemberPhone,
  toBengaliNumber,
} from '../../utils/logic';

const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

export const BloodPage: React.FC = () => {
  const { bloodRequests, members, firebaseUser, moduleLoading } = useApp();
  const [selectedGroup, setSelectedGroup] = useState<BloodGroup | 'all'>('all');
  const [urgencyFilter, setUrgencyFilter] = useState<'all' | 'critical' | 'high' | 'normal'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const bloodLoading = Boolean(moduleLoading.blood_requests && bloodRequests.length === 0);
  const membersLoading = Boolean(moduleLoading.members && members.length === 0);

  // Strictly approved and non-expired requests ONLY
  const publicRequests = useMemo(
    () => filterBloodRequests(bloodRequests, selectedGroup, urgencyFilter, searchQuery, false),
    [bloodRequests, selectedGroup, urgencyFilter, searchQuery]
  );

  // Blood Donors consenting or available
  const availableDonors = useMemo(
    () =>
      members.filter(
        (m) =>
          m.status === 'approved' &&
          m.isAvailableForBlood &&
          (selectedGroup === 'all' || m.bloodGroup === selectedGroup)
      ),
    [members, selectedGroup]
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="bg-red-700 text-white rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-red-100 text-xs font-bold">
            <Droplet className="w-4 h-4 fill-white" />
            <span>জরুরি রক্তদান ও স্বেচ্ছাসেবী ডোনার নেটওয়ার্ক</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold">জরুরি রক্তের প্রয়োজনে সাউদাস ব্লাড ব্যাংক</h1>
          <p className="text-sm text-red-100 leading-relaxed">
            সকল অনুরোধ এডমিন ও রক্তদান সমন্বয়কের মাধ্যমে যাচাইয়ের পর প্রকাশিত হয়। সদস্য ও সাধারণ Google-নিবন্ধিত ব্যবহারকারী উভয়ই জরুরি রক্তের আবেদন জমা দিতে পারেন।
          </p>
        </div>

        <Link
          to={firebaseUser ? '/submit-blood-request' : '/login'}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white hover:bg-red-50 text-red-700 text-sm font-bold shadow-sm shrink-0 transition"
        >
          <PlusCircle className="w-4 h-4" />
          <span>{firebaseUser ? 'রক্তের অনুরোধ জমা দিন' : 'অনুরোধ জমা দিতে সাইন ইন করুন'}</span>
        </Link>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="হাসপাতাল, এলাকা, আবেদন আইডি বা যোগাযোগকারীর নাম লিখুন..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>
          <select
            value={urgencyFilter}
            onChange={(e) => setUrgencyFilter(e.target.value as typeof urgencyFilter)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-600"
          >
            <option value="all">সকল জরুরি অবস্থা</option>
            <option value="critical">অতি জরুরি (Critical)</option>
            <option value="high">জরুরি (High)</option>
            <option value="normal">সাধারণ (Normal)</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedGroup('all')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
              selectedGroup === 'all' ? 'bg-red-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            সকল গ্রুপ
          </button>
          {BLOOD_GROUPS.map((bg) => (
            <button
              key={bg}
              type="button"
              onClick={() => setSelectedGroup(bg)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                selectedGroup === bg ? 'bg-red-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {bg}
            </button>
          ))}
        </div>
      </div>

      {/* Approved Requests List */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">
          সক্রিয় ও যাচাইকৃত রক্তের অনুরোধ ({bloodLoading ? '...' : toBengaliNumber(publicRequests.length)})
        </h2>

        <ModuleErrorAlert moduleKey="blood_requests" title="রক্তের অনুরোধ তথ্য লোড সমস্যা" />

        {bloodLoading ? (
          <SkeletonCard count={3} />
        ) : publicRequests.length === 0 ? (
          <EmptyState
            icon={Droplet}
            title="বর্তমানে কোনো যাচাইকৃত রক্তের অনুরোধ নেই"
            description="ফিল্টার পরিবর্তন করে দেখতে পারেন অথবা জরুরি প্রয়োজনে রক্তের অনুরোধ জমা দিন।"
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {publicRequests.map((req) => (
              <div
                key={req.id}
                className={`bg-white rounded-2xl p-5 border flex flex-col justify-between gap-4 ${
                  req.urgency === 'critical' ? 'border-red-300 ring-1 ring-red-100' : 'border-slate-200'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-red-600 text-white font-bold text-lg flex items-center justify-center shrink-0">
                        {req.bloodGroup}
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-slate-900">
                          {req.isAnonymized ? 'রোগীর পরিচয় গোপনীয়' : req.patientName}
                        </h3>
                        <p className="text-xs font-semibold text-red-700 tabular-nums">
                          প্রয়োজন: {toBengaliNumber(req.unitsNeeded)} ব্যাগ
                        </p>
                        {req.requestIdCode && (
                          <p className="text-[11px] font-mono text-slate-400">{req.requestIdCode}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          req.status === 'donor_found'
                            ? 'bg-emerald-100 text-emerald-800'
                            : req.status === 'searching_donor'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-blue-50 text-blue-800'
                        }`}
                      >
                        {getStatusLabelBn(req.status)}
                      </span>
                      {req.urgency === 'critical' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-100 text-red-800 text-[11px] font-bold">
                          <AlertCircle className="w-3 h-3" />
                          অতি জরুরি
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">{req.reason}</p>

                  <div className="space-y-1.5 text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <Hospital className="w-3.5 h-3.5 text-red-600 shrink-0" />
                      <span>{req.hospital}</span>
                    </p>
                    <p className="flex items-center gap-1.5 text-slate-600">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{req.location}</span>
                    </p>
                    <p className="flex items-center gap-1.5 text-slate-600">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>প্রয়োজনের তারিখ: {formatBengaliDate(req.neededDate)}</span>
                    </p>
                    <p className="flex items-center gap-1.5 text-slate-600">
                      <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>যোগাযোগ: {req.contactPerson}</span>
                    </p>
                  </div>
                </div>

                <a
                  href={`tel:${req.contactPhone.replace(/[^0-9+]/g, '')}`}
                  className="w-full py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold flex items-center justify-center gap-2 transition"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span className="tabular-nums">কল করুন: {toBengaliNumber(req.contactPhone)}</span>
                </a>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Voluntary Registered Donors */}
      <section className="space-y-4 pt-4 border-t border-slate-200">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              স্বেচ্ছায় রক্তদাতা সদস্য ({membersLoading ? '...' : toBengaliNumber(availableDonors.length)})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              সম্মতি প্রদানকারী রক্তদাতাদের সরাসরি কল করতে পারবেন; অন্যান্যদের ক্ষেত্রে হটলাইনের মাধ্যমে যোগাযোগ করুন।
            </p>
          </div>
        </div>

        {membersLoading ? (
          <MemberGridSkeleton count={4} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {availableDonors.slice(0, 12).map((donor) => {
              const visiblePhone = getVisibleMemberPhone(donor);
              return (
                <div key={donor.id} className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{donor.name}</p>
                    <p className="text-xs text-slate-500 truncate">{donor.area}</p>
                    {visiblePhone ? (
                      <MemberContactActions
                        member={donor}
                        compact
                        className="mt-1.5"
                      />
                    ) : (
                      <span className="text-[11px] text-slate-400 mt-1 inline-block">হটলাইনে যোগাযোগ</span>
                    )}
                  </div>
                  <span className="w-10 h-10 rounded-xl bg-red-50 text-red-700 font-bold text-sm flex items-center justify-center shrink-0">
                    {donor.bloodGroup}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
