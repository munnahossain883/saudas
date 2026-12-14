import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardList,
  Droplet,
  Eye,
  HandHeart,
  Plus,
} from 'lucide-react';
import { ModuleErrorAlert } from './ModuleErrorAlert';
import { useApp } from '../contexts/AppContext';
import {
  buildUnifiedMyApplications,
  formatBengaliDate,
  toBengaliNumber,
} from '../utils/logic';

type MyAppFilterTab = 'all' | 'humanitarian' | 'blood';

function getUnifiedStatusBadgeClass(status: string): string {
  switch (status) {
    case 'approved':
    case 'searching_donor':
    case 'donor_found':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'provided':
    case 'completed':
    case 'fulfilled':
      return 'bg-blue-100 text-blue-800 border-blue-200';
    case 'rejected':
    case 'cancelled':
    case 'expired':
      return 'bg-red-100 text-red-700 border-red-200';
    case 'under_review':
    case 'submitted':
    case 'pending':
    default:
      return 'bg-amber-100 text-amber-800 border-amber-200';
  }
}

export const MyApplicationsSection: React.FC = () => {
  const {
    firebaseUser,
    assistanceApplications,
    bloodRequests,
    applicationActions,
  } = useApp();

  const [activeTab, setActiveTab] = useState<MyAppFilterTab>('all');

  const allRows = useMemo(
    () =>
      buildUnifiedMyApplications({
        assistanceApplications,
        bloodRequests,
        viewerUid: firebaseUser?.uid,
        filterType: 'all',
        actions: applicationActions,
      }),
    [assistanceApplications, bloodRequests, firebaseUser?.uid, applicationActions]
  );

  const visibleRows = useMemo(() => {
    if (activeTab === 'all') return allRows;
    return allRows
      .filter((r) => r.applicationType === activeTab)
      .map((r, idx) => ({ ...r, serialNumber: idx + 1 }));
  }, [allRows, activeTab]);

  const counts = useMemo(
    () => ({
      all: allRows.length,
      humanitarian: allRows.filter((r) => r.applicationType === 'humanitarian').length,
      blood: allRows.filter((r) => r.applicationType === 'blood').length,
    }),
    [allRows]
  );

  if (!firebaseUser) return null;

  const tabs: { key: MyAppFilterTab; label: string; count: number }[] = [
    { key: 'all', label: 'সকল আবেদন', count: counts.all },
    { key: 'humanitarian', label: 'মানবিক সহায়তা', count: counts.humanitarian },
    { key: 'blood', label: 'রক্তের আবেদন', count: counts.blood },
  ];

  return (
    <section
      id="my-applications"
      data-testid="my-applications-section"
      className="bg-white border border-slate-200 rounded-3xl p-6 space-y-5 scroll-mt-20"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">আমার আবেদনসমূহ</h2>
            <p className="text-xs text-slate-500">
              আপনার জমাকৃত সকল মানবিক সহায়তা ও রক্তের আবেদনের বর্তমান অবস্থা, অ্যাডমিন মন্তব্য ও টাইমলাইন দেখুন।
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/assistance"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>মানবিক সহায়তার আবেদন</span>
          </Link>
          <Link
            to="/submit-blood-request"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold whitespace-nowrap transition"
          >
            <Droplet className="w-3.5 h-3.5" />
            <span>রক্তের আবেদন</span>
          </Link>
        </div>
      </div>

      <ModuleErrorAlert moduleKey="application_actions" title="আবেদন টাইমলাইন লোড সমস্যা" compact />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="আবেদনের ধরন ফিল্টার">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition ${
                activeTab === tab.key
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label} ({toBengaliNumber(tab.count)})
            </button>
          ))}
        </div>
      </div>

      {visibleRows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-700">
            {activeTab === 'all'
              ? 'আপনি এখনো কোনো মানবিক সহায়তা বা রক্তের আবেদন জমা দেননি।'
              : 'নির্বাচিত বিভাগে আপনার কোনো আবেদন পাওয়া যায়নি।'}
          </p>
          <p className="text-xs text-slate-500">
            যেকোনো প্রয়োজনে উপরের বাটন থেকে আবেদন জমা দিলে এখানে তাৎক্ষণিকভাবে ট্র্যাক করতে পারবেন।
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Structured Table */}
          <div className="hidden md:block overflow-x-auto border border-slate-200 rounded-2xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                  <th className="py-3 px-4 w-16">ক্রমিক</th>
                  <th className="py-3 px-4">আবেদন আইডি</th>
                  <th className="py-3 px-4">আবেদনের ধরন</th>
                  <th className="py-3 px-4">বিষয়</th>
                  <th className="py-3 px-4">জমার তারিখ</th>
                  <th className="py-3 px-4">অবস্থা</th>
                  <th className="py-3 px-4">সর্বশেষ মন্তব্য</th>
                  <th className="py-3 px-4 text-right">পদক্ষেপ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {visibleRows.map((row) => (
                  <tr key={`${row.applicationType}_${row.id}`} className="hover:bg-slate-50/70 transition">
                    <td className="py-3.5 px-4 font-bold text-slate-500 tabular-nums">
                      {toBengaliNumber(row.serialNumber)}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-800 whitespace-nowrap">
                      {row.applicationId}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {row.applicationType === 'humanitarian' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[11px]">
                          <HandHeart className="w-3 h-3" />
                          <span>{row.typeLabelBn}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 text-red-800 border border-red-200 font-bold text-[11px]">
                          <Droplet className="w-3 h-3" />
                          <span>{row.typeLabelBn}</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-slate-900 line-clamp-1">{row.title}</p>
                      {row.subtitle && (
                        <p className="text-[11px] text-slate-500 line-clamp-1">{row.subtitle}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap tabular-nums">
                      {row.createdAt ? formatBengaliDate(row.createdAt) : '—'}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-lg border text-[11px] font-bold ${getUnifiedStatusBadgeClass(
                          row.status
                        )}`}
                      >
                        {row.statusLabelBn}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <p className="text-slate-600 line-clamp-2">{row.latestComment}</p>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <Link
                        to={`/my-applications/${row.applicationType}/${row.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold whitespace-nowrap transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>বিস্তারিত দেখুন</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {visibleRows.map((row) => (
              <div
                key={`${row.applicationType}_${row.id}`}
                className="border border-slate-200 rounded-2xl p-4 space-y-2.5 bg-slate-50/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[11px] font-bold tabular-nums">
                      #{toBengaliNumber(row.serialNumber)}
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-800 truncate">
                      {row.applicationId}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded border text-[11px] font-bold shrink-0 ${getUnifiedStatusBadgeClass(
                      row.status
                    )}`}
                  >
                    {row.statusLabelBn}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {row.applicationType === 'humanitarian' ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
                      <HandHeart className="w-3 h-3" />
                      <span>{row.typeLabelBn}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 text-red-800 border border-red-200 text-[11px] font-bold">
                      <Droplet className="w-3 h-3" />
                      <span>{row.typeLabelBn}</span>
                    </span>
                  )}
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {row.createdAt ? formatBengaliDate(row.createdAt) : ''}
                  </span>
                </div>

                <div>
                  <p className="text-sm font-bold text-slate-900">{row.title}</p>
                  {row.subtitle && <p className="text-xs text-slate-500">{row.subtitle}</p>}
                </div>

                <p className="text-xs bg-white border border-slate-200 rounded-xl p-2.5 text-slate-700">
                  <strong>সর্বশেষ আপডেট:</strong> {row.latestComment}
                </p>

                <Link
                  to={`/my-applications/${row.applicationType}/${row.id}`}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>বিস্তারিত দেখুন</span>
                </Link>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
};
