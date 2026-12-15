import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  DocumentData,
  orderBy,
  QueryDocumentSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { Droplet, MapPin, Search, ShieldCheck, Users } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { MemberAvatar } from '../../components/MemberAvatar';
import { MemberContactActions } from '../../components/MemberContactActions';
import { ModuleErrorAlert } from '../../components/ModuleErrorAlert';
import { Pagination } from '../../components/Pagination';
import { MemberGridSkeleton } from '../../components/SkeletonCard';
import { useApp } from '../../contexts/AppContext';
import { useFirestoreCursorPagination } from '../../hooks/useFirestoreCursorPagination';
import { db } from '../../lib/firebase';
import { BloodGroup, Member } from '../../types';
import {
  computeTotalPages,
  filterMembers,
  getVisibleMemberPhone,
  MEMBERS_PER_PAGE,
  paginateItems,
  toBengaliNumber,
} from '../../utils/logic';

const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

function mapPublicMemberSnapshot(d: QueryDocumentSnapshot<DocumentData>): Member {
  const data = d.data() as Record<string, unknown>;
  const publicPhone = typeof data.publicPhone === 'string' ? data.publicPhone : '';
  const phoneVisibilityConsent =
    data.phoneVisibilityConsent !== undefined
      ? Boolean(data.phoneVisibilityConsent)
      : Boolean(data.publicContactConsent);
  const phoneVisibilityApproved = data.phoneVisibilityApproved === true;
  const whatsappConsent = Boolean(data.whatsappConsent);
  const whatsappEnabled = Boolean(data.whatsappEnabled);
  const status = (data.status as Member['status']) || 'approved';
  const phoneVisibilityStatus: Member['phoneVisibilityStatus'] =
    (data.phoneVisibilityStatus as Member['phoneVisibilityStatus']) ||
    (status !== 'approved'
      ? 'hidden'
      : !phoneVisibilityConsent
      ? 'consent_missing'
      : phoneVisibilityApproved
      ? 'approved'
      : 'pending_review');

  return {
    id: d.id,
    ...(data as Omit<Member, 'id'>),
    phone: publicPhone,
    phoneNumber: publicPhone,
    publicPhone,
    publicContactConsent: phoneVisibilityConsent,
    phoneVisibilityConsent,
    phoneVisibilityApproved,
    phoneVisibilityStatus,
    whatsappConsent,
    whatsappEnabled,
    status,
  } as Member;
}

