import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, DocumentData, orderBy, query, QueryDocumentSnapshot, where } from 'firebase/firestore';
import { Image as ImageIcon, Loader2, Play, ShieldCheck } from 'lucide-react';
import { resolveMediaUrl, SAUDAS_MEDIA_DIMENSIONS } from '../../assets/media';
import { EmptyState } from '../../components/EmptyState';
import { MediaLightboxModal } from '../../components/MediaLightboxModal';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApp } from '../../contexts/AppContext';
import { db } from '../../lib/firebase';
import { fetchCursorPage } from '../../services/dataLayer';
import { GalleryItem } from '../../types';
import { mergeCursorPageItems } from '../../utils/cachePolicy';
import {
  filterAndSortGalleryItems,
  formatBengaliDate,
  GALLERY_CATEGORY_OPTIONS,
  getGalleryCategoryLabelBn,
  normalizeGalleryItem,
} from '../../utils/logic';

const MEDIA_TYPE_FILTERS: Array<{ key: 'all' | 'image' | 'video'; label: string }> = [
  { key: 'all', label: 'সব মিডিয়া' },
  { key: 'image', label: 'ছবি' },
  { key: 'video', label: 'ভিডিও' },
];

export const GalleryPage: React.FC = () => {
  const { galleryItems, moduleLoading, addToast } = useApp();
  const [category, setCategory] = useState('all');
  const [mediaType, setMediaType] = useState<'all' | 'image' | 'video'>('all');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Optional cursor pagination beyond initial 40 items
  const [extraPagedItems, setExtraPagedItems] = useState<GalleryItem[]>([]);
  const [cursorDoc, setCursorDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreCursor, setHasMoreCursor] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const isLoading = Boolean(moduleLoading.gallery && galleryItems.length === 0);

  const combinedItems = useMemo(() => {
    if (extraPagedItems.length === 0) return galleryItems;
    return mergeCursorPageItems(galleryItems, extraPagedItems, true);
  }, [galleryItems, extraPagedItems]);

  const visibleItems = useMemo(
    () =>
      filterAndSortGalleryItems(combinedItems, {
        category,
        mediaType,
        featuredFirst: true,
      }),
    [combinedItems, category, mediaType]
  );

  const showLoadMore = galleryItems.length >= 40 && hasMoreCursor;

  const handleLoadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const baseQ = query(
        collection(db, 'gallery'),
        where('published', '==', true),
        orderBy('createdAt', 'desc')
      );
      const fallbackQ = query(collection(db, 'gallery'), where('published', '==', true));
      const res = await fetchCursorPage<GalleryItem>({
        baseQuery: baseQ,
        fallbackQueryWithoutOrderBy: fallbackQ,
        pageSize: 20,
        cursorDoc,
        mapDoc: (snap) => {
          const data = snap.data();
          const created =
            data.createdAt && typeof data.createdAt === 'object' && 'toDate' in data.createdAt
              ? (data.createdAt as { toDate: () => Date }).toDate().toISOString()
              : typeof data.createdAt === 'string'
              ? data.createdAt
              : '';
          return normalizeGalleryItem({
            ...(data as GalleryItem),
            id: snap.id,
            createdAt: created,
          });
        },
      });
      setExtraPagedItems((prev) => mergeCursorPageItems(prev, res.items, true));
      setCursorDoc(res.lastDoc);
      setHasMoreCursor(res.hasMore);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'আরও মিডিয়া লোড করা যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-emerald-700">মিডিয়া গ্যালারি</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            সাউদাস মানবিক কার্যক্রমের আলোকচিত্র ও ভিডিও
          </h1>
          <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>উপকারভোগীদের সম্মতি ও মর্যাদা রক্ষা করে শুধুমাত্র অনুমোদিত মিডিয়া প্রকাশিত হয়।</span>
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {MEDIA_TYPE_FILTERS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setMediaType(t.key);
                setLightboxIndex(null);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                mediaType === t.key
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setCategory('all');
              setLightboxIndex(null);
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition ${
              category === 'all'
                ? 'bg-emerald-700 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            সকল বিভাগ
          </button>
          {GALLERY_CATEGORY_OPTIONS.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => {
                setCategory(c.value);
                setLightboxIndex(null);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition ${
                category === c.value
                  ? 'bg-emerald-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {c.labelBn}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <SkeletonCard count={4} />
      ) : visibleItems.length === 0 ? (
        <EmptyState
          icon={ImageIcon}
          title="কোনো মিডিয়া পাওয়া যায়নি"
          description="নির্বাচিত বিভাগে এখনো কোনো অনুমোদিত ছবি বা ভিডিও যুক্ত করা হয়নি।"
        />
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
            {visibleItems.map((item, idx) => {
              const isVideo = item.mediaType === 'video';
              const thumbSrc = resolveMediaUrl(item.thumbnailUrl || item.imageUrl, item.category);
              return (
                <div
                  key={item.id}
                  className="group bg-white border border-slate-200 rounded-2xl overflow-hidden hover:border-emerald-300 hover:shadow-sm transition flex flex-col justify-between"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    className="text-left cursor-pointer w-full flex-1 flex flex-col"
                  >
                    <div className="aspect-4/3 bg-slate-100 overflow-hidden relative w-full">
                      <img
                        src={thumbSrc}
                        alt={item.title}
                        width={SAUDAS_MEDIA_DIMENSIONS.card.width}
                        height={SAUDAS_MEDIA_DIMENSIONS.card.height}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      {isVideo && (
                        <div className="absolute inset-0 bg-black/25 group-hover:bg-black/35 transition flex items-center justify-center">
                          <span className="w-11 h-11 rounded-full bg-black/70 text-white flex items-center justify-center shadow-md group-hover:scale-110 transition">
                            <Play className="w-5 h-5 fill-white ml-0.5" />
                          </span>
                        </div>
                      )}
                      {isVideo && (
                        <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-slate-900/85 text-white text-[10px] font-bold">
                          ভিডিও
                        </span>
                      )}
                    </div>
                    <div className="p-3.5 sm:p-4 space-y-1.5 flex-1">
                      <p className="text-[11px] font-medium text-slate-500 truncate">
                        {getGalleryCategoryLabelBn(item.category)}
                        {item.eventDate ? ` · ${formatBengaliDate(item.eventDate)}` : ''}
                      </p>
                      <h2 className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-1 group-hover:text-emerald-700 transition">
                        {item.title}
                      </h2>
                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {item.caption || item.description}
                      </p>
                    </div>
                  </button>

                  {item.eventId && (
                    <div className="px-3.5 sm:px-4 pb-3 pt-1.5 border-t border-slate-100">
                      <Link
                        to={`/events/${item.eventId}`}
                        className="text-[11px] font-semibold text-emerald-700 hover:underline truncate block"
                      >
                        {item.eventName ? `ইভেন্ট: ${item.eventName}` : 'সংশ্লিষ্ট ইভেন্ট দেখুন'}
                      </Link>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {showLoadMore && (
            <div className="flex justify-center pt-4">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer transition"
              >
                {loadingMore && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{loadingMore ? 'লোড হচ্ছে...' : 'আরও মিডিয়া দেখুন'}</span>
              </button>
            </div>
          )}
        </>
      )}

      <MediaLightboxModal
        items={visibleItems}
        currentIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onNavigate={(nextIdx) => setLightboxIndex(nextIdx)}
      />
    </div>
  );
};
