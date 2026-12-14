import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { resolveMediaUrl } from '../../assets/media';
import { ImageUploadField } from '../../components/ImageUploadField';
import { useApp } from '../../contexts/AppContext';
import {
  deleteGalleryItemDoc,
  recordAuditLog,
  upsertGalleryItemDoc,
} from '../../services/firestoreService';
import {
  createResumableVideoUpload,
  ImageUploadProgress,
  StorageUploadError,
  UploadController,
} from '../../services/storageService';
import { GalleryCategory, GalleryItem, GalleryMediaType } from '../../types';
import {
  filterAndSortGalleryItems,
  formatBengaliDate,
  GALLERY_CATEGORY_OPTIONS,
  getGalleryCategoryLabelBn,
  parseSafeVideoSource,
  toBengaliNumber,
} from '../../utils/logic';

export const AdminGalleryPage: React.FC = () => {
  const { galleryItems, events, addToast } = useApp();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GalleryCategory>('activity');
  const [mediaType, setMediaType] = useState<GalleryMediaType>('image');
  const [imageUrl, setImageUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [eventId, setEventId] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [displayOrder, setDisplayOrder] = useState<number>(1);
  const [isFeatured, setIsFeatured] = useState<boolean>(true);
  const [isPublished, setIsPublished] = useState<boolean>(true);
  const [hasConsent, setHasConsent] = useState(false);

  const [filterMode, setFilterMode] = useState<'all' | 'image' | 'video' | 'featured' | 'draft'>('all');
  const [imageUploadBusy, setImageUploadBusy] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState<ImageUploadProgress | null>(null);
  const [videoError, setVideoError] = useState('');
  const [videoUploadedSuccess, setVideoUploadedSuccess] = useState(false);
  const videoControllerRef = useRef<UploadController<string> | null>(null);
  const lastVideoFileRef = useRef<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (videoControllerRef.current) {
        videoControllerRef.current.cancel();
        videoControllerRef.current = null;
      }
    };
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCaption('');
    setDescription('');
    setCategory('activity');
    setMediaType('image');
    setImageUrl('');
    setVideoUrl('');
    setEventId('');
    setEventDate('');
    setDisplayOrder(galleryItems.length + 1);
    setIsFeatured(true);
    setIsPublished(true);
    setHasConsent(false);
    setVideoProgress(null);
    setVideoError('');
    setVideoUploadedSuccess(false);
    lastVideoFileRef.current = null;
  };

  const handleStartEdit = (item: GalleryItem) => {
    setEditingId(item.id);
    setTitle(item.title || '');
    setCaption(item.caption || '');
    setDescription(item.description || item.caption || '');
    setCategory(item.category || 'activity');
    setMediaType(item.mediaType || 'image');
    setImageUrl(item.thumbnailUrl || item.imageUrl || '');
    setVideoUrl(item.videoUrl || (item.mediaType === 'video' ? item.mediaUrl || '' : ''));
    setEventId(item.eventId || '');
    setEventDate(item.eventDate || '');
    setDisplayOrder(item.displayOrder || 1);
    setIsFeatured(Boolean(item.isFeatured));
    setIsPublished(Boolean(item.published && (item.isPublished !== undefined ? item.isPublished : true)));
    setHasConsent(Boolean(item.hasBeneficiaryConsent));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectEvent = (selectedEventId: string) => {
    setEventId(selectedEventId);
    const ev = events.find((e) => e.id === selectedEventId);
    if (ev && !eventDate) {
      setEventDate(ev.date || '');
    }
  };

  const startVideoUpload = async (file: File) => {
    if (uploadingVideo) return;
    lastVideoFileRef.current = file;
    setUploadingVideo(true);
    setVideoError('');
    setVideoUploadedSuccess(false);
    setVideoProgress({
      percent: 8,
      stage: 'validating',
      message: 'ভিডিও ফাইল প্রস্তুত করা হচ্ছে...',
    });

    const controller = createResumableVideoUpload({
      file,
      onProgress: (p) => setVideoProgress(p),
    });
    videoControllerRef.current = controller;

    try {
      const url = await controller.promise;
      videoControllerRef.current = null;
      setVideoUrl(url);
      setVideoUploadedSuccess(true);
      addToast({ type: 'success', title: 'ভিডিও আপলোড সম্পন্ন হয়েছে' });
    } catch (err) {
      videoControllerRef.current = null;
      if (err instanceof StorageUploadError && err.category === 'cancelled') {
        setVideoError('ভিডিও আপলোড বাতিল করা হয়েছে।');
      } else {
        const msg =
          err instanceof StorageUploadError
            ? err.userMessageBn
            : err instanceof Error
            ? err.message
            : 'ভিডিও আপলোড করা যায়নি।';
        setVideoError(msg);
        addToast({ type: 'error', title: 'ভিডিও আপলোড ব্যর্থ', message: msg });
      }
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void startVideoUpload(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || imageUploadBusy || uploadingVideo) return;
    if (!hasConsent) {
      addToast({
        type: 'warning',
        title: 'সম্মতি নিশ্চিতকরণ আবশ্যক',
        message: 'উপকারভোগী বা সংশ্লিষ্ট ব্যক্তিদের ছবি/ভিডিও প্রকাশের সম্মতি নিশ্চিত করুন।',
      });
      return;
    }
    if (!title.trim()) {
      addToast({ type: 'error', title: 'শিরোনাম আবশ্যক', message: 'অনুগ্রহ করে মিডিয়ার শিরোনাম লিখুন।' });
      return;
    }

    let finalThumb = imageUrl.trim();
    if (mediaType === 'video') {
      const parsedVid = parseSafeVideoSource(videoUrl);
      if (parsedVid.kind === 'invalid') {
        addToast({
          type: 'error',
          title: 'সঠিক ভিডিও লিংক বা ফাইল দিন',
          message: 'একটি বৈধ YouTube লিংক, MP4 লিংক অথবা ভিডিও ফাইল আপলোড করুন।',
        });
        return;
      }
      if (!finalThumb && parsedVid.thumbnailUrl) {
        finalThumb = parsedVid.thumbnailUrl;
      }
    }

    if (mediaType === 'image' && !finalThumb) {
      addToast({ type: 'error', title: 'ছবি নির্বাচন করুন', message: 'গ্যালারির জন্য ছবি আপলোড করুন।' });
      return;
    }

    setSaving(true);
    try {
      const isNew = !editingId;
      const id = editingId || `gal_${Date.now()}`;
      const linkedEvent = events.find((ev) => ev.id === eventId);
      const existingCreated = editingId
        ? galleryItems.find((g) => g.id === editingId)?.createdAt || new Date().toISOString()
        : new Date().toISOString();

      const item: GalleryItem = {
        id,
        mediaId: id,
        title: title.trim(),
        caption: caption.trim() || description.trim() || title.trim(),
        description: description.trim() || caption.trim() || title.trim(),
        category,
        mediaType,
        imageUrl: finalThumb,
        mediaUrl: mediaType === 'video' ? videoUrl.trim() : finalThumb,
        thumbnailUrl: finalThumb,
        videoUrl: mediaType === 'video' ? videoUrl.trim() : '',
        eventId: eventId || '',
        eventName: linkedEvent?.title || '',
        eventDate: eventDate.trim() || linkedEvent?.date || '',
        displayOrder: Math.max(1, Number(displayOrder) || galleryItems.length + 1),
        isFeatured,
        hasBeneficiaryConsent: true,
        published: isPublished,
        isPublished,
        createdAt: existingCreated,
      };

      await upsertGalleryItemDoc(item, isNew);
      await recordAuditLog(
        isNew ? 'ADD_GALLERY_ITEM' : 'UPDATE_GALLERY_ITEM',
        'gallery',
        id,
        undefined,
        { title: item.title, mediaType: item.mediaType, isPublished: item.published }
      );
      addToast({
        type: 'success',
        title: isNew ? 'গ্যালারিতে মিডিয়া যুক্ত হয়েছে' : 'গ্যালারি মিডিয়া হালনাগাদ হয়েছে',
      });
      resetForm();
    } catch (err) {
      addToast({ type: 'error', title: 'সংরক্ষণ ব্যর্থ', message: err instanceof Error ? err.message : '' });
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublished = async (item: GalleryItem) => {
    const nextPub = !item.published;
    try {
      await upsertGalleryItemDoc(
        { ...item, published: nextPub, isPublished: nextPub },
        false
      );
      await recordAuditLog(
        nextPub ? 'PUBLISH_GALLERY_ITEM' : 'UNPUBLISH_GALLERY_ITEM',
        'gallery',
        item.id
      );
      addToast({
        type: 'success',
        title: nextPub ? 'মিডিয়া প্রকাশিত হয়েছে' : 'মিডিয়া ড্রাফটে সরানো হয়েছে',
      });
    } catch (err) {
      addToast({ type: 'error', title: 'পরিবর্তন করা যায়নি', message: err instanceof Error ? err.message : '' });
    }
  };

  const handleToggleFeatured = async (item: GalleryItem) => {
    const nextFeat = !item.isFeatured;
    try {
      await upsertGalleryItemDoc({ ...item, isFeatured: nextFeat }, false);
      addToast({
        type: 'success',
        title: nextFeat ? 'হোমপেজের জন্য অগ্রাধিকার দেওয়া হয়েছে' : 'অগ্রাধিকার তালিকা থেকে সরানো হয়েছে',
      });
    } catch (err) {
      addToast({ type: 'error', title: 'পরিবর্তন করা যায়নি', message: err instanceof Error ? err.message : '' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteGalleryItemDoc(id);
      await recordAuditLog('DELETE_GALLERY_ITEM', 'gallery', id);
      if (editingId === id) resetForm();
      setConfirmDeleteId(null);
      addToast({ type: 'info', title: 'মিডিয়া মুছে ফেলা হয়েছে' });
    } catch (err) {
      addToast({ type: 'error', title: 'মুছে ফেলা যায়নি', message: err instanceof Error ? err.message : '' });
    }
  };

  const displayedItems = useMemo(() => {
    const sorted = filterAndSortGalleryItems(galleryItems, {
      includeUnpublished: true,
      featuredFirst: false,
    });
    return sorted.filter((item) => {
      if (filterMode === 'image') return item.mediaType !== 'video';
      if (filterMode === 'video') return item.mediaType === 'video';
      if (filterMode === 'featured') return Boolean(item.isFeatured);
      if (filterMode === 'draft') return !item.published;
      return true;
    });
  }, [galleryItems, filterMode]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">মিডিয়া গ্যালারি ব্যবস্থাপনা</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          মানবিক মর্যাদা ও সম্মতি নীতিমালা মেনে কার্যক্রমের স্থিরচিত্র এবং ভিডিও ইভেন্টের সাথে যুক্ত করে প্রকাশ করুন।
        </p>
      </div>

      {/* Add / Edit Media Form */}
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            {editingId ? <Edit3 className="w-4 h-4 text-emerald-700" /> : <Plus className="w-4 h-4 text-emerald-700" />}
            <span>{editingId ? 'মিডিয়া আইটেম সম্পাদনা করুন' : 'নতুন ছবি বা ভিডিও যুক্ত করুন'}</span>
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>বাতিল করে নতুন ফর্ম খুলুন</span>
            </button>
          )}
        </div>

        {/* Media Type Switcher */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMediaType('image')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
              mediaType === 'image'
                ? 'bg-emerald-700 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>স্থিরচিত্র (Image)</span>
          </button>
          <button
            type="button"
            onClick={() => setMediaType('video')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
              mediaType === 'video'
                ? 'bg-emerald-700 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Video className="w-4 h-4" />
            <span>ভিডিও (YouTube / MP4)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            placeholder="মিডিয়ার শিরোনাম *"
            className="sm:col-span-2 px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as GalleryCategory)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            {GALLERY_CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.labelBn}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={500}
            placeholder="সংক্ষিপ্ত ক্যাপশন লিখুন..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
          />
          <select
            value={eventId}
            onChange={(e) => handleSelectEvent(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="">সংশ্লিষ্ট ইভেন্ট নির্বাচন করুন (ঐচ্ছিক)</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title} ({ev.date})
              </option>
            ))}
          </select>
        </div>

        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={1500}
          placeholder="বিস্তারিত বিবরণ (লাইটবক্স ও ইভেন্ট পেজে প্রদর্শিত হবে)..."
          className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">কার্যক্রমের তারিখ</label>
            <input
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">প্রদর্শনের ক্রম</label>
            <input
              type="number"
              min={1}
              max={9999}
              value={displayOrder}
              onChange={(e) => setDisplayOrder(Number(e.target.value) || 1)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex flex-col justify-end gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
              />
              <span>হোমপেজ গ্যালারিতে অগ্রাধিকার দিন</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
              />
              <span>সরাসরি প্রকাশ করুন (Published)</span>
            </label>
          </div>
        </div>

        {mediaType === 'video' && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <label className="block text-xs font-bold text-slate-800">
              YouTube লিংক / MP4 ভিডিও লিংক অথবা ভিডিও ফাইল আপলোড *
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="url"
                value={videoUrl}
                onChange={(e) => {
                  setVideoUrl(e.target.value);
                  setVideoUploadedSuccess(false);
                }}
                placeholder="https://www.youtube.com/watch?v=... বা .mp4 লিংক"
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm"
              />
              <label
                className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-white text-xs font-bold shrink-0 ${
                  uploadingVideo
                    ? 'bg-slate-500 cursor-not-allowed'
                    : 'bg-slate-900 hover:bg-slate-800 cursor-pointer'
                }`}
              >
                {uploadingVideo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Film className="w-4 h-4" />}
                <span>{uploadingVideo ? 'ভিডিও আপলোড হচ্ছে...' : 'ভিডিও আপলোড (সর্বোচ্চ ২৫MB)'}</span>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={handleVideoUpload}
                  disabled={uploadingVideo}
                  className="hidden"
                />
              </label>
            </div>

            {uploadingVideo && (
              <div className="rounded-xl border border-emerald-200 bg-white p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-emerald-800 flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                    {videoProgress?.message || 'ভিডিও আপলোড হচ্ছে...'}
                  </span>
                  <span className="font-extrabold text-emerald-700 tabular-nums">
                    {toBengaliNumber(Math.max(0, Math.min(100, videoProgress?.percent ?? 0)))}%
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all duration-200"
                    style={{ width: `${Math.max(0, Math.min(100, videoProgress?.percent ?? 0))}%` }}
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => videoControllerRef.current?.cancel()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-red-50 text-slate-600 hover:text-red-600 text-[11px] font-bold cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>বাতিল করুন</span>
                  </button>
                </div>
              </div>
            )}

            {videoUploadedSuccess && !uploadingVideo && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>✓ ভিডিও ফাইল সফলভাবে আপলোড হয়েছে</span>
              </div>
            )}

            {videoError && !uploadingVideo && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 space-y-2">
                <p className="text-xs font-bold text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{videoError}</span>
                </p>
                {lastVideoFileRef.current && (
                  <button
                    type="button"
                    onClick={() => lastVideoFileRef.current && void startVideoUpload(lastVideoFileRef.current)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>পুনরায় আপলোড করুন</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <ImageUploadField
          label={mediaType === 'video' ? 'ভিডিও থাম্বনেইল আপলোড (ঐচ্ছিক)' : 'গ্যালারির ছবি আপলোড করুন *'}
          hint="দ্রুত লোডের জন্য ছবি স্বয়ংক্রিয়ভাবে WebP/কমপ্যাক্ট ফরম্যাটে অপ্টিমাইজ হয়ে আপলোড হবে"
          folder="gallery"
          previewVariant="card"
          allowUrlInput
          required={mediaType === 'image'}
          value={imageUrl}
          onChange={setImageUrl}
          onBusyChange={setImageUploadBusy}
          disabled={saving}
        />

        <label className="flex items-start gap-2 text-xs text-slate-700 bg-emerald-50 border border-emerald-200 rounded-xl p-3 cursor-pointer">
          <input
            type="checkbox"
            checked={hasConsent}
            onChange={(e) => setHasConsent(e.target.checked)}
            className="mt-0.5"
          />
          <span>
            <strong className="text-emerald-900">সম্মতি নিশ্চিতকরণ:</strong> ছবি/ভিডিওতে থাকা উপকারভোগী ও অংশগ্রহণকারীদের মর্যাদা অক্ষুণ্ণ রয়েছে এবং প্রকাশের সম্মতি নেওয়া হয়েছে।
          </span>
        </label>

        <button
          type="submit"
          disabled={saving || imageUploadBusy || uploadingVideo}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold cursor-pointer transition"
        >
          <Check className="w-4 h-4" />
          <span>
            {imageUploadBusy || uploadingVideo
              ? 'মিডিয়া আপলোড হচ্ছে...'
              : saving
              ? 'সংরক্ষণ হচ্ছে...'
              : editingId
              ? 'পরিবর্তন সংরক্ষণ করুন'
              : 'গ্যালারিতে সংরক্ষণ করুন'}
          </span>
        </button>
      </form>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'all', label: `সকল (${toBengaliNumber(galleryItems.length)})` },
            { key: 'image', label: 'ছবি' },
            { key: 'video', label: 'ভিডিও' },
            { key: 'featured', label: 'হোমপেজ অগ্রাধিকার' },
            { key: 'draft', label: 'ড্রাফট / অপ্রকাশিত' },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilterMode(f.key as typeof filterMode)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition ${
                filterMode === f.key
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Media List */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {displayedItems.map((item) => {
          const thumb = resolveMediaUrl(item.thumbnailUrl || item.imageUrl, item.category);
          const isVideo = item.mediaType === 'video';
          return (
            <div
              key={item.id}
              className={`bg-white border rounded-2xl overflow-hidden flex flex-col justify-between ${
                item.published ? 'border-slate-200' : 'border-amber-200 bg-amber-50/20'
              }`}
            >
              <div>
                <div className="relative aspect-4/3 bg-slate-100 overflow-hidden">
                  <img
                    src={thumb}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  {isVideo && (
                    <span className="absolute inset-0 bg-black/25 flex items-center justify-center">
                      <span className="w-10 h-10 rounded-full bg-black/70 text-white flex items-center justify-center">
                        <Play className="w-4 h-4 fill-white ml-0.5" />
                      </span>
                    </span>
                  )}
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] font-bold">
                    #{toBengaliNumber(item.displayOrder ?? 1)} · {item.published ? 'প্রকাশিত' : 'ড্রাফট'}
                  </span>
                  {item.isFeatured && (
                    <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-amber-500 text-white text-[10px] font-bold">
                      হোমপেজ
                    </span>
                  )}
                </div>
                <div className="p-4 space-y-1">
                  <p className="text-[11px] text-slate-500">
                    {getGalleryCategoryLabelBn(item.category)}
                    {item.eventDate ? ` · ${formatBengaliDate(item.eventDate)}` : ''}
                  </p>
                  <h2 className="text-sm font-bold text-slate-900 line-clamp-1">{item.title}</h2>
                  <p className="text-xs text-slate-600 line-clamp-2">{item.caption || item.description}</p>
                  {item.eventName && (
                    <p className="text-[11px] font-semibold text-emerald-700 truncate pt-1">
                      ইভেন্ট: {item.eventName}
                    </p>
                  )}
                </div>
              </div>

              <div className="px-4 py-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleTogglePublished(item)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                    title={item.published ? 'অপ্রকাশিত করুন' : 'প্রকাশ করুন'}
                  >
                    {item.published ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{item.published ? 'ড্রাফট' : 'প্রকাশ'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleFeatured(item)}
                    className={`p-1.5 rounded-lg border cursor-pointer ${
                      item.isFeatured
                        ? 'border-amber-300 bg-amber-50 text-amber-700'
                        : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                    }`}
                    title="হোমপেজ অগ্রাধিকার"
                  >
                    <Star className="w-3.5 h-3.5" />
                  </button>
                  <span className="inline-flex items-center gap-0.5 text-emerald-700 font-semibold ml-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleStartEdit(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>সম্পাদনা</span>
                  </button>

                  {confirmDeleteId === item.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        নিশ্চিত
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 rounded-lg bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                      >
                        না
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                      title="মুছে ফেলুন"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
