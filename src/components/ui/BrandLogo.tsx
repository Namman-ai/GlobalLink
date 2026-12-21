import Image from 'next/image';

const LOGO_SIZES = {
  sm: 40,
  md: 44,
  lg: 68,
} as const;

export type BrandLogoVariant = 'mark' | 'horizontal';
export type BrandLogoSize = keyof typeof LOGO_SIZES;

export interface BrandLogoProps {
  variant?: BrandLogoVariant;
  size?: BrandLogoSize;
  subtitle?: string;
  titleClassName?: string;
  className?: string;
  alt?: string;
}

export function BrandLogo({
  variant = 'horizontal',
  size = 'md',
  subtitle,
  titleClassName,
  className,
  alt,
}: BrandLogoProps) {
  const px = LOGO_SIZES[size];

  if (variant === 'mark') {
    return (
      <Image
        src="/brand/logo-mark.png"
        alt={alt ?? 'Trung tâm Anh ngữ Global Link'}
        width={px}
        height={px}
        preload
        className={`shrink-0 object-contain ${className ?? ''}`.trim()}
      />
    );
  }

  return (
    <span className={`inline-flex items-center gap-2.5 ${className ?? ''}`.trim()}>
      <Image
        src="/brand/logo-mark.png"
        alt=""
        width={px}
        height={px}
        preload
        className="shrink-0 object-contain"
      />
      <span className="min-w-0 leading-tight">
        <span
          className={
            titleClassName ??
            'block text-sm font-extrabold tracking-[-0.03em] text-[var(--foreground)]'
          }
        >
          Global Link
        </span>
        {subtitle && (
          <span className="block text-[11px] font-medium text-[var(--muted-foreground)]">
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}
