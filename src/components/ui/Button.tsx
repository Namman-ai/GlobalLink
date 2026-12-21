import type { ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  loadingText?: string;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--primary)] text-white shadow-[0_8px_18px_var(--primary-soft)] hover:bg-[var(--primary-hover)] focus-visible:ring-[var(--ring)]/40 disabled:opacity-50',
  secondary:
    'border border-[var(--border)] bg-white/75 text-[var(--foreground)] backdrop-blur-sm hover:bg-white focus-visible:ring-[var(--ring)]/30 disabled:opacity-50',
  danger:
    'bg-[var(--danger)] text-white shadow-[0_8px_18px_rgba(157,55,61,0.18)] hover:bg-[#822c31] focus-visible:ring-[var(--danger)]/40 disabled:opacity-50',
  ghost:
    'text-[var(--foreground)]/80 hover:bg-white/60 hover:text-[var(--foreground)] focus-visible:ring-[var(--ring)]/30 disabled:text-[var(--foreground)]/40',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'px-3.5 py-1.5 text-xs',
  md: 'px-4 py-2 text-sm',
  lg: 'px-5 py-2.5 text-sm',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  loadingText,
  disabled,
  type = 'button',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading);

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all active:translate-y-px focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:active:translate-y-0 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`.trim()}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin" />}
      {loading && loadingText ? <span>{loadingText}</span> : children}
    </button>
  );
}
