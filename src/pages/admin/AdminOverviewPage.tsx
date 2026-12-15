import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Calendar,
  CheckCircle2,
  Database,
  DollarSign,
  Droplet,
  HandHeart,
  Receipt,
  ShieldCheck,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { markNotificationReadDoc, seedOfficialDatabase } from '../../services/firestoreService';
import { NotificationItem } from '../../types';
import {
  calculateFinancialSummary,
  canCoordinateBlood,
  canManageFinances,
  canManageMembers,
  formatBengaliDate,
  formatTaka,
  getAdminAssignmentStatusLabel,
  resolveNotificationTargetRoute,
  toBengaliNumber,
} from '../../utils/logic';

export const AdminOverviewPage: React.FC = () => {
  const {
    firebaseUser,
    notifications,
    unreadNotificationsCount,
    effectiveRole,
    effectiveRoleNameBn,
    effectivePermissions,
    hasPermission,
    isSuperAdmin,
    isDbSeeded,
    members,
    countsSummary,
    memberApplications,
    donations,
    expenses,
    events,
    bloodRequests,
    assistanceApplications,
    auditLogs,
    addToast,
  } = useApp();

  const [seeding, setSeeding] = useState(false);
  const navigate = useNavigate();

  const financial = useMemo(
    () => calculateFinancialSummary(donations, expenses),
    [donations, expenses]
  );

  const approvedMembersCount = useMemo(
    () => members.filter((m) => m.status === 'approved').length,
    [members]
  );

  const unregisteredMembersCount = useMemo(
    () => members.filter((m) => !m.uid || !m.uid.trim()).length,
    [members]
  );

  const pendingAppsCount = useMemo(
    () => memberApplications.filter((a) => a.status === 'pending' || a.status === 'under_review').length,
    [memberApplications]
  );

  const upcomingPublishedEventsCount = useMemo(
    () => events.filter((e) => e.published && e.status === 'upcoming').length,
    [events]
  );

  const activeBloodRequestsCount = useMemo(
    () =>
      bloodRequests.filter(
        (b) =>
          b.status === 'pending' ||
          b.status === 'under_review' ||
          b.status === 'approved' ||
          b.status === 'searching_donor' ||
          b.status === 'donor_found'
      ).length,
    [bloodRequests]
  );

  const openAssistanceCount = useMemo(
    () => assistanceApplications.filter((a) => a.status === 'submitted' || a.status === 'under_review').length,
    [assistanceApplications]
  );

  const canSeeMembers = isSuperAdmin || canManageMembers(effectiveRole, effectivePermissions);
  const canSeeApplications =
    isSuperAdmin || hasPermission('applications.view') || hasPermission('applications.review');
  const canSeeRoles = isSuperAdmin || hasPermission('roles.manage');
  const canSeeBlood = isSuperAdmin || canCoordinateBlood(effectiveRole, effectivePermissions);
  const canSeeFinances = isSuperAdmin || canManageFinances(effectiveRole, effectivePermissions);
  const canSeeEvents =
    isSuperAdmin ||
    hasPermission('events.create') ||
    hasPermission('events.edit') ||
    hasPermission('events.delete');
  const canSeeAssistance = isSuperAdmin || hasPermission('assistance.manage');
  const canSeeAuditLogs = isSuperAdmin || hasPermission('audit_logs.view');

  const recentNotifications = useMemo(() => notifications.slice(0, 6), [notifications]);
  const recentActivities = useMemo(() => auditLogs.slice(0, 6), [auditLogs]);

  const handleOpenNotification = async (item: NotificationItem) => {
    try {
      if (!item.isRead && firebaseUser?.uid) {
        await markNotificationReadDoc(item, firebaseUser.uid);
      }
    } catch {
      // Navigation remains non-blocking
    }
    navigate(resolveNotificationTargetRoute(item));
  };

  const handleSeedDatabase = async () => {
    setSeeding(true);
    try {
      const { seededCount } = await seedOfficialDatabase();
      addToast({
        type: 'success',
        title: 'অফিসিয়াল ডাটাবেজ সিডিং সম্পন্ন',
        message: `মোট ${toBengaliNumber(seededCount)}টি অফিসিয়াল রেকর্ড Firestore-এ সংরক্ষিত হয়েছে।`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'ডাটাবেজ সিডিং ব্যর্থ হয়েছে',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-emerald-700">{effectiveRoleNameBn}</p>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">প্রশাসনিক ড্যাশবোর্ড</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canSeeRoles && (
            <Link
              to="/admin/roles"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-xs font-bold text-white transition"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>অ্যাডমিন রোল পরিচালনা</span>
            </Link>
          )}
          {canSeeAuditLogs && (
            <Link
              to="/admin/audit-logs"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition"
            >
              <Activity className="w-4 h-4 text-emerald-700" />
              <span className="tabular-nums">অডিট লগ ({toBengaliNumber(auditLogs.length)})</span>
            </Link>
          )}
        </div>
      </div>

      {/* Super Admin Initial Seeding Banner */}
      {isSuperAdmin && !isDbSeeded && (
        <div className="bg-emerald-900 text-white rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-emerald-300 text-xs font-bold">
              <Database className="w-4 h-4" />
              <span>প্রাথমিক Firestore ডাটাবেজ সেটআপ</span>
            </div>
            <h2 className="text-base sm:text-lg font-bold">
              অফিসিয়াল ৭৪ সদস্য ও সংস্থার মূল তথ্য ক্লাউড ডাটাবেজে সংযুক্ত করুন
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100">
              ১–৭৪ ক্রমিক সদস্য, পদবী ও পেমেন্ট মাধ্যম স্থায়ীভাবে সংরক্ষণ করতে সিড বাটনে ক্লিক করুন।
            </p>
          </div>
          <button
            type="button"
            onClick={handleSeedDatabase}
            disabled={seeding}
            className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 text-xs sm:text-sm font-bold shrink-0 cursor-pointer transition"
          >
            {seeding ? 'সিড হচ্ছে...' : 'প্রাথমিক ডাটাবেজ সিড করুন'}
          </button>
        </div>
      )}

      {/* Exact 10 KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {canSeeMembers && (
          <>
            <Link
              to="/admin/members"
              className="bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-5 flex items-center justify-between gap-3 transition"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-500">মোট সদস্য</p>
                <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {toBengaliNumber(members.length)} জন
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
            </Link>

            <Link
              to="/admin/members"
              className="bg-white border border-slate-200 hover:border-slate-400 rounded-2xl p-5 flex items-center justify-between gap-3 transition"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-500">নিবন্ধন না করা সদস্য</p>
                <p className="text-2xl font-bold text-slate-800 mt-1 tabular-nums">
                  {toBengaliNumber(unregisteredMembersCount)} জন
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                <UserX className="w-5 h-5" />
              </div>
            </Link>
          </>
        )}

        {canSeeApplications && (
          <Link
            to="/admin/applications"
            className="bg-white border border-slate-200 hover:border-amber-300 rounded-2xl p-5 flex items-center justify-between gap-3 transition"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500">অপেক্ষমাণ সদস্য আবেদন</p>
              <p className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">
                {toBengaliNumber(pendingAppsCount)} টি
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
          </Link>
        )}

        {canSeeMembers && (
          <Link
            to="/admin/members"
            className="bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-5 flex items-center justify-between gap-3 transition"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500">অনুমোদিত সদস্য</p>
              <p className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
                {toBengaliNumber(countsSummary.approvedMembersCount ?? approvedMembersCount)} জন
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </Link>
        )}

        {canSeeFinances && (
          <>
            <Link
              to="/admin/donations"
              className="bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-5 flex items-center justify-between gap-3 transition"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-500">মোট যাচাইকৃত অনুদান</p>
                <p className="text-xl font-bold text-emerald-700 mt-1 tabular-nums truncate">
                  {formatTaka(financial.totalVerifiedDonations)}
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <DollarSign className="w-5 h-5" />
              </div>
            </Link>

            <Link
              to="/admin/expenses"
              className="bg-white border border-slate-200 hover:border-blue-300 rounded-2xl p-5 flex items-center justify-between gap-3 transition"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-500">মোট অনুমোদিত ব্যয়</p>
                <p className="text-xl font-bold text-blue-700 mt-1 tabular-nums truncate">
                  {formatTaka(financial.totalApprovedExpenses)}
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                <Receipt className="w-5 h-5" />
              </div>
            </Link>
          </>
        )}

        {canSeeEvents && (
          <Link
            to="/admin/events"
            className="bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-5 flex items-center justify-between gap-3 transition"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500">চলমান কর্মসূচি</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {toBengaliNumber(upcomingPublishedEventsCount)} টি
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
          </Link>
        )}

        {canSeeBlood && (
          <Link
            to="/admin/blood"
            className="bg-white border border-slate-200 hover:border-red-300 rounded-2xl p-5 flex items-center justify-between gap-3 transition"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500">জরুরি রক্তের অনুরোধ</p>
              <p className="text-2xl font-bold text-red-700 mt-1 tabular-nums">
                {toBengaliNumber(activeBloodRequestsCount)} টি
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <Droplet className="w-5 h-5" />
            </div>
          </Link>
        )}

        {canSeeAssistance && (
          <Link
            to="/admin/assistance"
            className="bg-white border border-slate-200 hover:border-blue-300 rounded-2xl p-5 flex items-center justify-between gap-3 transition"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500">নতুন সহায়তা আবেদন</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {toBengaliNumber(openAssistanceCount)} টি
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <HandHeart className="w-5 h-5" />
            </div>
          </Link>
        )}

        <Link
          to="/notifications"
          className="bg-white border border-slate-200 hover:border-amber-300 rounded-2xl p-5 flex items-center justify-between gap-3 transition"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-500">নতুন নোটিফিকেশন</p>
            <p className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">
              {toBengaliNumber(unreadNotificationsCount)} টি
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Bell className="w-5 h-5" />
          </div>
        </Link>
      </div>

      {/* Recent Notifications & Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Notifications */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Bell className="w-4 h-4 text-emerald-700" />
              <span>সাম্প্রতিক নোটিফিকেশন</span>
              {unreadNotificationsCount > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-red-50 text-red-700 text-[11px] font-bold tabular-nums">
                  {toBengaliNumber(unreadNotificationsCount)} অপঠিত
                </span>
              )}
            </h2>
            <Link to="/notifications" className="text-xs font-bold text-emerald-700 hover:underline">
              সব দেখুন
            </Link>
          </div>

          {recentNotifications.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">বর্তমানে কোনো নোটিফিকেশন নেই।</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentNotifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleOpenNotification(item)}
                  className="w-full text-left py-3 px-2 -mx-2 flex items-start justify-between gap-3 hover:bg-slate-50 rounded-xl transition cursor-pointer"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      {!item.isRead && (
                        <Bell className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      )}
                      {item.type === 'user_signup' && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold shrink-0">
                          নতুন সাইন-আপ
                        </span>
                      )}
                      <span
                        className={`text-xs truncate ${
                          item.isRead ? 'font-semibold text-slate-700' : 'font-bold text-slate-900'
                        }`}
                      >
                        {item.title}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 line-clamp-1">
                      {item.message || item.body}
                    </p>
                    {item.type === 'user_signup' && item.actorEmail && (
                      <p className="text-[11px] text-slate-400 font-mono truncate">
                        {item.actorEmail} • UID: {item.actorUid}
                      </p>
                    )}
                  </div>
                  {item.createdAt && (
                    <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                      {formatBengaliDate(item.createdAt)}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Recent Activities */}
        {canSeeAuditLogs && (
          <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-700" />
                <span>সাম্প্রতিক কার্যক্রম</span>
              </h2>
              <Link to="/admin/audit-logs" className="text-xs font-bold text-emerald-700 hover:underline">
                সব দেখুন
              </Link>
            </div>

            {recentActivities.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">এখনো কোনো কার্যক্রম রেকর্ড হয়নি।</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentActivities.map((log) => (
                  <div key={log.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-bold text-slate-900 truncate">{log.actionType}</p>
                      <p className="text-slate-500 truncate">
                        {log.affectedCollection} / {log.affectedRecordId}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-slate-600 font-mono text-[11px] truncate max-w-[160px]">
                        {log.adminEmail}
                      </p>
                      {log.createdAt && (
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          {formatBengaliDate(log.createdAt)}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
