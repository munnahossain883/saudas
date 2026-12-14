import React, { useState } from 'react';
import { CreditCard, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import {
  deletePaymentAccountDoc,
  recordAuditLog,
  upsertPaymentAccountDoc,
} from '../../services/firestoreService';
import { PaymentAccount } from '../../types';

export const AdminPaymentSettingsPage: React.FC = () => {
  const { paymentAccounts, hasPermission, isSuperAdmin, addToast } = useApp();
  const canManagePayment = isSuperAdmin || hasPermission('payment_accounts.manage');

  const [type, setType] = useState<PaymentAccount['type']>('bkash');
  const [name, setName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [branch, setBranch] = useState('');
  const [instructions, setInstructions] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !accountNumber.trim()) return;
    setSaving(true);
    try {
      const id = `pay_${Date.now()}`;
      const item: PaymentAccount = {
        id,
        type,
        name: name.trim(),
        accountNumber: accountNumber.trim(),
        accountHolder: accountHolder.trim() || undefined,
        branch: branch.trim() || undefined,
        instructions: instructions.trim() || 'Send Money / Transfer করার পর TrxID ফর্মে জমা দিন।',
        isActive: true,
      };
      await upsertPaymentAccountDoc(item);
      await recordAuditLog('ADD_PAYMENT_ACCOUNT', 'payment_accounts', id, undefined, item);
      addToast({ type: 'success', title: 'পেমেন্ট মাধ্যম যুক্ত হয়েছে' });
      setName('');
      setAccountNumber('');
      setAccountHolder('');
      setBranch('');
      setInstructions('');
    } catch (err) {
      addToast({ type: 'error', title: 'সংরক্ষণ ব্যর্থ', message: err instanceof Error ? err.message : '' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (acc: PaymentAccount) => {
    try {
      const next = { ...acc, isActive: !acc.isActive };
      await upsertPaymentAccountDoc(next);
      await recordAuditLog('TOGGLE_PAYMENT_ACCOUNT', 'payment_accounts', acc.id, { isActive: acc.isActive }, { isActive: next.isActive });
      addToast({ type: 'success', title: next.isActive ? 'সক্রিয় করা হয়েছে' : 'নিষ্ক্রিয় করা হয়েছে' });
    } catch (err) {
      addToast({ type: 'error', title: 'পরিবর্তন ব্যর্থ', message: err instanceof Error ? err.message : '' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deletePaymentAccountDoc(id);
      await recordAuditLog('DELETE_PAYMENT_ACCOUNT', 'payment_accounts', id);
      addToast({ type: 'info', title: 'পেমেন্ট মাধ্যম অপসারিত হয়েছে' });
    } catch (err) {
      addToast({ type: 'error', title: 'মুছে ফেলা যায়নি', message: err instanceof Error ? err.message : '' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">পেমেন্ট মাধ্যম ও হিসাব ব্যবস্থাপনা</h1>
        <p className="text-xs text-slate-500">
          এখানে যুক্ত বা সক্রিয় করা বিকাশ, নগদ, রকেট ও ব্যাংক হিসাবগুলো পাবলিক অনুদান পেজে প্রদর্শিত হয়।
        </p>
      </div>

      {!canManagePayment && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900">
          আপনার বর্তমান দায়িত্বে পেমেন্ট হিসাব পরিবর্তন করার অনুমতি নেই।
        </div>
      )}

      {canManagePayment && (
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Plus className="w-4 h-4 text-emerald-700" />
          <span>নতুন পেমেন্ট মাধ্যম যোগ করুন</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={type}
            onChange={(e) => setType(e.target.value as PaymentAccount['type'])}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="bkash">বিকাশ (bKash)</option>
            <option value="nagad">নগদ (Nagad)</option>
            <option value="rocket">রকেট (Rocket)</option>
            <option value="bank">ব্যাংক হিসাব (Bank)</option>
          </select>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="প্রদর্শিত নাম (উদা: বিকাশ পার্সোনাল)"
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
          />
          <input
            type="text"
            required
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            placeholder="অ্যাকাউন্ট / মোবাইল নম্বর *"
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={accountHolder}
            onChange={(e) => setAccountHolder(e.target.value)}
            placeholder="হিসাবধারীর নাম (ঐচ্ছিক)"
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
          />
          <input
            type="text"
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
            placeholder="শাখা (ব্যাংকের ক্ষেত্রে)"
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
          />
          <input
            type="text"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="নির্দেশনা..."
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
        >
          {saving ? 'সংরক্ষণ হচ্ছে...' : 'পেমেন্ট মাধ্যম সংরক্ষণ'}
        </button>
      </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {paymentAccounts.map((acc) => (
          <div key={acc.id} className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900 flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-emerald-700" />
                  {acc.name}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    acc.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {acc.isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                </span>
              </div>
              <p className="text-sm font-mono font-bold text-emerald-800">{acc.accountNumber}</p>
              {acc.accountHolder && <p className="text-xs text-slate-600">হিসাবধারী: {acc.accountHolder}</p>}
              {acc.branch && <p className="text-xs text-slate-500">শাখা: {acc.branch}</p>}
              <p className="text-xs text-slate-500 pt-1">{acc.instructions}</p>
            </div>

            {canManagePayment && (
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleToggleActive(acc)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {acc.isActive ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(acc.id)}
                  className="p-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer"
                  title="মুছে ফেলুন"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
