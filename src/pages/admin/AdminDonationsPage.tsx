import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, DollarSign, RotateCcw, XCircle } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { GratitudeCardModal } from '../../components/GratitudeCardModal';
import { Pagination } from '../../components/Pagination';
import { useApp } from '../../contexts/AppContext';
import {
  createNotificationDoc,
  recordAuditLog,
  updateDonationStatusDoc,
} from '../../services/firestoreService';
import { DonationRecord } from '../../types';
import {
  calculateFinancialSummary,
  formatTaka,
  getStatusLabelBn,
  paginateItems,
  resolveNotificationRecipientMemberId,
  toBengaliNumber,
} from '../../utils/logic';

export const AdminDonationsPage: React.FC = () => {
  const { donations, expenses, members, addToast } = useApp();
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedGratitude, setSelectedGratitude] = useState<DonationRecord | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  const financial = useMemo(
    () => calculateFinancialSummary(donations, expenses),
    [donations, expenses]
  );

  const filtered = useMemo(
    () => donations.filter((d) => statusFilter === 'all' || d.status === statusFilter),
    [donations, statusFilter]
  );

  const paginated = useMemo(() => paginateItems(filtered, currentPage, 15), [filtered, currentPage]);

  const handleStatusChange = async (don: DonationRecord, nextStatus: DonationRecord['status']) => {
    try {
      await updateDonationStatusDoc(don.id, nextStatus);
      await recordAuditLog(
        `DONATION_${nextStatus.toUpperCase()}`,
        'donations',
        don.id,
        { status: don.status, amount: don.amount },
        { status: nextStatus, amount: don.amount }
      );
      if (don.donorUid) {
        const msg = `${formatTaka(don.amount)} (${don.paymentMethod}, TrxID: ${don.transactionId}) আপনার অনুদানটি "${getStatusLabelBn(nextStatus)}" করা হয়েছে।`;
        await createNotificationDoc({
          recipientUid: don.donorUid,
          recipientMemberId: resolveNotificationRecipientMemberId(members, don.donorUid),
          type: 'donation',
          title: `অনুদান স্ট্যাটাস: ${getStatusLabelBn(nextStatus)}`,
          message: msg,
          relatedId: don.id,
          link: '/donate',
        });
      }
      addToast({ type: 'success', title: `অনুদান "${getStatusLabelBn(nextStatus)}" চিহ্নিত হয়েছে` });
    } catch (err) {
      addToast({ type: 'error', title: 'আপডেট ব্যর্থ', message: err instanceof Error ? err.message : '' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">অনুদান যাচাই (ব্যক্তিগত ও সংরক্ষিত)</h1>
          <p className="text-xs text-slate-500">
            দাতার ফোন, TrxID ও অ্যাকাউন্ট নম্বর সম্পূর্ণ গোপনীয় — শুধুমাত্র অর্থ ও সুপার এডমিন যাচাইয়ের জন্য দেখেন।
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setCurrentPage(1);
          }}
          className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
        >
          <option value="all">সকল অনুদান ({toBengaliNumber(donations.length)})</option>
          <option value="pending">অপেক্ষমাণ ({toBengaliNumber(financial.pendingDonationsCount)})</option>
          <option value="approved">অনুমোদিত ({toBengaliNumber(financial.approvedDonationsCount)})</option>
          <option value="rejected">প্রত্যাখ্যাত</option>
          <option value="refunded">ফেরতকৃত</option>
        </select>
      </div>

      {/* Verified Summary Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
          <p className="text-xs font-semibold text-emerald-800">মোট যাচাইকৃত অনুদান (Approved)</p>
          <p className="text-xl font-bold text-emerald-950 mt-1 tabular-nums">
            {formatTaka(financial.totalVerifiedDonations)}
          </p>
        </div>
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
          <p className="text-xs font-semibold text-amber-800">অপেক্ষমাণ অনুদান যাচাই</p>
          <p className="text-xl font-bold text-amber-950 mt-1 tabular-nums">
            {toBengaliNumber(financial.pendingDonationsCount)} টি
          </p>
        </div>
        <div className="bg-slate-900 text-white rounded-2xl p-4">
          <p className="text-xs font-semibold text-slate-300">বর্তমান নিট তহবিল স্থিতি</p>
          <p className="text-xl font-bold text-emerald-400 mt-1 tabular-nums">
            {formatTaka(financial.currentFundBalance)}
          </p>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={DollarSign}
          title="কোনো অনুদান রেকর্ড নেই"
          description="দাতারা অনুদানের ট্রানজেকশন তথ্য জমা দিলে এখানে যাচাইয়ের জন্য দেখতে পাবেন।"
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs">
                <th className="py-3 px-4 font-bold">দাতা ও ফোন</th>
                <th className="py-3 px-4 font-bold">পরিমাণ ও খাত</th>
                <th className="py-3 px-4 font-bold">মাধ্যম ও TrxID</th>
                <th className="py-3 px-4 font-bold">অবস্থা</th>
                <th className="py-3 px-4 font-bold text-right">ব্যবস্থাপনা</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginated.items.map((don) => (
                <tr key={don.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <p className="font-bold text-slate-900">
                      {don.donorName} {don.isAnonymous && <span className="text-xs text-slate-400">(গোপন)</span>}
                    </p>
                    <p className="text-xs text-slate-500 font-mono">{don.phone}</p>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-bold text-emerald-800 tabular-nums">{formatTaka(don.amount)}</p>
                    <p className="text-xs text-slate-500">{don.purpose}</p>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-800">{don.paymentMethod}</p>
                    <p className="text-xs text-slate-500 font-mono">
                      Trx: {don.transactionId} • প্রেরক: {don.senderAccountNumber}
                    </p>
                    <p className="text-[11px] text-slate-400">{toBengaliNumber(don.paymentDate)}</p>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        don.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : don.status === 'rejected' || don.status === 'refunded'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {getStatusLabelBn(don.status)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedGratitude(don)}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                        title="কৃতজ্ঞতা সনদ"
                      >
                        <Award className="w-4 h-4" />
                      </button>
                      {don.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(don, 'approved')}
                          className="p-1.5 rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-700 cursor-pointer"
                          title="অনুমোদন করুন"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      )}
                      {don.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(don, 'rejected')}
                          className="p-1.5 rounded-lg bg-red-50 border border-red-200 hover:bg-red-100 text-red-700 cursor-pointer"
                          title="প্রত্যাখ্যান করুন"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      )}
                      {don.status === 'approved' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(don, 'refunded')}
                          className="p-1.5 rounded-lg border border-amber-200 hover:bg-amber-50 text-amber-700 cursor-pointer"
                          title="ফেরতকৃত চিহ্নিত করুন"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > 0 && (
        <Pagination
          currentPage={paginated.currentPage}
          totalPages={paginated.totalPages}
          totalItems={paginated.totalItems}
          onPageChange={setCurrentPage}
        />
      )}

      {selectedGratitude && (
        <GratitudeCardModal
          donation={selectedGratitude}
          onClose={() => setSelectedGratitude(null)}
        />
      )}
    </div>
  );
};
