import React, { useMemo, useState } from 'react';
import { CheckCircle2, Plus, Receipt, XCircle } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { ImageUploadField } from '../../components/ImageUploadField';
import { useApp } from '../../contexts/AppContext';
import {
  createExpenseDoc,
  recordAuditLog,
  updateExpenseStatusDoc,
} from '../../services/firestoreService';
import {
  calculateFinancialSummary,
  formatTaka,
  getStatusLabelBn,
  toBengaliNumber,
} from '../../utils/logic';

export const AdminExpensesPage: React.FC = () => {
  const { firebaseUser, currentMemberProfile, donations, expenses, addToast } = useApp();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('ত্রাণ ও খাদ্য বিতরণ');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [uploadBusy, setUploadBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const financial = useMemo(
    () => calculateFinancialSummary(donations, expenses),
    [donations, expenses]
  );

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || uploadBusy || !firebaseUser || !title.trim() || !Number(amount)) return;
    setSubmitting(true);
    try {
      const expenseId = await createExpenseDoc({
        title: title.trim(),
        category,
        amount: Number(amount),
        date,
        description: description.trim() || title.trim(),
        receiptUrl: receiptUrl || undefined,
        createdByUid: firebaseUser.uid,
        createdByName: currentMemberProfile?.name || firebaseUser.email || 'অর্থ এডমিন',
        approvalStatus: 'approved',
      });
      await recordAuditLog('CREATE_EXPENSE', 'expenses', expenseId, undefined, {
        title: title.trim(),
        amount: Number(amount),
      });
      addToast({ type: 'success', title: 'ব্যয়ের হিসাব লিপিবদ্ধ হয়েছে' });
      setTitle('');
      setAmount('');
      setDescription('');
      setReceiptUrl('');
    } catch (err) {
      addToast({ type: 'error', title: 'ব্যয় সংরক্ষণ ব্যর্থ', message: err instanceof Error ? err.message : '' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (id: string, prev: string, next: 'approved' | 'rejected') => {
    try {
      await updateExpenseStatusDoc(id, next);
      await recordAuditLog(`EXPENSE_${next.toUpperCase()}`, 'expenses', id, { status: prev }, { status: next });
      addToast({ type: 'success', title: `ব্যয়ের অবস্থা "${getStatusLabelBn(next)}" করা হয়েছে` });
    } catch (err) {
      addToast({ type: 'error', title: 'আপডেট ব্যর্থ', message: err instanceof Error ? err.message : '' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">ব্যয় ও তহবিল ব্যবস্থাপনা</h1>
        <p className="text-xs text-slate-500">
          সকল অনুমোদিত ব্যয় ও যাচাইকৃত অনুদানের ভিত্তিতে স্বয়ংক্রিয়ভাবে তহবিলের নিট স্থিতি নির্ণয় করা হয়।
        </p>
      </div>

      {/* Live Fund Balance Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
          <p className="text-xs font-semibold text-emerald-800">মোট যাচাইকৃত আয়</p>
          <p className="text-xl font-bold text-emerald-950 mt-1 tabular-nums">
            {formatTaka(financial.totalVerifiedDonations)}
          </p>
        </div>
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4">
          <p className="text-xs font-semibold text-rose-800">মোট অনুমোদিত ব্যয়</p>
          <p className="text-xl font-bold text-rose-950 mt-1 tabular-nums">
            {formatTaka(financial.totalApprovedExpenses)}
          </p>
        </div>
        <div className="bg-slate-900 text-white rounded-2xl p-4">
          <p className="text-xs font-semibold text-slate-300">বর্তমান নিট স্থিতি</p>
          <p className="text-xl font-bold text-emerald-400 mt-1 tabular-nums">
            {formatTaka(financial.currentFundBalance)}
          </p>
        </div>
      </div>

      {/* Add Expense Form */}
      <form onSubmit={handleCreateExpense} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Plus className="w-4 h-4 text-emerald-700" />
          <span>নতুন ব্যয় ভাউচার যুক্ত করুন</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="ব্যয়ের শিরোনাম *"
            className="sm:col-span-2 px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="ত্রাণ ও খাদ্য বিতরণ">ত্রাণ ও খাদ্য বিতরণ</option>
            <option value="চিকিৎসা সহায়তা">চিকিৎসা সহায়তা</option>
            <option value="শিক্ষা উপকরণ">শিক্ষা উপকরণ</option>
            <option value="রক্তদান ক্যাম্প পরিচালনা">রক্তদান ক্যাম্প পরিচালনা</option>
            <option value="দাপ্তরিক ও ব্যবস্থাপনা">দাপ্তরিক ও ব্যবস্থাপনা</option>
          </select>
          <input
            type="number"
            min={1}
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="টাকার পরিমাণ *"
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="বিস্তারিত বিবরণ বা উপকারভোগীর তথ্য..."
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>

        <ImageUploadField
          label="ভাউচার / রসিদের ছবি (ঐচ্ছিক)"
          folder="receipts"
          previewVariant="card"
          compact
          value={receiptUrl}
          onChange={setReceiptUrl}
          onBusyChange={setUploadBusy}
          disabled={submitting}
        />

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting || uploadBusy}
            className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
          >
            {uploadBusy ? 'ছবি আপলোড হচ্ছে...' : submitting ? 'সংরক্ষণ হচ্ছে...' : 'ব্যয় সংরক্ষণ করুন'}
          </button>
        </div>
      </form>

      {/* Expense Ledger */}
      {expenses.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="এখনো কোনো ব্যয় রেকর্ড নেই"
          description="উপরের ফরম ব্যবহার করে সংগঠনের অনুমোদিত ব্যয়ের হিসাব যুক্ত করুন।"
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs">
                <th className="py-3 px-4 font-bold">তারিখ ও শিরোনাম</th>
                <th className="py-3 px-4 font-bold">বিভাগ</th>
                <th className="py-3 px-4 font-bold">পরিমাণ</th>
                <th className="py-3 px-4 font-bold">অবস্থা</th>
                <th className="py-3 px-4 font-bold text-right">ব্যবস্থাপনা</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expenses.map((exp) => (
                <tr key={exp.id}>
                  <td className="py-3 px-4">
                    <p className="font-bold text-slate-900">{exp.title}</p>
                    <p className="text-xs text-slate-500">
                      {toBengaliNumber(exp.date)} • লিপিবদ্ধকারী: {exp.createdByName}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-slate-700">{exp.category}</td>
                  <td className="py-3 px-4 font-bold text-rose-700 tabular-nums">{formatTaka(exp.amount)}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        exp.approvalStatus === 'approved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : exp.approvalStatus === 'rejected'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {getStatusLabelBn(exp.approvalStatus)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {exp.approvalStatus !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(exp.id, exp.approvalStatus, 'approved')}
                          className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 cursor-pointer"
                          title="অনুমোদন"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      )}
                      {exp.approvalStatus !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(exp.id, exp.approvalStatus, 'rejected')}
                          className="p-1.5 rounded-lg bg-red-50 text-red-700 cursor-pointer"
                          title="বাতিল"
                        >
                          <XCircle className="w-4 h-4" />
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
    </div>
  );
};
