import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

export interface FormFieldProps {
  htmlFor: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}

export function FormField({
  htmlFor,
  label,
  required = false,
  hint,
  error,
  children,
  className = '',
}: FormFieldProps) {
  return (
    <div className={`space-y-1.5 ${className}`.trim()}>
      <label
        htmlFor={htmlFor}
        className="block text-sm font-semibold text-[var(--foreground)]"
      >
        <span>{label}</span>
        {required && (
          <span className="ml-1 text-[var(--danger)]" aria-hidden="true">
            *
          </span>
        )}
      </label>

      {children}

      {hint && !error && (
        <p id={`${htmlFor}-hint`} className="text-xs text-[var(--muted-foreground)]">
          {hint}
        </p>
      )}

      {error && (
        <p
          id={`${htmlFor}-error`}
          role="alert"
          className="text-xs font-medium text-[var(--danger)]"
        >
          {error}
        </p>
      )}
    </div>
  );
}

function getControlClasses(hasError: boolean): string {
  return `w-full rounded-xl border bg-white/80 px-3.5 py-2 text-sm text-[var(--foreground)] outline-none transition-all placeholder:text-[var(--foreground)]/45 focus:bg-white focus:ring-3 disabled:cursor-not-allowed disabled:bg-white/45 disabled:text-[var(--muted-foreground)] ${
    hasError
      ? 'border-[var(--danger)]/70 focus:border-[var(--danger)] focus:ring-[var(--danger)]/15'
      : 'border-[var(--input)] focus:border-[var(--primary)] focus:ring-[var(--primary)]/15'
  }`;
}

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export function TextInput({
  hasError = false,
  className = '',
  ...rest
}: TextInputProps) {
  return (
    <input
      aria-invalid={hasError || undefined}
      className={`${getControlClasses(hasError)} ${className}`.trim()}
      {...rest}
    />
  );
}

export interface SelectInputProps
  extends SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export function SelectInput({
  hasError = false,
  className = '',
  children,
  ...rest
}: SelectInputProps) {
  return (
    <select
      aria-invalid={hasError || undefined}
      className={`${getControlClasses(hasError)} ${className}`.trim()}
      {...rest}
    >
      {children}
    </select>
  );
}

export interface TextareaInputProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export function TextareaInput({
  hasError = false,
  className = '',
  ...rest
}: TextareaInputProps) {
  return (
    <textarea
      aria-invalid={hasError || undefined}
      className={`${getControlClasses(hasError)} ${className}`.trim()}
      {...rest}
    />
  );
}
