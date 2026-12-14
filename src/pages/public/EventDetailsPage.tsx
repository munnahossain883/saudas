import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Banknote, Calendar, Clock, MapPin, Play, User } from 'lucide-react';
import { resolveMediaUrl, SAUDAS_MEDIA_DIMENSIONS } from '../../assets/media';
import { MediaLightboxModal } from '../../components/MediaLightboxModal';
import { RouteFallbackSkeleton } from '../../components/SkeletonCard';
import { useApp } from '../../contexts/AppContext';
import { GalleryItem } from '../../types';
import { filterAndSortGalleryItems, formatBengaliDate, toBengaliNumber } from '../../utils/logic';

export const EventDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { events, galleryItems, hasPermission, isSuperAdmin, moduleLoading } = useApp();
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const canPreviewUnpublished = isSuperAdmin || hasPermission('events.edit');
  const event = events.find((e) => e.id === id && (e.published || canPreviewUnpublished));

  const eventMediaItems = useMemo(() => {
    if (!event) return [];
    const linked = filterAndSortGalleryItems(galleryItems, { eventId: event.id });
    const existingUrls = new Set(
      linked.map((g) => resolveMediaUrl(g.thumbnailUrl || g.imageUrl, g.category))
    );
    const legacyExtras: GalleryItem[] = (event.galleryImages || [])
      .filter((imgUrl) => {
        const resolved = resolveMediaUrl(imgUrl, event.category);
        return Boolean(resolved) && !existingUrls.has(resolved);
      })
      .map((imgUrl, idx) => ({
        id: `${event.id}_legacy_${idx}`,
        title: `${event.title} — আলোকচিত্র ${toBengaliNumber(idx + 1)}`,
        caption: event.location,
        category: event.category === 'blood_camp' ? 'blood_camp' : 'event',
        mediaType: 'image',
        imageUrl: imgUrl,
        mediaUrl: imgUrl,
        thumbnailUrl: imgUrl,
        eventId: event.id,
        eventName: event.title,
        eventDate: event.date,
        hasBeneficiaryConsent: true,
        published: true,
        isPublished: true,
        createdAt: event.date,
      }));
    return [...linked, ...legacyExtras];
  }, [event, galleryItems]);

  if (!event && moduleLoading.events) {
    return <RouteFallbackSkeleton />;
  }

  if (!event) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">কর্মসূচিটি খুঁজে পাওয়া যায়নি</h1>
        <Link
          to="/events"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-bold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>সকল কর্মসূচিতে ফিরুন</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <Link
        to="/events"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-emerald-700"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>সকল কর্মসূচিতে ফিরে যান</span>
      </Link>

      <article className="bg-white border border-slate-200 rounded-3xl overflow-hidden">
        <div className="aspect-16/9 bg-slate-100 overflow-hidden relative">
          <img
            src={resolveMediaUrl(event.bannerImage, event.category)}
            alt={event.title}
            width={SAUDAS_MEDIA_DIMENSIONS.hero.width}
            height={SAUDAS_MEDIA_DIMENSIONS.hero.height}
            loading="eager"
            decoding="async"
            className="w-full h-full object-cover"
          />
          <span
            className={`absolute top-4 left-4 px-3 py-1 rounded-lg text-xs font-bold ${
              event.status === 'upcoming' ? 'bg-emerald-700 text-white' : 'bg-slate-900 text-white'
            }`}
          >
            {event.status === 'upcoming' ? 'আসন্ন কর্মসূচি' : 'সম্পন্ন কর্মসূচি'}
          </span>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-snug">{event.title}</h1>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-100 rounded-2xl p-4 text-sm">
            <p className="flex items-center gap-2 text-slate-700">
              <Calendar className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>তারিখ: {formatBengaliDate(event.date)}</span>
            </p>
            {event.time && (
              <p className="flex items-center gap-2 text-slate-700">
                <Clock className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>সময়: {toBengaliNumber(event.time)}</span>
              </p>
            )}
            <p className="flex items-center gap-2 text-slate-700">
              <MapPin className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>স্থান: {event.location}</span>
            </p>
            <p className="flex items-center gap-2 text-slate-700">
              <User className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>আয়োজক: {event.organizer}</span>
            </p>
            {event.budget && (
              <p className="flex items-center gap-2 text-slate-700 sm:col-span-2">
                <Banknote className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>সম্ভাব্য বাজেট: {toBengaliNumber(event.budget)}</span>
              </p>
            )}
          </div>

          <div className="space-y-2">
            <h2 className="text-lg font-bold text-slate-900">কার্যক্রমের বিস্তারিত বিবরণ</h2>
            <p className="text-base text-slate-700 leading-relaxed whitespace-pre-line">
              {event.description}
            </p>
          </div>

          {event.registrationDetails && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-sm text-emerald-900">
              <strong>অংশগ্রহণ নির্দেশনা:</strong> {event.registrationDetails}
            </div>
          )}

          {eventMediaItems.length > 0 && (
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">কার্যক্রমের আলোকচিত্র ও ভিডিও</h2>
                <Link
                  to="/gallery"
                  className="text-xs font-bold text-emerald-700 hover:underline"
                >
                  সম্পূর্ণ গ্যালারি দেখুন
                </Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {eventMediaItems.map((media, idx) => (
                  <button
                    key={media.id}
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    className="group relative aspect-4/3 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 cursor-pointer text-left"
                  >
                    <img
                      src={resolveMediaUrl(media.thumbnailUrl || media.imageUrl, media.category)}
                      alt={media.title}
                      width={SAUDAS_MEDIA_DIMENSIONS.card.width}
                      height={SAUDAS_MEDIA_DIMENSIONS.card.height}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                    {media.mediaType === 'video' && (
                      <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                        <span className="w-10 h-10 rounded-full bg-black/70 text-white flex items-center justify-center">
                          <Play className="w-4 h-4 fill-white ml-0.5" />
                        </span>
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </article>

      <MediaLightboxModal
        items={eventMediaItems}
        currentIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onNavigate={(nextIdx) => setLightboxIndex(nextIdx)}
      />
    </div>
  );
};