export const MembersPage: React.FC = () => {
  const { members, approvedMembersCount, loadingData, moduleLoading, ensureModulesLoaded } =
    useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [committeeFilter, setCommitteeFilter] = useState<
    'all' | 'executive' | 'general' | 'advisory' | 'blood_donor'
  >('all');
  const [bloodGroupFilter, setBloodGroupFilter] = useState<string>('all');
  const [areaFilter, setAreaFilter] = useState<string>('all');
  const [filteredPage, setFilteredPage] = useState(1);
  const directoryTopRef = useRef<HTMLDivElement | null>(null);

  const hasActiveFilter = Boolean(
    searchQuery.trim() ||
      committeeFilter !== 'all' ||
      bloodGroupFilter !== 'all' ||
      areaFilter !== 'all'
  );

  // Trigger full directory load ONLY when user actively searches/filters
  useEffect(() => {
    if (hasActiveFilter) {
      ensureModulesLoaded(['members']);
    }
  }, [hasActiveFilter, ensureModulesLoaded]);

  const approvedMembersQuery = useMemo(
    () =>
      query(
        collection(db, 'members_public'),
        where('status', '==', 'approved'),
        orderBy('serialNo', 'asc')
      ),
    []
  );

  const approvedMembersFallbackQuery = useMemo(
    () => query(collection(db, 'members_public'), where('status', '==', 'approved')),
    []
  );

  // True Firestore cursor pagination (20 docs per page via limit(20) + startAfter())
  const cursorPaged = useFirestoreCursorPagination<Member>({
    moduleKey: 'members',
    enabled: !hasActiveFilter,
    pageSize: MEMBERS_PER_PAGE,
    baseQuery: approvedMembersQuery,
    fallbackQueryWithoutOrderBy: approvedMembersFallbackQuery,
    mapDoc: mapPublicMemberSnapshot,
    resetKey: 'approved_members_cursor',
  });

  const sortedPageItems = useMemo(() => {
    const copy = [...cursorPaged.pageItems];
    copy.sort((a, b) => (a.serialNo || 9999) - (b.serialNo || 9999));
    return copy;
  }, [cursorPaged.pageItems]);

  const uniqueAreas = useMemo(() => {
    const source = members.length > 0 ? members : sortedPageItems;
    const set = new Set<string>();
    source
      .filter((m) => m.status === 'approved' && m.area)
      .forEach((m) => set.add(m.area.split(',')[0].trim()));
    return Array.from(set).sort();
  }, [members, sortedPageItems]);

  const filtered = useMemo(
    () =>
      filterMembers(
        members,
        searchQuery,
        committeeFilter,
        bloodGroupFilter,
        areaFilter === 'all' ? '' : areaFilter
      ),
    [members, searchQuery, committeeFilter, bloodGroupFilter, areaFilter]
  );

  const paginatedFiltered = useMemo(
    () => paginateItems(filtered, filteredPage, MEMBERS_PER_PAGE),
    [filtered, filteredPage]
  );

  const handleFilterChange = (fn: () => void) => {
    fn();
    setFilteredPage(1);
  };

  const scrollToDirectoryTop = () => {
    if (typeof window !== 'undefined' && directoryTopRef.current) {
      directoryTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handlePageChange = (nextPage: number) => {
    if (hasActiveFilter) {
      setFilteredPage(nextPage);
      scrollToDirectoryTop();
      return;
    }
    void cursorPaged.goToPage(nextPage).then(() => {
      scrollToDirectoryTop();
    });
  };

  const isLoading = hasActiveFilter
    ? Boolean(loadingData || moduleLoading.members)
    : Boolean(
        (cursorPaged.loadingInitial && sortedPageItems.length === 0) || cursorPaged.loadingPage
      );

  const displayedMembers = hasActiveFilter ? paginatedFiltered.items : sortedPageItems;

  const totalDirectoryItems =
    cursorPaged.exactTotalCount !== null
      ? cursorPaged.exactTotalCount
      : Math.max(approvedMembersCount, cursorPaged.knownMinTotal, sortedPageItems.length);

  const cursorTotalPages =
    cursorPaged.exactTotalCount !== null
      ? computeTotalPages(cursorPaged.exactTotalCount, MEMBERS_PER_PAGE)
      : Math.max(
          computeTotalPages(totalDirectoryItems, MEMBERS_PER_PAGE),
          cursorPaged.currentPage + (cursorPaged.currentPageHasMore ? 1 : 0)
        );

  const activePage = hasActiveFilter ? paginatedFiltered.currentPage : cursorPaged.currentPage;
  const activeTotalPages = hasActiveFilter ? paginatedFiltered.totalPages : cursorTotalPages;
  const activeTotalItems = hasActiveFilter ? paginatedFiltered.totalItems : totalDirectoryItems;

  return (
    <div ref={directoryTopRef} className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-emerald-700">অনুমোদিত সদস্য ডিরেক্টরি</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            সাউদাস সদস্যবৃন্দ ও কার্যনির্বাহী পরিষদ
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            সদস্যের ব্যক্তিগত গোপনীয়তা রক্ষার্থে শুধুমাত্র সম্মতি প্রদানকারী ও অ্যাডমিন অনুমোদিত সদস্যদের যোগাযোগ নম্বর প্রদর্শিত হয়।
          </p>
        </div>
        <div className="text-xs font-semibold text-slate-600 bg-white border border-slate-200 px-3.5 py-2 rounded-xl tabular-nums shrink-0">
          {hasActiveFilter ? (
            <>
              ফিল্টারকৃত সদস্য: <strong className="text-slate-900">{toBengaliNumber(filtered.length)} জন</strong>
            </>
          ) : (
            <>
              মোট অনুমোদিত সদস্য:{' '}
              <strong className="text-slate-900">{toBengaliNumber(totalDirectoryItems)} জন</strong>
            </>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleFilterChange(() => setSearchQuery(e.target.value))}
              placeholder="নাম, পদবী, এলাকা বা সদস্য আইডি দিয়ে খুঁজুন..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <select
            value={bloodGroupFilter}
            onChange={(e) => handleFilterChange(() => setBloodGroupFilter(e.target.value))}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            aria-label="রক্তের গ্রুপ ফিল্টার"
          >
            <option value="all">সকল রক্তের গ্রুপ</option>
            {BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>
                রক্তের গ্রুপ: {bg}
              </option>
            ))}
          </select>

          <select
            value={areaFilter}
            onChange={(e) => handleFilterChange(() => setAreaFilter(e.target.value))}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            aria-label="এলাকা ফিল্টার"
          >
            <option value="all">সকল এলাকা</option>
            {uniqueAreas.map((area) => (
              <option key={area} value={area}>
                {area}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {[
            { key: 'all', label: 'সকল সদস্য' },
            { key: 'executive', label: 'কার্যনির্বাহী পরিষদ' },
            { key: 'general', label: 'সাধারণ ও সম্মানিত সদস্য' },
            { key: 'advisory', label: 'উপদেষ্টা ও দাতা সদস্য' },
            { key: 'blood_donor', label: 'রক্তদাতা হিসেবে সক্রিয়' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() =>
                handleFilterChange(() =>
                  setCommitteeFilter(tab.key as typeof committeeFilter)
                )
              }
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition ${
                committeeFilter === tab.key
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <ModuleErrorAlert moduleKey="members" title="সদস্য ডিরেক্টরি তথ্য লোড সমস্যা" />

      {/* Directory Grid */}
      {isLoading ? (
        <MemberGridSkeleton count={6} />
      ) : displayedMembers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="কোনো সদস্য খুঁজে পাওয়া যায়নি"
          description="অনুগ্রহ করে অনুসন্ধান শব্দ বা ফিল্টার পরিবর্তন করে পুনরায় চেষ্টা করুন।"
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {displayedMembers.map((member) => {
              const visiblePhone = getVisibleMemberPhone(member);
              return (
                <div
                  key={member.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-emerald-300 transition"
                >
                  <div className="flex items-start gap-4">
                    <MemberAvatar
                      src={member.photo}
                      thumbUrl={member.photoThumbUrl}
                      name={member.name}
                      version={member.photoUpdatedAt}
                      className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0 bg-slate-100"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono text-slate-400">
                          {member.memberIdCode}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 text-red-700 text-xs font-bold">
                          <Droplet className="w-3 h-3" />
                          {member.bloodGroup}
                        </span>
                      </div>
                      <h2 className="text-base font-bold text-slate-900 truncate">{member.name}</h2>
                      <p className="text-xs font-semibold text-emerald-700">{member.designation}</p>
                      <p className="text-xs text-slate-500 flex items-center gap-1 truncate">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{member.area}</span>
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    {visiblePhone ? (
                      <MemberContactActions member={member} compact />
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>যোগাযোগ গোপনীয়</span>
                      </span>
                    )}

                    <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg shrink-0">
                      যাচাইকৃত সদস্য
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <Pagination
            currentPage={activePage}
            totalPages={activeTotalPages}
            totalItems={activeTotalItems}
            loading={cursorPaged.loadingPage}
            onPageChange={handlePageChange}
          />
        </>
      )}
    </div>
  );
};
