import type { ReactNode } from 'react';

export type BadgeVariant = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export interface BadgeProps {
  variant?: BadgeVariant;
  className?: string;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'border-[var(--border)] bg-white/65 text-[var(--foreground)]/80',
  info: 'border-[#1f3a68]/20 bg-[#1f3a68]/10 text-[#1f3a68]',
  success: 'border-[#1f6e59]/25 bg-[#1f6e59]/10 text-[#1f6e59]',
  warning: 'border-[#b07708]/25 bg-[#b07708]/12 text-[#7a4d05]',
  danger: 'border-[#9d373d]/25 bg-[#9d373d]/10 text-[#9d373d]',
};

export function Badge({
  variant = 'neutral',
  className = '',
  children,
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${VARIANT_CLASSES[variant]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}
