import React from 'react';

export const SkeletonCard: React.FC<{ count?: number }> = ({ count = 3 }) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="bg-white border border-slate-200 rounded-2xl p-5 animate-pulse space-y-3"
        >
          <div className="h-40 bg-slate-200 rounded-xl" />
          <div className="h-4 bg-slate-200 rounded w-3/4" />
          <div className="h-3 bg-slate-100 rounded w-1/2" />
          <div className="h-3 bg-slate-100 rounded w-full" />
        </div>
      ))}
    </div>
  );
};

export const HomeHeroStatsSkeleton: React.FC = () => (
  <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-100 animate-pulse" aria-hidden="true">
    {[0, 1, 2].map((i) => (
      <div key={i} className="space-y-2">
        <div className="h-7 w-16 bg-slate-200 rounded-lg" />
        <div className="h-3 w-24 bg-slate-100 rounded" />
      </div>
    ))}
  </div>
);

export const BloodTickerSkeleton: React.FC = () => (
  <section className="bg-red-700/90 text-white border-b border-red-800" aria-hidden="true">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 animate-pulse">
      <div className="flex items-center gap-3 flex-1">
        <div className="h-5 w-28 bg-white/30 rounded" />
        <div className="h-4 w-56 bg-white/20 rounded" />
      </div>
      <div className="h-4 w-28 bg-amber-200/30 rounded" />
    </div>
  </section>
);

export const NoticeBannerSkeleton: React.FC = () => (
  <section className="max-w-7xl mx-auto px-4 sm:px-6" aria-hidden="true">
    <div className="bg-amber-50/70 border border-amber-200/70 rounded-2xl p-5 animate-pulse flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="space-y-2 flex-1">
        <div className="h-3 w-32 bg-amber-200/80 rounded" />
        <div className="h-5 w-2/3 bg-slate-200 rounded" />
        <div className="h-3 w-4/5 bg-slate-100 rounded" />
      </div>
      <div className="h-9 w-36 bg-white border border-amber-200 rounded-xl shrink-0" />
    </div>
  </section>
);

export const MemberGridSkeleton: React.FC<{ count?: number }> = ({ count = 6 }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5" aria-hidden="true">
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="bg-white border border-slate-200 rounded-2xl p-5 animate-pulse flex items-start gap-4"
      >
        <div className="w-16 h-16 rounded-2xl bg-slate-200 shrink-0" />
        <div className="flex-1 space-y-2.5">
          <div className="flex justify-between items-center gap-2">
            <div className="h-4 bg-slate-200 rounded w-1/2" />
            <div className="h-5 w-8 bg-red-100 rounded" />
          </div>
          <div className="h-3 bg-emerald-100 rounded w-1/3" />
          <div className="h-3 bg-slate-100 rounded w-2/3" />
        </div>
      </div>
    ))}
  </div>
);

export const TableSkeleton: React.FC<{ rows?: number; cols?: number }> = ({
  rows = 6,
  cols = 5,
}) => (
  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden animate-pulse" aria-hidden="true">
    <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex gap-4">
      {Array.from({ length: cols }).map((_, i) => (
        <div key={i} className="h-3 bg-slate-200 rounded flex-1" />
      ))}
    </div>
    <div className="divide-y divide-slate-100">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="px-4 py-3.5 flex gap-4 items-center">
          {Array.from({ length: cols }).map((__, c) => (
            <div key={c} className="h-3 bg-slate-100 rounded flex-1" />
          ))}
        </div>
      ))}
    </div>
  </div>
);

export const RouteFallbackSkeleton: React.FC = () => (
  <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-pulse">
    <div className="space-y-2">
      <div className="h-3 w-32 bg-emerald-100 rounded" />
      <div className="h-7 w-72 bg-slate-200 rounded-lg" />
      <div className="h-4 w-96 max-w-full bg-slate-100 rounded" />
    </div>
    <SkeletonCard count={3} />
  </div>
);

