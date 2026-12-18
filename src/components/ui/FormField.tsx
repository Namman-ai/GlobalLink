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
        className="block text-sm font-medium text-slate-700"
      >
        <span>{label}</span>
        {required && (
          <span className="ml-1 text-red-600" aria-hidden="true">
            *
          </span>
        )}
      </label>

      {children}

      {hint && !error && (
        <p id={`${htmlFor}-hint`} className="text-xs text-slate-500">
          {hint}
        </p>
      )}

      {error && (
        <p
          id={`${htmlFor}-error`}
          role="alert"
          className="text-xs font-medium text-red-600"
        >
          {error}
        </p>
      )}
    </div>
  );
}

function getControlClasses(hasError: boolean): string {
  return `w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 ${
    hasError
      ? 'border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-100'
      : 'border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100'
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
