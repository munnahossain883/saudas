import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Image as ImageIcon, Play } from 'lucide-react';
import { resolveMediaUrl, SAUDAS_MEDIA_DIMENSIONS } from '../assets/media';
import { useApp } from '../contexts/AppContext';
import {
  filterAndSortGalleryItems,
  formatBengaliDate,
  getGalleryCategoryLabelBn,
} from '../utils/logic';
import { MediaLightboxModal } from './MediaLightboxModal';
import { SkeletonCard } from './SkeletonCard';

const HOMEPAGE_MEDIA_TABS = [
  { key: 'all', label: 'সব' },
  { key: 'type:image', label: 'ছবি' },
  { key: 'type:video', label: 'ভিডিও' },
  { key: 'cat:humanitarian', label: 'মানবিক সহায়তা' },
  { key: 'cat:blood_camp', label: 'রক্তদান' },
  { key: 'cat:education_medical', label: 'শিক্ষা ও চিকিৎসা' },
  { key: 'cat:event', label: 'ইভেন্ট' },
];

export const HomepageMediaGallerySection: React.FC = () => {
  const { galleryItems, moduleLoading } = useApp();
  const [activeTab, setActiveTab] = useState('all');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const isLoading = Boolean(moduleLoading.gallery && galleryItems.length === 0);

  const visibleItems = useMemo(() => {
    const mediaType =
      activeTab === 'type:image' ? 'image' : activeTab === 'type:video' ? 'video' : 'all';
    const category = activeTab.startsWith('cat:') ? activeTab.replace('cat:', '') : 'all';

    return filterAndSortGalleryItems(galleryItems, {
      mediaType,
      category,
      featuredFirst: true,
      limitCount: 8,
    });
  }, [galleryItems, activeTab]);

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6" aria-labelledby="home-media-gallery-heading">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-emerald-700">মাঠপর্যায়ের মানবিক দলিল ও প্রচারণা</p>
          <h2 id="home-media-gallery-heading" className="text-2xl font-bold text-slate-900">
            ইভেন্ট ও প্রচারের মিডিয়া গ্যালারি
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            সাউদাস-এর বিভিন্ন মানবিক কার্যক্রম, রক্তদান ক্যাম্প ও সমাজকল্যাণমূলক ইভেন্টের আলোকচিত্র ও ভিডিও
          </p>
        </div>
        <Link
          to="/gallery"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
        >
          <span>সকল ছবি দেখুন</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Category & Media Type Filter Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="মিডিয়া গ্যালারি ফিল্টার">
        {HOMEPAGE_MEDIA_TABS.map((tab) => {
          const isSelected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => {
                setActiveTab(tab.key);
                setLightboxIndex(null);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition ${
                isSelected
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <SkeletonCard count={4} />
      ) : visibleItems.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <ImageIcon className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            নির্বাচিত বিভাগে এখনো কোনো অনুমোদিত মিডিয়া যুক্ত করা হয়নি।
          </p>
          {activeTab !== 'all' && (
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
            >
              সকল মিডিয়া দেখুন
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
          {visibleItems.map((item, idx) => {
            const thumbSrc = resolveMediaUrl(item.thumbnailUrl || item.imageUrl, item.category);
            const isVideo = item.mediaType === 'video';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setLightboxIndex(idx)}
                className="group bg-white border border-slate-200 rounded-2xl overflow-hidden text-left hover:border-emerald-300 hover:shadow-sm transition flex flex-col justify-between cursor-pointer"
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

                <div className="p-3.5 sm:p-4 space-y-1.5 flex-1 flex flex-col justify-between w-full">
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-slate-500 truncate">
                      {getGalleryCategoryLabelBn(item.category)}
                      {item.eventDate ? ` · ${formatBengaliDate(item.eventDate)}` : ''}
                    </p>
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-1 group-hover:text-emerald-700 transition">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {item.caption || item.description}
                    </p>
                  </div>
                  {item.eventName && (
                    <p className="text-[11px] font-semibold text-emerald-700 truncate pt-1">
                      {item.eventName}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <MediaLightboxModal
        items={visibleItems}
        currentIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onNavigate={(nextIdx) => setLightboxIndex(nextIdx)}
      />
    </section>
  );
};
