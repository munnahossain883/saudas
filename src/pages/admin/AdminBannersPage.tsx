import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { HomepageBannerSlider } from '../../components/HomepageBannerSlider';
import { ImageUploadField } from '../../components/ImageUploadField';
import { useApp } from '../../contexts/AppContext';
import { initialHomepageBanners } from '../../data/seedData';
import {
  deleteHomepageBannerDoc,
  recordAuditLog,
  reorderHomepageBannersBatch,
  seedDefaultHomepageBannersBatch,
  upsertHomepageBannerDoc,
} from '../../services/firestoreService';
import { BannerObjectFit, BannerObjectPosition, HomepageBanner } from '../../types';
import {
  canActivateAnotherBanner,
  DEFAULT_BANNER_DURATION_SECONDS,
  getBannerObjectFitClass,
  getBannerObjectPositionClass,
  isSafeBannerDestinationUrl,
  MAX_ACTIVE_HOMEPAGE_BANNERS,
  toBengaliNumber,
} from '../../utils/logic';

const POSITION_OPTIONS: Array<{ value: BannerObjectPosition; label: string }> = [
  { value: 'center', label: 'কেন্দ্রে (Center)' },
  { value: 'top', label: 'উপরে (Top)' },
  { value: 'bottom', label: 'নিচে (Bottom)' },
  { value: 'left', label: 'বামে (Left)' },
  { value: 'right', label: 'ডানে (Right)' },
  { value: 'top_left', label: 'উপর-বামে (Top Left)' },
  { value: 'top_right', label: 'উপর-ডানে (Top Right)' },
  { value: 'bottom_left', label: 'নিচ-বামে (Bottom Left)' },
  { value: 'bottom_right', label: 'নিচ-ডানে (Bottom Right)' },
];

