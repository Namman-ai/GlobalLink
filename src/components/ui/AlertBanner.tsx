import type { ReactNode } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  type LucideIcon,
} from 'lucide-react';

export type AlertVariant = 'error' | 'warning' | 'success' | 'info';

export interface AlertBannerProps {
  variant?: AlertVariant;
  title?: string;
  message?: string;
  children?: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  onDismiss?: () => void;
  className?: string;
}

const VARIANT_STYLES: Record<
  AlertVariant,
  { container: string; iconColor: string; Icon: LucideIcon }
> = {
  error: {
    container: 'border-[#9d373d]/25 bg-[#9d373d]/10 text-[#6f2328]',
    iconColor: 'text-[var(--danger)]',
    Icon: AlertCircle,
  },
  warning: {
    container: 'border-[#b07708]/25 bg-[#b07708]/12 text-[#694204]',
    iconColor: 'text-[var(--warning-text)]',
    Icon: AlertTriangle,
  },
  success: {
    container: 'border-[#1f6e59]/25 bg-[#1f6e59]/10 text-[#154f40]',
    iconColor: 'text-[var(--success)]',
    Icon: CheckCircle2,
  },
  info: {
    container: 'border-[#1f3a68]/20 bg-[#1f3a68]/10 text-[#1f3a68]',
    iconColor: 'text-[var(--primary)]',
    Icon: Info,
  },
};

export function AlertBanner({
  variant = 'error',
  title,
  message,
  children,
  onRetry,
  retryLabel = 'Thử lại',
  onDismiss,
  className = '',
}: AlertBannerProps) {
  const style = VARIANT_STYLES[variant];
  const Icon = style.Icon;
  const role = variant === 'error' || variant === 'warning' ? 'alert' : 'status';

  return (
    <div
      role={role}
      className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm backdrop-blur-md ${style.container} ${className}`.trim()}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style.iconColor}`} />
        <div className="min-w-0 space-y-1">
          {title && <p className="font-semibold">{title}</p>}
          {message && <p>{message}</p>}
          {children}
        </div>
      </div>

      {(onRetry || onDismiss) && (
        <div className="flex shrink-0 items-center gap-2">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="rounded-full border border-current/25 bg-white/80 px-3 py-1 text-xs font-semibold transition-colors hover:bg-white"
            >
              {retryLabel}
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Đóng thông báo"
              className="rounded-full p-1 opacity-75 transition-opacity hover:bg-black/5 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
