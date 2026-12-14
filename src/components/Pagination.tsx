import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { toBengaliNumber } from '../utils/logic';

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  onPageChange: (page: number) => void;
}

export const Pagination: React.FC<PaginationProps> = React.memo(({
  currentPage,
  totalPages,
  totalItems,
  onPageChange,
}) => {
  if (totalPages <= 1) return null;

  const pages = Array.from({ length: totalPages }, (_, i) => i + 1).filter(
    (p) => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1
  );

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200">
      <p className="text-xs text-slate-500 tabular-nums">
        মোট <span className="font-semibold text-slate-800">{toBengaliNumber(totalItems)}</span> টি ফলাফলের মধ্যে পৃষ্ঠা{' '}
        <span className="font-semibold text-slate-800">{toBengaliNumber(currentPage)}</span> /{' '}
        <span className="font-semibold text-slate-800">{toBengaliNumber(totalPages)}</span>
      </p>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          পূর্ববর্তী
        </button>

        {pages.map((p, idx) => {
          const prev = pages[idx - 1];
          const showEllipsis = prev && p - prev > 1;
          return (
            <React.Fragment key={p}>
              {showEllipsis && <span className="px-1 text-slate-400 text-xs">…</span>}
              <button
                type="button"
                onClick={() => onPageChange(p)}
                className={`w-8 h-8 rounded-lg text-xs font-semibold tabular-nums cursor-pointer transition ${
                  p === currentPage
                    ? 'bg-emerald-700 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {toBengaliNumber(p)}
              </button>
            </React.Fragment>
          );
        })}

        <button
          type="button"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          পরবর্তী
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
});

Pagination.displayName = 'Pagination';
