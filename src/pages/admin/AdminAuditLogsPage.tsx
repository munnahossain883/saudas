import React, { useMemo, useState } from 'react';
import { collection, DocumentData, orderBy, query, QueryDocumentSnapshot } from 'firebase/firestore';
import { Activity, Loader2, Lock, Search } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { TableSkeleton } from '../../components/SkeletonCard';
import { useApp } from '../../contexts/AppContext';
import { useFirestoreCursorPagination } from '../../hooks/useFirestoreCursorPagination';
import { db } from '../../lib/firebase';
import { AuditLogItem } from '../../types';
import { formatBengaliDate, toBengaliNumber } from '../../utils/logic';

function formatAuditTs(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function mapAuditDoc(d: QueryDocumentSnapshot<DocumentData>): AuditLogItem {
  const data = d.data() as Record<string, unknown>;
  return {
    ...(data as Omit<AuditLogItem, 'id' | 'createdAt'>),
    id: d.id,
    createdAt: formatAuditTs(data.createdAt),
  } as AuditLogItem;
}

export const AdminAuditLogsPage: React.FC = () => {
  const { countsSummary } = useApp();
  const [search, setSearch] = useState('');

  const orderedAuditQuery = useMemo(
    () => query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc')),
    []
  );
  const fallbackAuditQuery = useMemo(() => query(collection(db, 'audit_logs')), []);

  const cursorPaged = useFirestoreCursorPagination<AuditLogItem>({
    moduleKey: 'audit_logs',
    enabled: true,
    pageSize: 20,
    baseQuery: orderedAuditQuery,
    fallbackQueryWithoutOrderBy: fallbackAuditQuery,
    mapDoc: mapAuditDoc,
    resetKey: 'admin_audit_logs',
  });

  const filtered = useMemo(
    () =>
      cursorPaged.items.filter((log) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
          log.actionType.toLowerCase().includes(q) ||
          log.adminEmail.toLowerCase().includes(q) ||
          log.affectedCollection.toLowerCase().includes(q) ||
          log.affectedRecordId.toLowerCase().includes(q)
        );
      }),
    [cursorPaged.items, search]
  );

  const totalRecordCount =
    countsSummary.auditLogsCount !== null
      ? Math.max(countsSummary.auditLogsCount, cursorPaged.items.length)
      : cursorPaged.items.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">অপরিবর্তনীয় প্রশাসনিক অডিট লগ</h1>
          <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
            <Lock className="w-3.5 h-3.5 text-emerald-700" />
            <span>
              নিরাপত্তার স্বার্থে অডিট লগ কখনো সম্পাদনা বা মুছে ফেলা যায় না (সর্বমোট{' '}
              {toBengaliNumber(totalRecordCount)}টি রেকর্ড, লোডকৃত {toBengaliNumber(cursorPaged.items.length)}টি)।
            </span>
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="কার্যক্রম বা এডমিন ইমেইল খুঁজুন..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
          />
        </div>
      </div>

      {cursorPaged.loadingInitial ? (
        <TableSkeleton rows={8} cols={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="কোনো অডিট লগ পাওয়া যায়নি"
          description="প্রশাসনিক কার্যক্রম পরিচালিত হলে এখানে স্বয়ংক্রিয়ভাবে সংরক্ষিত হবে।"
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-3 px-4 font-bold">তারিখ</th>
                <th className="py-3 px-4 font-bold">কার্যক্রম (Action)</th>
                <th className="py-3 px-4 font-bold">কালেকশন ও রেকর্ড</th>
                <th className="py-3 px-4 font-bold">প্রশাসক</th>
                <th className="py-3 px-4 font-bold">বিবরণ / পরিবর্তন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((log) => (
                <tr key={log.id}>
                  <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                    {formatBengaliDate(log.createdAt)}
                  </td>
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">{log.actionType}</td>
                  <td className="py-3 px-4 font-mono text-slate-600">
                    {log.affectedCollection}/{log.affectedRecordId}
                  </td>
                  <td className="py-3 px-4 text-slate-700">{log.adminEmail}</td>
                  <td className="py-3 px-4 text-slate-500 max-w-xs truncate font-mono">
                    {log.newValue || log.previousValue || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {cursorPaged.hasMore && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => void cursorPaged.loadMore()}
            disabled={cursorPaged.loadingMore}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition"
          >
            {cursorPaged.loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {cursorPaged.loadingMore ? 'আরও লগ লোড হচ্ছে...' : 'আরও ২০টি অডিট লগ লোড করুন'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};

