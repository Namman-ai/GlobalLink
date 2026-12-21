import { Loader2 } from 'lucide-react';

export interface LoadingStateProps {
  label?: string;
  compact?: boolean;
  className?: string;
}

export function LoadingState({
  label = 'Đang tải dữ liệu...',
  compact = false,
  className = '',
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`glass-content flex items-center justify-center gap-2.5 rounded-3xl text-sm text-[var(--muted-foreground)] ${
        compact ? 'px-4 py-4' : 'px-6 py-10'
      } ${className}`.trim()}
    >
      <Loader2 className="h-4 w-4 animate-spin text-[var(--primary)]" />
      <span>{label}</span>
    </div>
  );
}

export interface TableSkeletonProps {
  columns?: number;
  rows?: number;
  label?: string;
}

export function TableSkeleton({
  columns = 5,
  rows = 5,
  label = 'Đang tải danh sách...',
}: TableSkeletonProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="glass-content overflow-hidden rounded-3xl"
    >
      <div className="border-b border-[var(--border)] bg-white/45 px-5 py-3.5">
        <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {Array.from({ length: columns }).map((_, colIdx) => (
            <div
              key={colIdx}
              className="h-3.5 animate-pulse rounded-full bg-[#1a2130]/10"
            />
          ))}
        </div>
      </div>

      <div className="divide-y divide-[var(--border)]/60">
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <div
            key={rowIdx}
            className="grid gap-4 px-5 py-4"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((_, colIdx) => (
              <div
                key={colIdx}
                className="h-4 animate-pulse rounded-full bg-[#1a2130]/8"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
