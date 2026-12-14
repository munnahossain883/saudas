import React from 'react';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { buildPaginationItems, toBengaliNumber } from '../utils/logic';

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  loading?: boolean;
  onPageChange: (page: number) => void;
}

export const Pagination: React.FC<PaginationProps> = React.memo(({
  currentPage,
  totalPages,
  totalItems,
  loading = false,
  onPageChange,
}) => {
  if (totalPages <= 1) return null;

  const pageItems = buildPaginationItems(currentPage, totalPages);

  return (
    <nav
      aria-label="পৃষ্ঠা নম্বর ন্যাভিগেশন"
      className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-5 border-t border-slate-200"
    >
      <p className="text-xs text-slate-600 tabular-nums text-center sm:text-left">
        পৃষ্ঠা <span className="font-bold text-slate-900">{toBengaliNumber(currentPage)}</span> /{' '}
        <span className="font-bold text-slate-900">{toBengaliNumber(totalPages)}</span>{' '}
        <span className="text-slate-400">
          (মোট <strong className="text-slate-700">{toBengaliNumber(totalItems)}</strong> জন)
        </span>
      </p>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          disabled={loading || currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>পূর্ববর্তী</span>
        </button>

        {pageItems.map((item, idx) =>
          item === 'ellipsis' ? (
            <span
              key={`ellipsis-${idx}`}
              className="px-1.5 text-slate-400 text-xs font-semibold select-none"
              aria-hidden="true"
            >
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              disabled={loading}
              aria-current={item === currentPage ? 'page' : undefined}
              aria-label={`পৃষ্ঠা ${toBengaliNumber(item)}`}
              onClick={() => onPageChange(item)}
              className={`min-w-[34px] h-8.5 px-2.5 rounded-xl text-xs font-bold tabular-nums cursor-pointer transition ${
                item === currentPage
                  ? 'bg-emerald-700 text-white shadow-xs ring-2 ring-emerald-700/20'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-200'
              } disabled:opacity-60`}
            >
              {toBengaliNumber(item)}
            </button>
          )
        )}

        <button
          type="button"
          disabled={loading || currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
        >
          <span>পরবর্তী</span>
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
        </button>
      </div>
    </nav>
  );
});

Pagination.displayName = 'Pagination';

