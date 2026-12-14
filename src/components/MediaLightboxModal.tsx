import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, ChevronLeft, ChevronRight, ExternalLink, Film, ShieldCheck, X } from 'lucide-react';
import { resolveMediaUrl } from '../assets/media';
import { GalleryItem } from '../types';
import {
  formatBengaliDate,
  getGalleryCategoryLabelBn,
  parseSafeVideoSource,
  toBengaliNumber,
} from '../utils/logic';

interface MediaLightboxModalProps {
  items: GalleryItem[];
  currentIndex: number | null;
  onClose: () => void;
  onNavigate: (nextIndex: number) => void;
}

export const MediaLightboxModal: React.FC<MediaLightboxModalProps> = ({
  items,
  currentIndex,
  onClose,
  onNavigate,
}) => {
  const isOpen = currentIndex !== null && currentIndex >= 0 && currentIndex < items.length;
  const item = isOpen && currentIndex !== null ? items[currentIndex] : null;
  const hasMultiple = items.length > 1;

  useEffect(() => {
    if (!isOpen || currentIndex === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft' && hasMultiple) {
        e.preventDefault();
        onNavigate((currentIndex - 1 + items.length) % items.length);
      } else if (e.key === 'ArrowRight' && hasMultiple) {
        e.preventDefault();
        onNavigate((currentIndex + 1) % items.length);
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, currentIndex, hasMultiple, items.length, onClose, onNavigate]);

  if (!isOpen || !item || currentIndex === null) return null;

  const videoSource =
    item.mediaType === 'video' || item.videoUrl
      ? parseSafeVideoSource(item.videoUrl || item.mediaUrl)
      : { kind: 'invalid' as const };
  const isVideo = item.mediaType === 'video' && videoSource.kind !== 'invalid';
  const fallbackImg = resolveMediaUrl(item.thumbnailUrl || item.imageUrl, item.category);

  const handlePrev = () => {
    if (!hasMultiple) return;
    onNavigate((currentIndex - 1 + items.length) % items.length);
  };

  const handleNext = () => {
    if (!hasMultiple) return;
    onNavigate((currentIndex + 1) % items.length);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-200 bg-white shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">{item.title}</h3>
            <p className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
              <span>{getGalleryCategoryLabelBn(item.category)}</span>
              {item.eventDate && (
                <>
                  <span>·</span>
                  <span>{formatBengaliDate(item.eventDate)}</span>
                </>
              )}
              {hasMultiple && (
                <>
                  <span>·</span>
                  <span className="tabular-nums font-medium text-slate-600">
                    {toBengaliNumber(currentIndex + 1)} / {toBengaliNumber(items.length)}
                  </span>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="লাইটবক্স বন্ধ করুন"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer shrink-0 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Media Viewport */}
        <div className="relative bg-slate-950 flex items-center justify-center overflow-hidden min-h-[240px] sm:min-h-[360px]">
          {isVideo && videoSource.kind === 'youtube' && videoSource.embedUrl ? (
            <iframe
              src={videoSource.embedUrl}
              title={item.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full aspect-video max-h-[62vh] bg-black border-0"
            />
          ) : isVideo && videoSource.kind === 'direct_video' && videoSource.srcUrl ? (
            <video
              src={videoSource.srcUrl}
              poster={fallbackImg}
              controls
              playsInline
              className="w-full max-h-[62vh] bg-black"
            />
          ) : (
            <img
              src={resolveMediaUrl(item.mediaUrl || item.imageUrl, item.category)}
              alt={item.title}
              referrerPolicy="no-referrer"
              className="w-full max-h-[62vh] object-contain"
            />
          )}

          {hasMultiple && (
            <>
              <button
                type="button"
                onClick={handlePrev}
                aria-label="পূর্ববর্তী মিডিয়া"
                className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/60 hover:bg-black/85 text-white flex items-center justify-center transition cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="পরবর্তী মিডিয়া"
                className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/60 hover:bg-black/85 text-white flex items-center justify-center transition cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>

        {/* Caption & Event Meta Footer */}
        <div className="p-4 sm:p-5 space-y-3 bg-white overflow-y-auto shrink-0">
          {(item.description || item.caption) && (
            <p className="text-sm text-slate-700 leading-relaxed">
              {item.description || item.caption}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-slate-500">
              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>সম্মতি যাচাইকৃত প্রকাশনা</span>
              </span>
              {item.mediaType === 'video' && (
                <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                  <Film className="w-3.5 h-3.5" />
                  <span>ভিডিও মিডিয়া</span>
                </span>
              )}
              {item.eventDate && (
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{formatBengaliDate(item.eventDate)}</span>
                </span>
              )}
            </div>

            {item.eventId && (
              <Link
                to={`/events/${item.eventId}`}
                onClick={onClose}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800 hover:underline"
              >
                <span>{item.eventName ? `ইভেন্ট: ${item.eventName}` : 'সংশ্লিষ্ট ইভেন্ট দেখুন'}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
