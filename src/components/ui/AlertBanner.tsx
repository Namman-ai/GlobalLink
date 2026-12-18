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
    container: 'border-red-200 bg-red-50 text-red-800',
    iconColor: 'text-red-600',
    Icon: AlertCircle,
  },
  warning: {
    container: 'border-amber-200 bg-amber-50 text-amber-900',
    iconColor: 'text-amber-600',
    Icon: AlertTriangle,
  },
  success: {
    container: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    iconColor: 'text-emerald-600',
    Icon: CheckCircle2,
  },
  info: {
    container: 'border-blue-200 bg-blue-50 text-blue-800',
    iconColor: 'text-blue-600',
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
      className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${style.container} ${className}`.trim()}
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
              className="rounded-lg border border-current/25 bg-white/80 px-2.5 py-1 text-xs font-medium hover:bg-white"
            >
              {retryLabel}
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Đóng thông báo"
              className="rounded-md p-1 opacity-75 hover:bg-black/5 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