export const AdminBannersPage: React.FC = () => {
  const { homepageBanners, moduleLoading, addToast } = useApp();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [buttonText, setButtonText] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('');
  const [displayOrder, setDisplayOrder] = useState<number>(1);
  const [displayDuration, setDisplayDuration] = useState<number>(DEFAULT_BANNER_DURATION_SECONDS);
  const [objectFit, setObjectFit] = useState<BannerObjectFit>('cover');
  const [objectPosition, setObjectPosition] = useState<BannerObjectPosition>('center');
  const [isActive, setIsActive] = useState<boolean>(true);

  const [uploadBusy, setUploadBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [seedingDefaults, setSeedingDefaults] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const sortedBanners = useMemo(
    () =>
      homepageBanners
        .slice()
        .sort((a, b) => (a.displayOrder || 999) - (b.displayOrder || 999)),
    [homepageBanners]
  );

  const activeCount = useMemo(
    () => sortedBanners.filter((b) => b.isActive).length,
    [sortedBanners]
  );

  const resetForm = () => {
    setEditingId(null);
    setImageUrl('');
    setTitle('');
    setSubtitle('');
    setButtonText('');
    setDestinationUrl('');
    setDisplayOrder(sortedBanners.length + 1);
    setDisplayDuration(DEFAULT_BANNER_DURATION_SECONDS);
    setObjectFit('cover');
    setObjectPosition('center');
    setIsActive(activeCount < MAX_ACTIVE_HOMEPAGE_BANNERS);
  };

  const handleStartEdit = (banner: HomepageBanner) => {
    setEditingId(banner.id);
    setImageUrl(banner.imageUrl);
    setTitle(banner.title || '');
    setSubtitle(banner.subtitle || '');
    setButtonText(banner.buttonText || '');
    setDestinationUrl(banner.destinationUrl || '');
    setDisplayOrder(banner.displayOrder || 1);
    setDisplayDuration(banner.displayDuration || DEFAULT_BANNER_DURATION_SECONDS);
    setObjectFit(banner.objectFit || 'cover');
    setObjectPosition(banner.objectPosition || 'center');
    setIsActive(Boolean(banner.isActive));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploadBusy) return;
    if (!imageUrl.trim()) {
      addToast({
        type: 'error',
        title: 'ব্যানার ছবি প্রয়োজন',
        message: 'অনুগ্রহ করে একটি ব্যানার ছবি আপলোড করুন।',
      });
      return;
    }

    if (!isSafeBannerDestinationUrl(destinationUrl)) {
      addToast({
        type: 'error',
        title: 'অবৈধ গন্তব্য লিংক',
        message: 'লিংকটি অবশ্যই /দিয়ে শুরু (যেমন /donate) অথবা https:// হতে হবে।',
      });
      return;
    }

    if (isActive) {
      const guard = canActivateAnotherBanner(sortedBanners, editingId);
      if (!guard.allowed) {
        addToast({
          type: 'warning',
          title: 'সর্বোচ্চ সক্রিয় ব্যানার সীমা পূর্ণ',
          message: guard.messageBn,
        });
        return;
      }
    }

    setSaving(true);
    try {
      const isNew = !editingId;
      const id = editingId || `ban_${Date.now()}`;
      const existingCreated = editingId
        ? sortedBanners.find((b) => b.id === editingId)?.createdAt || new Date().toISOString()
        : new Date().toISOString();

      const bannerPayload: HomepageBanner = {
        id,
        bannerId: id,
        imageUrl: imageUrl.trim(),
        title: title.trim(),
        subtitle: subtitle.trim(),
        buttonText: buttonText.trim(),
        destinationUrl: destinationUrl.trim(),
        displayOrder: Math.max(1, Number(displayOrder) || sortedBanners.length + 1),
        displayDuration: Math.max(2, Math.min(30, Number(displayDuration) || DEFAULT_BANNER_DURATION_SECONDS)),
        isActive,
        objectFit,
        objectPosition,
        createdAt: existingCreated,
      };

      await upsertHomepageBannerDoc(bannerPayload, isNew);
      await recordAuditLog(
        isNew ? 'CREATE_HOMEPAGE_BANNER' : 'UPDATE_HOMEPAGE_BANNER',
        'homepageBanners',
        id,
        undefined,
        { title: bannerPayload.title || 'ছবি ব্যানার', isActive: bannerPayload.isActive }
      );
      addToast({
        type: 'success',
        title: isNew ? 'নতুন ব্যানার সংরক্ষিত হয়েছে' : 'ব্যানার হালনাগাদ হয়েছে',
      });
      resetForm();
    } catch (err) {
      addToast({
        type: 'error',
        title: 'সংরক্ষণ ব্যর্থ হয়েছে',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (banner: HomepageBanner) => {
    const nextActive = !banner.isActive;
    if (nextActive) {
      const guard = canActivateAnotherBanner(sortedBanners, banner.id);
      if (!guard.allowed) {
        addToast({
          type: 'warning',
          title: 'সর্বোচ্চ সীমা পূর্ণ',
          message: guard.messageBn,
        });
        return;
      }
    }
    try {
      await upsertHomepageBannerDoc({ ...banner, isActive: nextActive }, false);
      await recordAuditLog(
        nextActive ? 'ACTIVATE_HOMEPAGE_BANNER' : 'DEACTIVATE_HOMEPAGE_BANNER',
        'homepageBanners',
        banner.id
      );
      addToast({
        type: 'success',
        title: nextActive ? 'ব্যানার সক্রিয় করা হয়েছে' : 'ব্যানার নিষ্ক্রিয় করা হয়েছে',
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'পরিবর্তন করা যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    }
  };

  const handleMoveOrder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sortedBanners.length) return;
    const reordered = [...sortedBanners];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);

    const updates = reordered.map((b, i) => ({ id: b.id, displayOrder: i + 1 }));
    try {
      await reorderHomepageBannersBatch(updates);
      await recordAuditLog('REORDER_HOMEPAGE_BANNERS', 'homepageBanners', moved.id);
      addToast({ type: 'success', title: 'ব্যানার ক্রম হালনাগাদ হয়েছে' });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'ক্রম পরিবর্তন ব্যর্থ',
        message: err instanceof Error ? err.message : '',
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteHomepageBannerDoc(id);
      await recordAuditLog('DELETE_HOMEPAGE_BANNER', 'homepageBanners', id);
      if (editingId === id) resetForm();
      setConfirmDeleteId(null);
      addToast({ type: 'info', title: 'ব্যানার মুছে ফেলা হয়েছে' });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'মুছে ফেলা যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    }
  };

  const handleSeedDefaults = async () => {
    setSeedingDefaults(true);
    try {
      await seedDefaultHomepageBannersBatch(initialHomepageBanners);
      await recordAuditLog('SEED_DEFAULT_BANNERS', 'homepageBanners', 'batch_4');
      addToast({ type: 'success', title: 'ডিফল্ট ৪টি ব্যানার ডাটাবেজে যুক্ত হয়েছে' });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'ডিফল্ট ব্যানার যুক্ত করা যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setSeedingDefaults(false);
    }
  };

  const draftPreviewList = useMemo(() => {
    const base = sortedBanners.filter((b) => b.id !== editingId);
    if (imageUrl.trim() && isActive) {
      const draftBanner: HomepageBanner = {
        id: editingId || 'draft_preview',
        imageUrl: imageUrl.trim(),
        title: title.trim(),
        subtitle: subtitle.trim(),
        buttonText: buttonText.trim(),
        destinationUrl: destinationUrl.trim(),
        displayOrder: Number(displayOrder) || base.length + 1,
        displayDuration: Number(displayDuration) || DEFAULT_BANNER_DURATION_SECONDS,
        isActive: true,
        objectFit,
        objectPosition,
        createdAt: new Date().toISOString(),
      };
      return [...base, draftBanner];
    }
    return sortedBanners;
  }, [
    sortedBanners,
    editingId,
    imageUrl,
    isActive,
    title,
    subtitle,
    buttonText,
    destinationUrl,
    displayOrder,
    displayDuration,
    objectFit,
    objectPosition,
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">হোমপেজ ব্যানার ব্যবস্থাপনা</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            হোমপেজের প্রধান স্লাইডারের জন্য একসঙ্গে সর্বোচ্চ {toBengaliNumber(MAX_ACTIVE_HOMEPAGE_BANNERS)}টি সক্রিয় ব্যানার যোগ ও নিয়ন্ত্রণ করুন।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800 tabular-nums">
            সক্রিয় ব্যানার: <span className="text-emerald-700">{toBengaliNumber(activeCount)}</span> / {toBengaliNumber(MAX_ACTIVE_HOMEPAGE_BANNERS)}
          </div>
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition"
          >
            <Eye className="w-4 h-4" />
            <span>লাইভ প্রিভিউ</span>
          </button>
        </div>
      </div>

      {!moduleLoading.homepage_banners && sortedBanners.length === 0 && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-emerald-950">ডাটাবেজে এখনো কোনো কাস্টম ব্যানার সংরক্ষিত নেই</h2>
            <p className="text-xs text-emerald-800">
              বর্তমানে পাবলিক হোমপেজে ডিফল্ট ব্যানার প্রদর্শিত হচ্ছে। আপনি চাইলে নিচের ফর্ম থেকে নতুন ব্যানার যোগ করতে পারেন অথবা এক ক্লিকে ডিফল্ট ৪টি ব্যানার ডাটাবেজে আনতে পারেন।
            </p>
          </div>
          <button
            type="button"
            onClick={handleSeedDefaults}
            disabled={seedingDefaults}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shrink-0 cursor-pointer transition"
          >
            <Sparkles className="w-4 h-4" />
            <span>{seedingDefaults ? 'যুক্ত হচ্ছে...' : 'ডিফল্ট ৪টি ব্যানার যুক্ত করুন'}</span>
          </button>
        </div>
      )}

      {/* Add / Edit Banner Form */}
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            {editingId ? <Edit3 className="w-4 h-4 text-emerald-700" /> : <Plus className="w-4 h-4 text-emerald-700" />}
            <span>{editingId ? 'ব্যানার সম্পাদনা করুন' : 'নতুন ব্যানার যোগ করুন'}</span>
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>নতুন ফর্মে ফিরুন</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Image Upload + Instant Cropping Preview */}
          <div className="lg:col-span-5 space-y-3">
            <label className="block text-xs font-bold text-slate-700">ব্যানার ছবি (WebP / উচ্চমান অপ্টিমাইজড) *</label>
            <div className="aspect-4/3 rounded-2xl border border-slate-200 bg-slate-950 overflow-hidden relative flex items-center justify-center">
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt={title || 'ব্যানার প্রিভিউ'}
                  className={`w-full h-full ${getBannerObjectFitClass(objectFit)} ${getBannerObjectPositionClass(objectPosition)}`}
                />
              ) : (
                <div className="text-center p-6 text-slate-400 space-y-2">
                  <ImageIcon className="w-8 h-8 mx-auto opacity-60" />
                  <p className="text-xs">ব্যানার ছবি প্রিভিউ</p>
                </div>
              )}
              {(title.trim() || subtitle.trim() || buttonText.trim()) && imageUrl && (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-3 pt-8 text-white">
                  {title.trim() && <p className="text-xs font-bold line-clamp-1">{title}</p>}
                  {subtitle.trim() && <p className="text-[11px] text-slate-200 line-clamp-1">{subtitle}</p>}
                </div>
              )}
            </div>

            <ImageUploadField
              label="ব্যানার ছবি নির্বাচন / পরিবর্তন *"
              folder="banners"
              previewVariant="square"
              compact
              allowUrlInput
              required
              value={imageUrl}
              onChange={setImageUrl}
              onBusyChange={setUploadBusy}
              disabled={saving}
            />
          </div>

          {/* Right: Settings & Optional Overlay */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">ব্যানার শিরোনাম (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={200}
                  placeholder="যেমন: মানবতার সেবায় ঐক্যবদ্ধ আমরা"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">সংক্ষিপ্ত উপ-শিরোনাম (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  maxLength={500}
                  placeholder="খালি রাখলে শুধু পরিষ্কার ছবি প্রদর্শিত হবে"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">বাটন টেক্সট (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={buttonText}
                  onChange={(e) => setButtonText(e.target.value)}
                  maxLength={80}
                  placeholder="যেমন: অনুদান করুন"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">গন্তব্য লিংক (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={destinationUrl}
                  onChange={(e) => setDestinationUrl(e.target.value)}
                  maxLength={500}
                  placeholder="/donate বা https://..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ছবির ফিট (Object Fit)</label>
                <select
                  value={objectFit}
                  onChange={(e) => setObjectFit(e.target.value as BannerObjectFit)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="cover">ভরাট ফ্রেম (Cover)</option>
                  <option value="contain">সম্পূর্ণ ছবি (Contain)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ছবির অবস্থান (Focus Position)</label>
                <select
                  value={objectPosition}
                  onChange={(e) => setObjectPosition(e.target.value as BannerObjectPosition)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {POSITION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">প্রদর্শনের ক্রম</label>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={displayOrder}
                  onChange={(e) => setDisplayOrder(Number(e.target.value) || 1)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">স্লাইড সময়কাল (সেকেন্ড)</label>
                <input
                  type="number"
                  min={2}
                  max={30}
                  value={displayDuration}
                  onChange={(e) => setDisplayDuration(Number(e.target.value) || 5)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700"
              />
              <span>
                <strong className="text-slate-900">হোমপেজে সক্রিয় রাখুন</strong> (একসঙ্গে সর্বোচ্চ ৪টি ব্যানার সক্রিয় থাকবে)
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={saving || uploadBusy}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold cursor-pointer transition"
              >
                <Check className="w-4 h-4" />
                <span>
                  {uploadBusy
                    ? 'ছবি আপলোড হচ্ছে...'
                    : saving
                    ? 'সংরক্ষণ হচ্ছে...'
                    : editingId
                    ? 'ব্যানার হালনাগাদ করুন'
                    : 'ব্যানার সংরক্ষণ করুন'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer transition"
              >
                <Eye className="w-4 h-4" />
                <span>স্লাইডার প্রিভিউ</span>
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Banner List */}
      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">সংরক্ষিত ব্যানার তালিকা ({toBengaliNumber(sortedBanners.length)})</h2>

        {sortedBanners.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
            এখনো কোনো ব্যানার ডাটাবেজে সংরক্ষণ করা হয়নি।
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sortedBanners.map((banner, idx) => (
              <div
                key={banner.id}
                className={`bg-white border rounded-2xl overflow-hidden flex flex-col justify-between transition ${
                  banner.isActive ? 'border-emerald-200' : 'border-slate-200 opacity-85'
                }`}
              >
                <div className="flex flex-col sm:flex-row gap-4 p-4">
                  <div className="w-full sm:w-40 aspect-4/3 rounded-xl overflow-hidden bg-slate-950 border border-slate-200 shrink-0 relative">
                    <img
                      src={banner.imageUrl}
                      alt={banner.title || `ব্যানার ${toBengaliNumber(idx + 1)}`}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full ${getBannerObjectFitClass(banner.objectFit)} ${getBannerObjectPositionClass(banner.objectPosition)}`}
                    />
                    <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] font-bold tabular-nums">
                      #{toBengaliNumber(banner.displayOrder)}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-bold ${
                          banner.isActive ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {banner.isActive ? '● সক্রিয়' : '○ নিষ্ক্রিয়'}
                      </span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {toBengaliNumber(banner.displayDuration)} সেকেন্ড · {banner.objectFit}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 line-clamp-1">
                      {banner.title?.trim() || 'শিরোনামহীন পরিষ্কার ছবি ব্যানার'}
                    </h3>
                    {banner.subtitle?.trim() && (
                      <p className="text-xs text-slate-600 line-clamp-2">{banner.subtitle}</p>
                    )}
                    {banner.buttonText?.trim() && banner.destinationUrl?.trim() && (
                      <p className="text-[11px] font-medium text-emerald-700 truncate">
                        বাটন: {banner.buttonText} → {banner.destinationUrl}
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveOrder(idx, -1)}
                      aria-label="উপরে নিন"
                      className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sortedBanners.length - 1}
                      onClick={() => handleMoveOrder(idx, 1)}
                      aria-label="নিচে নিন"
                      className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(banner)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer ml-1"
                    >
                      {banner.isActive ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{banner.isActive ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleStartEdit(banner)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>সম্পাদনা</span>
                    </button>

                    {confirmDeleteId === banner.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDelete(banner.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                        >
                          নিশ্চিত মুছুন
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          বাতিল
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(banner.id)}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                        aria-label="মুছে ফেলুন"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live Preview Modal */}
      {previewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="হোমপেজ ব্যানার লাইভ প্রিভিউ"
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4"
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">হোমপেজ স্লাইডার লাইভ প্রিভিউ</h3>
                <p className="text-xs text-slate-500">
                  বর্তমান সক্রিয় ব্যানার ও খসড়া পরিবর্তন সহ হোমপেজের হিরো স্লাইডার কেমন দেখাবে
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="প্রিভিউ বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <HomepageBannerSlider banners={draftPreviewList} />
          </div>
        </div>
      )}
    </div>
  );
};
