import React, { useMemo } from 'react';
import { Bell, Calendar, Megaphone } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { useApp } from '../../contexts/AppContext';
import { formatBengaliDate } from '../../utils/logic';

export const NoticesPage: React.FC = () => {
  const { announcements, isApprovedMember, moduleLoading } = useApp();
  const isLoading = Boolean(moduleLoading.announcements && announcements.length === 0);

  const visibleNotices = useMemo(() => {
    return announcements.filter(
      (n) => n.published && (n.audience === 'public' || isApprovedMember)
    );
  }, [announcements, isApprovedMember]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <p className="text-xs font-bold text-emerald-700">নোটিশ ও ঘোষণা</p>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">অফিশিয়াল নোটিশ বোর্ড</h1>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-2xl p-6 border border-slate-200 animate-pulse space-y-3">
              <div className="flex justify-between">
                <div className="h-3 w-28 bg-emerald-100 rounded" />
                <div className="h-3 w-24 bg-slate-100 rounded" />
              </div>
              <div className="h-5 w-2/3 bg-slate-200 rounded" />
              <div className="h-3 w-full bg-slate-100 rounded" />
              <div className="h-3 w-4/5 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : visibleNotices.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="কোনো প্রকাশিত নোটিশ নেই"
          description="নতুন কোনো অফিশিয়াল ঘোষণা প্রকাশিত হলে এখানে তালিকাভুক্ত হবে।"
        />
      ) : (
        <div className="space-y-4">
          {visibleNotices.map((notice) => (
            <article
              key={notice.id}
              className={`bg-white rounded-2xl p-6 border space-y-2.5 ${
                notice.priority === 'urgent' ? 'border-amber-300 bg-amber-50/30' : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                  <Megaphone className="w-3.5 h-3.5" />
                  {notice.priority === 'urgent' ? 'জরুরি বিজ্ঞপ্তি' : 'সাধারণ নোটিশ'}
                  {notice.audience === 'members' && ' • সদস্যদের জন্য'}
                </span>
                <span className="text-xs text-slate-500 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {formatBengaliDate(notice.createdAt)}
                </span>
              </div>
              <h2 className="text-lg font-bold text-slate-900">{notice.title}</h2>
              {notice.imageUrl && (
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 max-h-96">
                  <img
                    src={notice.imageUrl}
                    alt={notice.title}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full max-h-96 object-cover"
                  />
                </div>
              )}
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {notice.content}
              </p>
              <p className="text-xs text-slate-500 pt-1">প্রকাশক: {notice.authorName}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

