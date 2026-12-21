import type { ReactNode } from 'react';
import { AlertBanner } from './AlertBanner';
import { EmptyState } from './EmptyState';
import { TableSkeleton } from './LoadingState';

export interface TableScrollContainerProps {
  children: ReactNode;
  className?: string;
}

export function TableScrollContainer({
  children,
  className = '',
}: TableScrollContainerProps) {
  return (
    <div
      className={`glass-content w-full overflow-x-auto rounded-3xl ${className}`.trim()}
    >
      {children}
    </div>
  );
}

export interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  cell: (row: T, index: number) => ReactNode;
  align?: 'left' | 'center' | 'right';
  headerClassName?: string;
  cellClassName?: string;
}

export interface DataTableProps<T> {
  columns: readonly DataTableColumn<T>[];
  data: readonly T[];
  rowKey: (row: T, index: number) => string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  caption?: string;
  minWidthClassName?: string;
}

const ALIGN_CLASSES: Record<'left' | 'center' | 'right', string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

export function DataTable<T>({
  columns,
  data,
  rowKey,
  loading = false,
  error = null,
  onRetry,
  emptyTitle = 'Chưa có dữ liệu',
  emptyDescription,
  emptyAction,
  caption,
  minWidthClassName = 'min-w-[640px]',
}: DataTableProps<T>) {
  if (error) {
    return (
      <AlertBanner
        variant="error"
        title="Không thể tải dữ liệu"
        message={error}
        onRetry={onRetry}
      />
    );
  }

  if (loading) {
    return <TableSkeleton columns={Math.max(columns.length, 3)} rows={5} />;
  }

  if (data.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }

  return (
    <TableScrollContainer>
      <table className={`w-full border-collapse text-sm ${minWidthClassName}`}>
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="border-b border-[var(--border)] bg-white/45 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
          <tr>
            {columns.map((col) => {
              const alignClass = ALIGN_CLASSES[col.align ?? 'left'];
              return (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-5 py-3.5 ${alignClass} ${col.headerClassName ?? ''}`.trim()}
                >
                  {col.header}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]/70 text-[var(--foreground)]/90">
          {data.map((row, index) => (
            <tr
              key={rowKey(row, index)}
              className="transition-colors hover:bg-white/55"
            >
              {columns.map((col) => {
                const alignClass = ALIGN_CLASSES[col.align ?? 'left'];
                return (
                  <td
                    key={col.key}
                    className={`px-5 py-3.5 align-middle ${alignClass} ${col.cellClassName ?? ''}`.trim()}
                  >
                    {col.cell(row, index)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </TableScrollContainer>
  );
}
