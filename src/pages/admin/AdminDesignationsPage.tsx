import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import {
  deleteDesignationDoc,
  recordAuditLog,
  saveDesignationAndSyncMembers,
} from '../../services/firestoreService';
import { DesignationItem } from '../../types';
import { canDeleteDesignation, toBengaliNumber } from '../../utils/logic';

const COMMITTEE_LABELS: Record<'executive' | 'general' | 'advisory', string> = {
  executive: 'কার্যনির্বাহী পরিষদ',
  general: 'সাধারণ সদস্য',
  advisory: 'উপদেষ্টা পরিষদ',
};

export const AdminDesignationsPage: React.FC = () => {
  const { designations, members, memberIdCards, addToast } = useApp();

  const [showFormModal, setShowFormModal] = useState(false);
  const [editingItem, setEditingItem] = useState<DesignationItem | null>(null);
  const [title, setTitle] = useState('');
  const [committeeType, setCommitteeType] = useState<'executive' | 'general' | 'advisory'>('executive');
  const [sortOrder, setSortOrder] = useState(10);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<DesignationItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const memberCountByDesignation = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of members) {
      if (m.status === 'rejected' || m.status === 'banned') continue;
      const key = (m.designation || '').trim().toLowerCase();
      if (!key) continue;
      map[key] = (map[key] || 0) + 1;
    }
    return map;
  }, [members]);

  const activeCount = designations.filter((d) => d.isActive !== false).length;

  const openAddModal = () => {
    setEditingItem(null);
    setTitle('');
    setCommitteeType('executive');
    const maxOrder = designations.reduce((max, d) => Math.max(max, Number(d.sortOrder) || 0), 0);
    setSortOrder(maxOrder + 1);
    setIsActive(true);
    setShowFormModal(true);
  };

  const openEditModal = (item: DesignationItem) => {
    setEditingItem(item);
    setTitle(item.title);
    setCommitteeType(item.committeeType || 'executive');
    setSortOrder(Number(item.sortOrder) || 99);
    setIsActive(item.isActive !== false);
    setShowFormModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const duplicate = designations.find(
      (d) =>
        d.id !== editingItem?.id &&
        d.title.trim().toLowerCase() === cleanTitle.toLowerCase()
    );
    if (duplicate) {
      addToast({
        type: 'error',
        title: 'একই নামের পদবি বিদ্যমান',
        message: `"${cleanTitle}" পদবিটি আগে থেকেই তালিকাভুক্ত আছে।`,
      });
      return;
    }

    setSaving(true);
    try {
      const id = editingItem?.id || `desig_${Date.now()}`;
      const nextItem: DesignationItem = {
        id,
        title: cleanTitle,
        committeeType,
        sortOrder: Number(sortOrder) || 99,
        isActive,
      };

      const syncedCount = await saveDesignationAndSyncMembers({
        item: nextItem,
        previousTitle: editingItem?.title,
        members,
        idCards: memberIdCards,
      });

      await recordAuditLog(
        editingItem ? 'UPDATE_DESIGNATION' : 'ADD_DESIGNATION',
        'designations',
        id,
        editingItem ? { title: editingItem.title } : undefined,
        { title: cleanTitle, committeeType, syncedMembers: syncedCount }
      );

      addToast({
        type: 'success',
        title: editingItem ? 'পদবি হালনাগাদ হয়েছে' : 'নতুন পদবি যুক্ত হয়েছে',
        message:
          syncedCount > 0
            ? `${toBengaliNumber(syncedCount)} জন সদস্য ও তাদের ডিজিটাল আইডি কার্ডে পদবি সিঙ্ক হয়েছে।`
            : undefined,
      });
      setShowFormModal(false);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'সংরক্ষণ ব্যর্থ',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRequestDelete = (item: DesignationItem) => {
    const check = canDeleteDesignation(item.title, members);
    if (!check.allowed) {
      addToast({
        type: 'warning',
        title: 'পদবি মুছে ফেলা যাবে না',
        message: check.reason,
      });
      return;
    }
    setDeleteTarget(item);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteDesignationDoc(deleteTarget.id);
      await recordAuditLog(
        'DELETE_DESIGNATION',
        'designations',
        deleteTarget.id,
        { title: deleteTarget.title },
        undefined
      );
      addToast({
        type: 'success',
        title: 'পদবি মুছে ফেলা হয়েছে',
        message: `"${deleteTarget.title}" তালিকা থেকে অপসারণ করা হয়েছে।`,
      });
      setDeleteTarget(null);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'অপসারণ ব্যর্থ',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">পদবি ব্যবস্থাপনা</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            সাংগঠনিক পদবি তৈরি, সম্পাদনা (সদস্য ও আইডি কার্ডে স্বয়ংক্রিয় সিঙ্কসহ) এবং অব্যবহৃত পদবি অপসারণ করুন।
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>নতুন পদবি যোগ করুন</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">মোট সাংগঠনিক পদবি</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {toBengaliNumber(designations.length)}
          </p>
        </div>
        <div className="bg-white border border-emerald-200 rounded-2xl p-4">
          <p className="text-xs text-emerald-700 font-semibold">সক্রিয় পদবি</p>
          <p className="text-2xl font-bold text-emerald-800 mt-1 tabular-nums">
            {toBengaliNumber(activeCount)}
          </p>
        </div>
        <div className="bg-white border border-blue-200 rounded-2xl p-4">
          <p className="text-xs text-blue-700 font-semibold">সদস্যভুক্ত পদবি</p>
          <p className="text-2xl font-bold text-blue-900 mt-1 tabular-nums">
            {toBengaliNumber(
              designations.filter(
                (d) => (memberCountByDesignation[d.title.trim().toLowerCase()] || 0) > 0
              ).length
            )}
          </p>
        </div>
      </div>

      {/* Designations Registry */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs">
              <th className="py-3 px-4 font-bold">ক্রম</th>
              <th className="py-3 px-4 font-bold">পদবির নাম</th>
              <th className="py-3 px-4 font-bold">কমিটি</th>
              <th className="py-3 px-4 font-bold">সক্রিয় সদস্য</th>
              <th className="py-3 px-4 font-bold">অবস্থা</th>
              <th className="py-3 px-4 font-bold text-right">ব্যবস্থাপনা</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {designations.map((d) => {
              const count = memberCountByDesignation[d.title.trim().toLowerCase()] || 0;
              const deleteCheck = canDeleteDesignation(d.title, members);

              return (
                <tr key={d.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono text-xs text-slate-600">
                    #{toBengaliNumber(d.sortOrder)}
                  </td>
                  <td className="py-3 px-4 font-bold text-slate-900 flex items-center gap-2">
                    <Tag className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>{d.title}</span>
                  </td>
                  <td className="py-3 px-4 text-slate-700">
                    {COMMITTEE_LABELS[d.committeeType || 'general']}
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-xs font-bold tabular-nums">
                      {toBengaliNumber(count)} জন
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    {d.isActive !== false ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                        <CheckCircle2 className="w-3 h-3" />
                        সক্রিয়
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-500 text-[11px] font-bold">
                        নিষ্ক্রিয়
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(d)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-emerald-50 text-emerald-700 text-xs font-bold cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>সম্পাদনা</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequestDelete(d)}
                        title={
                          deleteCheck.allowed
                            ? 'পদবি মুছে ফেলুন'
                            : deleteCheck.reason
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                          deleteCheck.allowed
                            ? 'border-red-200 bg-red-50 hover:bg-red-100 text-red-700'
                            : 'border-slate-200 bg-slate-50 text-slate-400'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>মুছুন</span>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {designations.length === 0 && (
              <tr>
                <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                  এখনো কোনো পদবি যোগ করা হয়নি।
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Designation Modal */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden border border-slate-200"
          >
            <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">
                {editingItem ? 'পদবি সম্পাদনা করুন' : 'নতুন পদবি যুক্ত করুন'}
              </h2>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">পদবির নাম *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="যেমন: প্রচার সম্পাদক"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
                {editingItem && editingItem.title.trim() !== title.trim() && (
                  <p className="text-[11px] text-amber-700 mt-1">
                    পদবির নাম পরিবর্তন করলে বর্তমান সদস্য প্রোফাইল ও ডিজিটাল আইডি কার্ডেও স্বয়ংক্রিয়ভাবে আপডেট হবে।
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">কমিটির ধরন *</label>
                <select
                  value={committeeType}
                  onChange={(e) => setCommitteeType(e.target.value as typeof committeeType)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="executive">কার্যনির্বাহী পরিষদ</option>
                  <option value="general">সাধারণ সদস্য</option>
                  <option value="advisory">উপদেষ্টা পরিষদ</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">প্রদর্শন ক্রম *</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={999}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                <span>আবেদন ফর্ম ও সদস্য নির্বাচনের জন্য সক্রিয় রাখুন</span>
              </label>
            </div>

            <div className="shrink-0 px-5 py-4 border-t border-slate-100 bg-white flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {saving ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200">
            <div className="flex items-center gap-2.5 text-red-700">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-base font-bold">পদবি মুছে ফেলার নিশ্চিতকরণ</h2>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              আপনি কি নিশ্চিতভাবে <strong>"{deleteTarget.title}"</strong> পদবিটি তালিকা থেকে মুছে ফেলতে চান? এই পদবিটি বর্তমানে কোনো সক্রিয় সদস্য ব্যবহার করছেন না।
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                ফিরে যান
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {deleting ? 'মুছে ফেলা হচ্ছে...' : 'নিশ্চিত মুছে ফেলুন'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
