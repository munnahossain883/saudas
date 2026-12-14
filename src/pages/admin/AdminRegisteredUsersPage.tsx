import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Mail,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { MemberAvatar } from '../../components/MemberAvatar';
import { useApp } from '../../contexts/AppContext';
import {
  adminLinkMemberToUserAccount,
  sendMembershipInviteNotification,
} from '../../services/firestoreService';
import { MembershipStatus } from '../../types';
import {
  CrossReferencedRegisteredUser,
  filterRegisteredUsers,
  formatBengaliDate,
  getRoleLabelBn,
  getStatusLabelBn,
  paginateItems,
  resolveCrossReferencedRegisteredUsers,
  toBengaliNumber,
} from '../../utils/logic';

const PAGE_SIZE = 15;

function formatDateTimeBn(iso?: string): string {
  if (!iso) return 'তথ্য নেই';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const datePart = formatBengaliDate(iso);
  const timePart = d.toLocaleTimeString('bn-BD', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} • ${timePart}`;
}

function getMembershipBadgeStyle(status: MembershipStatus): string {
  switch (status) {
    case 'approved':
      return 'bg-emerald-100 text-emerald-800';
    case 'pending':
      return 'bg-amber-100 text-amber-800';
    case 'suspended':
      return 'bg-amber-100 text-amber-900';
    case 'expired':
      return 'bg-slate-200 text-slate-800';
    case 'banned':
    case 'rejected':
      return 'bg-red-100 text-red-700';
    default:
      return 'bg-slate-100 text-slate-700';
  }
}

export const AdminRegisteredUsersPage: React.FC = () => {
  const {
    registeredUsers,
    members,
    privateMembers,
    isSuperAdmin,
    hasPermission,
    addToast,
  } = useApp();

  const canEditMemberAccounts = isSuperAdmin || hasPermission('members.edit');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | MembershipStatus>('all');
  const [page, setPage] = useState(1);
  const [viewingUser, setViewingUser] = useState<CrossReferencedRegisteredUser | null>(null);
  const [invitingUid, setInvitingUid] = useState<string | null>(null);
  const [syncingUid, setSyncingUid] = useState<string | null>(null);
  const [invitedUids, setInvitedUids] = useState<Record<string, boolean>>({});

  const crossReferencedUsers = useMemo(
    () => resolveCrossReferencedRegisteredUsers(registeredUsers, members, privateMembers),
    [registeredUsers, members, privateMembers]
  );

  const stats = useMemo(() => {
    const total = crossReferencedUsers.length;
    const notMember = crossReferencedUsers.filter(
      (u) => u.effectiveMembershipStatus === 'not_a_member'
    ).length;
    const pending = crossReferencedUsers.filter(
      (u) => u.effectiveMembershipStatus === 'pending'
    ).length;
    const approved = crossReferencedUsers.filter(
      (u) => u.effectiveMembershipStatus === 'approved'
    ).length;
    return { total, notMember, pending, approved };
  }, [crossReferencedUsers]);

  const filtered = useMemo(
    () => filterRegisteredUsers(crossReferencedUsers, search, statusFilter),
    [crossReferencedUsers, search, statusFilter]
  );

  const paginated = useMemo(
    () => paginateItems(filtered, page, PAGE_SIZE),
    [filtered, page]
  );

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const handleFilterChange = (next: 'all' | MembershipStatus) => {
    setStatusFilter(next);
    setPage(1);
  };

  const handleSendInvite = async (user: CrossReferencedRegisteredUser) => {
    setInvitingUid(user.uid);
    try {
      await sendMembershipInviteNotification(user);
      setInvitedUids((prev) => ({ ...prev, [user.uid]: true }));
      addToast({
        type: 'success',
        title: 'সদস্য আবেদনের আমন্ত্রণ পাঠানো হয়েছে',
        message: `${user.displayName}-কে পোর্টালে সদস্যপদ আবেদনের বিজ্ঞপ্তি পাঠানো হয়েছে।`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'আমন্ত্রণ পাঠানো যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setInvitingUid(null);
    }
  };

  const handleRepairSync = async (user: CrossReferencedRegisteredUser) => {
    if (!user.linkedMember || !canEditMemberAccounts) return;
    setSyncingUid(user.uid);
    try {
      await adminLinkMemberToUserAccount({
        member: user.linkedMember,
        userAccount: user,
        isRepair: true,
      });
      addToast({
        type: 'success',
        title: 'সদস্যপদ সংযোগ সিঙ্ক হয়েছে',
        message: `${user.displayName}-এর অ্যাকাউন্ট এখন ${user.linkedMember.memberIdCode}-এর সাথে সিঙ্ক রয়েছে।`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'সিঙ্ক সম্পন্ন করা যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setSyncingUid(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">নতুন নিবন্ধিত ব্যবহারকারী</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Google অ্যাকাউন্ট দিয়ে সাইন-আপ করা সকল সাধারণ ব্যবহারকারীর তথ্য, সদস্য রেকর্ড ক্রস-রেফারেন্স স্ট্যাটাস ও আমন্ত্রণ পরিচালনা করুন।
        </p>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500">মোট নিবন্ধিত</p>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {toBengaliNumber(stats.total)} জন
          </p>
        </div>

        <div className="bg-white border border-sky-200 rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-sky-800 font-semibold">সদস্য নন</p>
            <UserPlus className="w-4 h-4 text-sky-600" />
          </div>
          <p className="text-2xl font-bold text-sky-900 mt-1 tabular-nums">
            {toBengaliNumber(stats.notMember)} জন
          </p>
        </div>

        <div className="bg-white border border-amber-200 rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-amber-700 font-semibold">আবেদন অপেক্ষমাণ</p>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-amber-800 mt-1 tabular-nums">
            {toBengaliNumber(stats.pending)} জন
          </p>
        </div>

        <div className="bg-white border border-emerald-200 rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-emerald-700 font-semibold">অনুমোদিত সদস্য</p>
            <UserCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-emerald-800 mt-1 tabular-nums">
            {toBengaliNumber(stats.approved)} জন
          </p>
        </div>
      </div>

      {/* Search & Status Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="নাম, Google ইমেইল বা সদস্য আইডি দিয়ে খুঁজুন..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: 'all', label: `সকল (${toBengaliNumber(stats.total)})` },
              { key: 'not_a_member', label: `সদস্য নন (${toBengaliNumber(stats.notMember)})` },
              { key: 'pending', label: `আবেদন অপেক্ষমাণ (${toBengaliNumber(stats.pending)})` },
              { key: 'approved', label: `অনুমোদিত সদস্য (${toBengaliNumber(stats.approved)})` },
              { key: 'suspended', label: 'সাময়িক স্থগিত' },
              { key: 'banned', label: 'নিষিদ্ধ' },
              { key: 'expired', label: 'মেয়াদোত্তীর্ণ' },
              { key: 'rejected', label: 'প্রত্যাখ্যাত' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleFilterChange(tab.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                statusFilter === tab.key
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Users List */}
      {paginated.items.length === 0 ? (
        <EmptyState
          icon={UserPlus}
          title="কোনো নিবন্ধিত ব্যবহারকারী পাওয়া যায়নি"
          description="Google অ্যাকাউন্ট দিয়ে নতুন কেউ সাইন-আপ করলে অথবা ফিল্টার পরিবর্তন করলে তালিকাটি এখানে দেখতে পাবেন।"
        />
      ) : (
        <div className="space-y-3">
          {paginated.items.map((u) => {
            const isApproved = u.effectiveMembershipStatus === 'approved';
            const isPending = u.effectiveMembershipStatus === 'pending';
            const wasInvited = Boolean(invitedUids[u.uid]);

            return (
              <div
                key={u.uid}
                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <MemberAvatar
                    src={u.photoURL}
                    name={u.displayName}
                    className="w-14 h-14 rounded-2xl object-cover border border-slate-200 bg-slate-100 shrink-0"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900 truncate">{u.displayName}</h2>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${getMembershipBadgeStyle(
                          u.effectiveMembershipStatus
                        )}`}
                      >
                        {getStatusLabelBn(u.effectiveMembershipStatus)}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 text-[11px] font-semibold">
                        {getRoleLabelBn(u.effectiveAccountRole)}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-mono">
                        {u.providerId || 'google.com'}
                      </span>
                      {u.hasSyncMismatch && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-bold">
                          <AlertTriangle className="w-3 h-3" />
                          <span>সিঙ্ক অসামঞ্জস্য</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 break-all">
                        <Mail className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                        {u.email || 'ইমেইল পাওয়া যায়নি'}
                      </span>
                      {(u.linkedMember?.memberIdCode || u.memberIdCode) && (
                        <span className="font-mono font-bold text-emerald-800">
                          সদস্য আইডি: {u.linkedMember?.memberIdCode || u.memberIdCode}
                        </span>
                      )}
                      {u.linkedMember?.designation && (
                        <span className="text-emerald-700 font-semibold">
                          পদবী: {u.linkedMember.designation}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400 tabular-nums">
                      <span>নিবন্ধন: {formatDateTimeBn(u.registeredAt)}</span>
                      <span>সর্বশেষ লগইন: {formatDateTimeBn(u.lastLoginAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewingUser(u)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer transition"
                  >
                    <Eye className="w-3.5 h-3.5 text-emerald-700" />
                    <span>বিস্তারিত দেখুন</span>
                  </button>

                  {u.hasSyncMismatch && u.linkedMember && canEditMemberAccounts && (
                    <button
                      type="button"
                      disabled={syncingUid === u.uid}
                      onClick={() => void handleRepairSync(u)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{syncingUid === u.uid ? 'সিঙ্ক হচ্ছে...' : 'সংযোগ সিঙ্ক করুন'}</span>
                    </button>
                  )}

                  {isApproved ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>অনুমোদিত সদস্য</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={invitingUid === u.uid}
                      onClick={() => void handleSendInvite(u)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-60 ${
                        wasInvited
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                      }`}
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        {invitingUid === u.uid
                          ? 'পাঠানো হচ্ছে...'
                          : wasInvited
                          ? 'আমন্ত্রণ পাঠানো হয়েছে'
                          : isPending
                          ? 'আবেদন অনুস্মারক পাঠান'
                          : 'সদস্য আবেদনের আমন্ত্রণ পাঠান'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {paginated.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-slate-500 tabular-nums">
                পৃষ্ঠা {toBengaliNumber(paginated.currentPage)} / {toBengaliNumber(paginated.totalPages)} (মোট{' '}
                {toBengaliNumber(paginated.totalItems)} জন)
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={paginated.currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  পূর্ববর্তী
                </button>
                <button
                  type="button"
                  disabled={paginated.currentPage >= paginated.totalPages}
                  onClick={() => setPage((p) => Math.min(paginated.totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  পরবর্তী
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* User Profile Details Modal */}
      {viewingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden border border-slate-200">
            <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                নিবন্ধিত ব্যবহারকারীর প্রোফাইল
              </h2>
              <button
                type="button"
                onClick={() => setViewingUser(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-4">
              <div className="flex items-center gap-4 bg-slate-50 border border-slate-200 rounded-2xl p-4">
                <MemberAvatar
                  src={viewingUser.photoURL}
                  name={viewingUser.displayName}
                  className="w-20 h-20 rounded-2xl object-cover border-2 border-emerald-600 bg-white shrink-0"
                />
                <div className="min-w-0 space-y-1">
                  <h3 className="text-lg font-bold text-slate-900">{viewingUser.displayName}</h3>
                  <p className="text-xs text-slate-600 break-all">{viewingUser.email}</p>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${getMembershipBadgeStyle(
                        viewingUser.effectiveMembershipStatus
                      )}`}
                    >
                      {getStatusLabelBn(viewingUser.effectiveMembershipStatus)}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 text-[11px] font-bold">
                      {getRoleLabelBn(viewingUser.effectiveAccountRole)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-2xl p-4">
                <div>
                  <span className="text-slate-500 block">প্রোভাইডার আইডি</span>
                  <strong className="text-slate-900 font-mono">{viewingUser.providerId}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">অ্যাকাউন্ট অবস্থা</span>
                  <strong className="text-emerald-800">
                    {getStatusLabelBn(viewingUser.accountStatus)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">নিবন্ধনের সময়</span>
                  <strong className="text-slate-900 tabular-nums">
                    {formatDateTimeBn(viewingUser.registeredAt)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">সর্বশেষ লগইন</span>
                  <strong className="text-slate-900 tabular-nums">
                    {formatDateTimeBn(viewingUser.lastLoginAt)}
                  </strong>
                </div>
                {(viewingUser.linkedMember?.memberIdCode || viewingUser.memberIdCode) && (
                  <div className="sm:col-span-2">
                    <span className="text-slate-500 block">বরাদ্দকৃত সদস্য আইডি ও পদবী</span>
                    <strong className="text-emerald-800 font-mono">
                      {viewingUser.linkedMember?.memberIdCode || viewingUser.memberIdCode}
                    </strong>
                    {viewingUser.linkedMember?.designation && (
                      <span className="ml-2 text-slate-700 font-semibold">
                        ({viewingUser.linkedMember.designation})
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 text-xs text-emerald-900 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <p>
                  Google সাইন-আপের মাধ্যমে কোনো ব্যবহারকারী স্বয়ংক্রিয়ভাবে সদস্য বা অ্যাডমিন হন না। সদস্যপদ পেতে আবেদন জমা দিয়ে অ্যাডমিনের অনুমোদন নিতে হয় অথবা এডমিন প্যানেল থেকে সংযুক্ত করতে হয়।
                </p>
              </div>
            </div>

            <div className="shrink-0 p-4 border-t border-slate-100 bg-white flex flex-wrap justify-end gap-2">
              {viewingUser.hasSyncMismatch && viewingUser.linkedMember && canEditMemberAccounts && (
                <button
                  type="button"
                  disabled={syncingUid === viewingUser.uid}
                  onClick={() => void handleRepairSync(viewingUser)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>সংযোগ সিঙ্ক করুন</span>
                </button>
              )}
              {viewingUser.effectiveMembershipStatus !== 'approved' && (
                <button
                  type="button"
                  disabled={invitingUid === viewingUser.uid}
                  onClick={() => void handleSendInvite(viewingUser)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>সদস্য আবেদনের আমন্ত্রণ পাঠান</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewingUser(null)}
                className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
