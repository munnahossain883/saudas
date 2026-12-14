import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { SAUDAS_MEDIA, SAUDAS_MEDIA_DIMENSIONS } from '../assets/media';
import { HomepageBanner } from '../types';
import {
  DEFAULT_BANNER_DURATION_SECONDS,
  getBannerObjectFitClass,
  getBannerObjectPositionClass,
  isExternalDestinationUrl,
  isSafeBannerDestinationUrl,
  resolveActiveHomepageBanners,
  toBengaliNumber,
} from '../utils/logic';

interface HomepageBannerSliderProps {
  banners: HomepageBanner[];
  loading?: boolean;
  fallbackImageUrl?: string;
  className?: string;
}

export const HomepageBannerSlider: React.FC<HomepageBannerSliderProps> = ({
  banners,
  loading = false,
  fallbackImageUrl = SAUDAS_MEDIA.heroHumanitarian,
  className = '',
}) => {
  const activeSlides = useMemo(() => resolveActiveHomepageBanners(banners), [banners]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mql.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mql.addEventListener?.('change', handler);
    return () => mql.removeEventListener?.('change', handler);
  }, []);

  useEffect(() => {
    if (currentIndex >= activeSlides.length && activeSlides.length > 0) {
      setCurrentIndex(0);
    }
  }, [activeSlides.length, currentIndex]);

  const activeSlide = activeSlides[currentIndex] || null;
  const currentDurationMs =
    Math.max(2, Math.min(30, Number(activeSlide?.displayDuration) || DEFAULT_BANNER_DURATION_SECONDS)) * 1000;

  useEffect(() => {
    if (activeSlides.length <= 1 || isPaused || prefersReducedMotion) return;
    const timer = window.setTimeout(() => {
      setCurrentIndex((prev) => (prev + 1) % activeSlides.length);
    }, currentDurationMs);
    return () => window.clearTimeout(timer);
  }, [activeSlides.length, currentIndex, currentDurationMs, isPaused, prefersReducedMotion]);

  const goPrev = () => {
    if (activeSlides.length <= 1) return;
    setCurrentIndex((prev) => (prev - 1 + activeSlides.length) % activeSlides.length);
  };

  const goNext = () => {
    if (activeSlides.length <= 1) return;
    setCurrentIndex((prev) => (prev + 1) % activeSlides.length);
  };

  if (loading && activeSlides.length === 0) {
    return (
      <div
        className={`w-full max-w-full mx-auto box-border aspect-4/3 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 animate-pulse ${className}`}
        aria-label="হোমপেজ ব্যানার লোড হচ্ছে"
      />
    );
  }

  if (activeSlides.length === 0) {
    return (
      <div
        className={`w-full max-w-full mx-auto box-border aspect-4/3 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 ${className}`}
      >
        <img
          src={fallbackImageUrl}
          alt="সাউদাস মানবিক ত্রাণ ও সহায়তা কার্যক্রম"
          width={SAUDAS_MEDIA_DIMENSIONS.hero.width}
          height={SAUDAS_MEDIA_DIMENSIONS.hero.height}
          loading="eager"
          fetchPriority="high"
          decoding="async"
          className="w-full h-full object-cover block"
        />
      </div>
    );
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartXRef.current === null || activeSlides.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX === 'number') {
      const diff = touchStartXRef.current - endX;
      if (Math.abs(diff) > 40) {
        if (diff > 0) goNext();
        else goPrev();
      }
    }
    touchStartXRef.current = null;
  };

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="সাউদাস প্রধান কার্যক্রম ব্যানার স্লাইডার"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`w-full max-w-full mx-auto box-border aspect-4/3 rounded-2xl overflow-hidden border border-slate-200 bg-slate-950 relative group focus:outline-none focus:ring-2 focus:ring-emerald-600 ${className}`}
    >
      {activeSlides.map((slide, idx) => {
        const isCurrent = idx === currentIndex;
        const imgFailed = Boolean(failedImages[slide.id]);
        const imgSrc = imgFailed ? fallbackImageUrl : slide.imageUrl || fallbackImageUrl;
        const hasTitle = Boolean(slide.title && slide.title.trim());
        const hasSubtitle = Boolean(slide.subtitle && slide.subtitle.trim());
        const cleanDest = (slide.destinationUrl || '').trim();
        const hasValidButton = Boolean(
          slide.buttonText &&
            slide.buttonText.trim() &&
            cleanDest &&
            isSafeBannerDestinationUrl(cleanDest)
        );
        const showOverlay = hasTitle || hasSubtitle || hasValidButton;
        const fitClass = getBannerObjectFitClass(slide.objectFit);
        const posClass = getBannerObjectPositionClass(slide.objectPosition);

        return (
          <div
            key={slide.id}
            aria-hidden={!isCurrent}
            className={`absolute inset-0 w-full h-full transition-opacity duration-500 ease-out motion-reduce:transition-none ${
              isCurrent ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
            }`}
          >
            <img
              src={imgSrc}
              alt={slide.title?.trim() || `সাউদাস কার্যক্রম ব্যানার ${toBengaliNumber(idx + 1)}`}
              width={SAUDAS_MEDIA_DIMENSIONS.hero.width}
              height={SAUDAS_MEDIA_DIMENSIONS.hero.height}
              loading={idx === 0 ? 'eager' : 'lazy'}
              fetchPriority={idx === 0 ? 'high' : 'auto'}
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setFailedImages((prev) => ({ ...prev, [slide.id]: true }))}
              className={`w-full h-full block ${fitClass} ${posClass}`}
            />

            {showOverlay && (
              <div
                className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-4 pt-14 text-white flex flex-col gap-1.5 sm:gap-2 ${
                  activeSlides.length > 1 ? 'pb-10 sm:pb-10' : 'pb-4 sm:pb-5'
                }`}
              >
                {hasTitle && (
                  <h2 className="text-sm sm:text-lg font-bold leading-snug line-clamp-2 drop-shadow-xs">
                    {slide.title}
                  </h2>
                )}
                {hasSubtitle && (
                  <p className="text-xs sm:text-sm text-slate-100/95 line-clamp-2 leading-relaxed">
                    {slide.subtitle}
                  </p>
                )}
                {hasValidButton && (
                  <div className="pt-1">
                    {isExternalDestinationUrl(cleanDest) ? (
                      <a
                        href={cleanDest}
                        target="_blank"
                        rel="noopener noreferrer"
                        tabIndex={isCurrent ? 0 : -1}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition"
                      >
                        <span>{slide.buttonText}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <Link
                        to={cleanDest}
                        tabIndex={isCurrent ? 0 : -1}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition"
                      >
                        <span>{slide.buttonText}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* Prev / Next Controls */}
      {activeSlides.length > 1 && (
        <>
          <button
            type="button"
            onClick={goPrev}
            aria-label="পূর্ববর্তী ব্যানার"
            className="absolute left-2 sm:left-2.5 top-[34%] sm:top-1/2 -translate-y-1/2 z-20 w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition cursor-pointer sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
          >
            <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="পরবর্তী ব্যানার"
            className="absolute right-2 sm:right-2.5 top-[34%] sm:top-1/2 -translate-y-1/2 z-20 w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition cursor-pointer sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
          >
            <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          {/* Dot Indicators */}
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 bg-black/45 backdrop-blur-xs px-2.5 py-1 rounded-full">
            {activeSlides.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => setCurrentIndex(idx)}
                aria-label={`ব্যানার ${toBengaliNumber(idx + 1)} দেখুন`}
                aria-current={idx === currentIndex ? 'true' : undefined}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === currentIndex ? 'w-5 bg-white' : 'w-1.5 bg-white/55 hover:bg-white/85'
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};
