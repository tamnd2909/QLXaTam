import { ReactNode } from 'react';

interface PaginationProps {
  leftInfo?: ReactNode;
  totalText?: string;
  pageSizeText?: string;
  currentPage?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
}

export function Pagination({
  leftInfo,
  totalText,
  pageSizeText = '10 dòng/trang',
  currentPage = 1,
  totalPages = 1,
  onPageChange,
}: PaginationProps) {
  const safeTotal = Math.max(1, totalPages);
  const canPrev = currentPage > 1 && Boolean(onPageChange);
  const canNext = currentPage < safeTotal && Boolean(onPageChange);
  const pages = Array.from({ length: safeTotal }, (_, i) => i + 1).slice(0, 5);

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-[10px] px-[18px] py-[12px]"
      style={{ fontSize: '13px', color: '#64748B' }}
    >
      <div style={{ color: '#334155' }}>{leftInfo ?? totalText ?? ''}</div>

      <div className="flex items-center gap-[12px]">
        {leftInfo && totalText && (
          <span className="erp-tabular">{totalText}</span>
        )}
        <div className="flex items-center gap-[4px]">
          <button
            type="button"
            disabled={!canPrev}
            onClick={() => canPrev && onPageChange?.(currentPage - 1)}
            aria-label="Trang trước"
            className="inline-flex h-[28px] w-[28px] items-center justify-center border"
            style={{
              borderColor: '#DCE4ED',
              borderRadius: '4px',
              backgroundColor: '#FFFFFF',
              color: canPrev ? '#334155' : '#94A3B8',
              cursor: canPrev ? 'pointer' : 'default',
            }}
          >
            ‹
          </button>
          {pages.map((p) => {
            const active = p === currentPage;
            return (
              <button
                key={p}
                type="button"
                onClick={() => onPageChange?.(p)}
                className="erp-tabular inline-flex h-[28px] min-w-[28px] items-center justify-center border px-[8px] font-semibold"
                style={{
                  borderColor: active ? '#17629C' : '#DCE4ED',
                  borderRadius: '4px',
                  backgroundColor: active ? '#17629C' : '#FFFFFF',
                  color: active ? '#FFFFFF' : '#334155',
                  cursor: onPageChange ? 'pointer' : 'default',
                }}
              >
                {p}
              </button>
            );
          })}
          <button
            type="button"
            disabled={!canNext}
            onClick={() => canNext && onPageChange?.(currentPage + 1)}
            aria-label="Trang sau"
            className="inline-flex h-[28px] w-[28px] items-center justify-center border"
            style={{
              borderColor: '#DCE4ED',
              borderRadius: '4px',
              backgroundColor: '#FFFFFF',
              color: canNext ? '#334155' : '#94A3B8',
              cursor: canNext ? 'pointer' : 'default',
            }}
          >
            ›
          </button>
        </div>
        <span
          className="border px-[10px] py-[5px] whitespace-nowrap"
          style={{
            borderColor: '#DCE4ED',
            borderRadius: '4px',
            backgroundColor: '#FFFFFF',
            color: '#334155',
          }}
        >
          {pageSizeText}
        </span>
      </div>
    </div>
  );
}
