import React, { useState } from 'react';
import { Bell, Plus, Trash2 } from 'lucide-react';
import { ImageUploadField } from '../../components/ImageUploadField';
import { useApp } from '../../contexts/AppContext';
import {
  createNotificationDoc,
  deleteAnnouncementDoc,
  recordAuditLog,
  upsertAnnouncementDoc,
} from '../../services/firestoreService';
import { AnnouncementItem } from '../../types';
import { formatBengaliDate, toBengaliNumber } from '../../utils/logic';

export const AdminNoticesPage: React.FC = () => {
  const { firebaseUser, currentMemberProfile, announcements, addToast } = useApp();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [priority, setPriority] = useState<AnnouncementItem['priority']>('normal');
  const [audience, setAudience] = useState<AnnouncementItem['audience']>('public');
  const [broadcastNotif, setBroadcastNotif] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploadBusy || !title.trim() || !content.trim()) return;
    setSaving(true);
    try {
      const id = `notice_${Date.now()}`;
      const cleanImage = imageUrl.trim();
      const item: AnnouncementItem = {
        id,
        title: title.trim(),
        content: content.trim(),
        ...(cleanImage ? { imageUrl: cleanImage } : {}),
        priority,
        audience,
        published: true,
        authorName: currentMemberProfile?.name || 'সাউদাস প্রশাসন',
        authorUid: firebaseUser?.uid,
        createdAt: new Date().toISOString(),
      };
      await upsertAnnouncementDoc(item, true);
      const followUps: Promise<unknown>[] = [
        recordAuditLog('PUBLISH_ANNOUNCEMENT', 'announcements', id, undefined, { title: item.title, audience }),
      ];
      if (broadcastNotif) {
        followUps.push(
          createNotificationDoc({
            recipientUid: 'all_members',
            type: 'announcement',
            title: item.title,
            message: item.content.slice(0, 200),
            relatedId: id,
            link: '/notices',
          })
        );
      }
      await Promise.all(followUps);
      addToast({ type: 'success', title: 'নোটিশ সফলভাবে প্রকাশিত হয়েছে' });
      setTitle('');
      setContent('');
      setImageUrl('');
    } catch (err) {
      addToast({ type: 'error', title: 'প্রকাশ ব্যর্থ', message: err instanceof Error ? err.message : '' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteAnnouncementDoc(id);
      await recordAuditLog('DELETE_ANNOUNCEMENT', 'announcements', id);
      addToast({ type: 'info', title: 'নোটিশ মুছে ফেলা হয়েছে' });
    } catch (err) {
      addToast({ type: 'error', title: 'মুছে ফেলা যায়নি', message: err instanceof Error ? err.message : '' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">নোটিশ ও ঘোষণা ব্যবস্থাপনা</h1>
        <p className="text-xs text-slate-500">
          সর্বসাধারণের জন্য পাবলিক নোটিশ অথবা শুধুমাত্র অনুমোদিত সদস্যদের জন্য অভ্যন্তরীণ ঘোষণা প্রকাশ করুন।
        </p>
      </div>

      <form onSubmit={handlePublish} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Plus className="w-4 h-4 text-emerald-700" />
          <span>নতুন নোটিশ প্রকাশ করুন</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="নোটিশের শিরোনাম *"
            className="sm:col-span-2 px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value as AnnouncementItem['audience'])}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="public">পাবলিক (সবাই)</option>
              <option value="members">শুধু সদস্যবৃন্দ</option>
            </select>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as AnnouncementItem['priority'])}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="normal">সাধারণ</option>
              <option value="urgent">জরুরি</option>
            </select>
          </div>
        </div>

        <textarea
          rows={3}
          required
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="নোটিশের পূর্ণ বিবরণ লিখুন..."
          className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
        />

        <ImageUploadField
          label="নোটিশের সাথে সংযুক্ত ছবি / ব্যানার (ঐচ্ছিক)"
          hint="সর্বোচ্চ ১,৪০০ পিক্সেল — WebP/JPEG ফরম্যাটে স্বয়ংক্রিয়ভাবে অপ্টিমাইজ হয়ে আপলোড হবে"
          folder="notices"
          previewVariant="card"
          allowUrlInput
          value={imageUrl}
          onChange={setImageUrl}
          onBusyChange={setUploadBusy}
          disabled={saving}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={broadcastNotif}
              onChange={(e) => setBroadcastNotif(e.target.checked)}
            />
            <span>সকল সদস্যের নোটিফিকেশন বেল-এ সতর্কবার্তা পাঠান</span>
          </label>
          <button
            type="submit"
            disabled={saving || uploadBusy}
            className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
          >
            {uploadBusy ? 'ছবি আপলোড হচ্ছে...' : saving ? 'প্রকাশ হচ্ছে...' : 'নোটিশ প্রকাশ করুন'}
          </button>
        </div>
      </form>

      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">
          প্রকাশিত নোটিশসমূহ ({toBengaliNumber(announcements.length)})
        </h2>
        {announcements.map((item) => (
          <div key={item.id} className="bg-white border border-slate-200 rounded-2xl p-5 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Bell className="w-4 h-4 text-emerald-700" />
                <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-bold">
                  {item.audience === 'public' ? 'পাবলিক' : 'শুধু সদস্য'}
                </span>
                {item.priority === 'urgent' && (
                  <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 text-[11px] font-bold">
                    জরুরি
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{item.content}</p>
              {item.imageUrl && (
                <img
                  src={item.imageUrl}
                  alt={item.title}
                  loading="lazy"
                  decoding="async"
                  className="mt-2 h-28 w-auto max-w-xs rounded-xl object-cover border border-slate-200"
                />
              )}
              <p className="text-[11px] text-slate-400">
                প্রকাশক: {item.authorName} • {formatBengaliDate(item.createdAt)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleDelete(item.id)}
              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
              title="মুছে ফেলুন"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
