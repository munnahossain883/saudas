import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, CheckCircle2, Lock } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { MemberAvatar } from '../../components/MemberAvatar';
import { useApp } from '../../contexts/AppContext';
import { markAllNotificationsReadDoc, markNotificationReadDoc } from '../../services/firestoreService';
import { NotificationItem } from '../../types';
import {
  formatBengaliDate,
  partitionNotifications,
  resolveNotificationTargetRoute,
  toBengaliNumber,
} from '../../utils/logic';

function getNotificationTypeLabelBn(type: NotificationItem['type']): { label: string; className: string } {
  switch (type) {
    case 'blood_request':
      return { label: 'রক্তদান', className: 'bg-red-100 text-red-800' };
    case 'assistance':
      return { label: 'মানবিক সহায়তা', className: 'bg-emerald-100 text-emerald-800' };
    case 'membership':
      return { label: 'সদস্যপদ', className: 'bg-emerald-100 text-emerald-800' };
    case 'admin_role':
      return { label: 'অ্যাডমিন দায়িত্ব', className: 'bg-indigo-100 text-indigo-800' };
    case 'donation':
      return { label: 'অনুদান', className: 'bg-blue-100 text-blue-800' };
    case 'admin_alert':
      return { label: 'প্রশাসনিক সতর্কতা', className: 'bg-amber-100 text-amber-900' };
    case 'event':
      return { label: 'ইভেন্ট', className: 'bg-purple-100 text-purple-800' };
    case 'messenger':
      return { label: 'মেসেঞ্জার', className: 'bg-cyan-100 text-cyan-800' };
    case 'user_signup':
      return { label: 'নতুন সাইন-আপ', className: 'bg-sky-100 text-sky-800' };
    default:
      return { label: 'নোটিশ', className: 'bg-slate-100 text-slate-700' };
  }
}

export const NotificationsPage: React.FC = () => {
  const { firebaseUser, notifications, unreadNotificationsCount, addToast } = useApp();
  const [markingAll, setMarkingAll] = useState(false);
  const navigate = useNavigate();

  const { unread, read } = useMemo(
    () => partitionNotifications(notifications),
    [notifications]
  );

  if (!firebaseUser) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4">
          <Lock className="w-10 h-10 text-emerald-700 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900">নোটিফিকেশন দেখতে সাইন-ইন করুন</h1>
          <Link
            to="/login"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-bold"
          >
            সাইন ইন করুন
          </Link>
        </div>
      </div>
    );
  }

  const handleOpenNotification = async (item: NotificationItem) => {
    try {
      if (!item.isRead) {
        await markNotificationReadDoc(item, firebaseUser.uid);
      }
      navigate(resolveNotificationTargetRoute(item));
    } catch {
      addToast({ type: 'error', title: 'নোটিফিকেশন আপডেট করা যায়নি' });
    }
  };

  const handleMarkAllRead = async () => {
    if (unread.length === 0) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsReadDoc(unread, firebaseUser.uid);
      addToast({ type: 'success', title: 'সকল নোটিফিকেশন পঠিত হিসেবে চিহ্নিত হয়েছে' });
    } catch {
      addToast({ type: 'error', title: 'নোটিফিকেশন আপডেট করা যায়নি' });
    } finally {
      setMarkingAll(false);
    }
  };

  const renderNotificationCard = (n: NotificationItem) => {
    const typeBadge = getNotificationTypeLabelBn(n.type);
    const displayText = n.message || n.body;
    return (
      <button
        key={n.id}
        type="button"
        onClick={() => void handleOpenNotification(n)}
        className={`w-full text-left rounded-2xl p-4 sm:p-5 border transition cursor-pointer flex items-start justify-between gap-4 ${
          n.isRead
            ? 'bg-white border-slate-200 hover:border-slate-300'
            : 'bg-emerald-50/70 border-emerald-300 hover:border-emerald-400'
        }`}
      >
        <div className="flex items-start gap-3 min-w-0 flex-1">
          {n.type === 'user_signup' && (
            <MemberAvatar
              src={n.actorPhotoUrl}
              name={n.actorName || n.title}
              className="w-11 h-11 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
            />
          )}
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${typeBadge.className}`}>
                {typeBadge.label}
              </span>
              <h2 className="text-sm font-bold text-slate-900">{n.title}</h2>
              {!n.isRead && (
                <span className="px-2 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-bold">
                  নতুন
                </span>
              )}
            </div>
            {displayText && (
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{displayText}</p>
            )}
            {n.type === 'user_signup' && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                {n.actorName && <span className="font-semibold text-slate-700">{n.actorName}</span>}
                {n.actorEmail && <span className="break-all">{n.actorEmail}</span>}
                {n.actorUid && <span className="font-mono">UID: {n.actorUid}</span>}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 tabular-nums">
              {(n.registeredAt || n.createdAt) && (
                <span>{formatBengaliDate(n.registeredAt || n.createdAt)}</span>
              )}
              {n.isRead && n.readAt && (
                <span className="text-emerald-700 font-medium">
                  পঠিত: {formatBengaliDate(n.readAt)}
                </span>
              )}
            </div>
          </div>
        </div>
        {n.isRead ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />
        ) : (
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 shrink-0 mt-1.5" />
        )}
      </button>
    );
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-emerald-700">ব্যক্তিগত ও সাংগঠনিক বিজ্ঞপ্তি</p>
          <div className="flex items-center gap-2.5 mt-0.5">
            <h1 className="text-2xl font-bold text-slate-900">নোটিফিকেশন কেন্দ্র</h1>
            {unreadNotificationsCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-lg bg-red-50 text-red-700 text-xs font-bold tabular-nums">
                {toBengaliNumber(unreadNotificationsCount)} টি অপঠিত
              </span>
            )}
          </div>
        </div>
        {unread.length > 0 && (
          <button
            type="button"
            disabled={markingAll}
            onClick={() => void handleMarkAllRead()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer shrink-0 transition"
          >
            <CheckCheck className="w-4 h-4" />
            <span>
              {markingAll
                ? 'আপডেট হচ্ছে...'
                : `সব পড়া হয়েছে (${toBengaliNumber(unread.length)})`}
            </span>
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="কোনো নোটিফিকেশন নেই"
          description="নতুন রক্তের অনুরোধ, আবেদন আপডেট বা ঘোষণা এলে এখানে দেখতে পাবেন।"
        />
      ) : (
        <div className="space-y-6">
          {unread.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-600" />
                <span className="tabular-nums">
                  নতুন ও অপঠিত নোটিফিকেশন ({toBengaliNumber(unread.length)})
                </span>
              </h2>
              <div className="space-y-2.5">{unread.map(renderNotificationCard)}</div>
            </section>
          )}

          {read.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-slate-500 tabular-nums">
                পূর্ববর্তী পঠিত নোটিফিকেশন ({toBengaliNumber(read.length)})
              </h2>
              <div className="space-y-2.5">{read.map(renderNotificationCard)}</div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
