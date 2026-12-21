'use client';

import { useEffect, useId, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from './Button';

export interface ConfirmDetailItem {
  label: string;
  value: ReactNode;
}

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: string;
  details?: readonly ConfirmDetailItem[];
  warningText?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger';
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  details,
  warningText,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  variant = 'primary',
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !loading) {
        onCancel();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, loading, onCancel]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#1a2130]/40 p-4 backdrop-blur-xs"
      onClick={() => {
        if (!loading) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className="glass-panel glass-lift my-auto max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-3xl p-5 sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <h3 id={titleId} className="break-words text-lg font-extrabold tracking-[-0.02em] text-[var(--foreground)]">
          {title}
        </h3>

        {description && (
          <p id={descriptionId} className="mt-1.5 text-sm text-[var(--muted-foreground)]">
            {description}
          </p>
        )}

        {details && details.length > 0 && (
          <dl className="glass-decorative mt-4 divide-y divide-[var(--border)]/70 rounded-2xl px-4 py-1 text-sm">
            {details.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-3 py-2"
              >
                <dt className="shrink-0 text-[var(--muted-foreground)]">{item.label}</dt>
                <dd className="min-w-0 break-words text-right font-semibold text-[var(--foreground)]">
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {warningText && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#b07708]/25 bg-[#b07708]/12 px-3.5 py-2.5 text-xs text-[#694204]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning-text)]" />
            <span>{warningText}</span>
          </div>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            disabled={loading}
            onClick={onCancel}
            className="w-full sm:w-auto"
          >
            {cancelLabel}
          </Button>
          <Button
            variant={variant}
            loading={loading}
            loadingText="Đang xử lý..."
            onClick={onConfirm}
            className="w-full sm:w-auto"
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
