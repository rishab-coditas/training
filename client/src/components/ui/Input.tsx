import { useId, type InputHTMLAttributes, type Ref } from 'react';
import { cn } from './cn';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  /** Visible label text; required so every control is labelled. */
  label: string;
  /** Visually hide the label (it stays available to screen readers). */
  hideLabel?: boolean;
  hint?: string;
  error?: string;
  /** `xl` for kiosk screens. */
  size?: 'md' | 'xl';
  ref?: Ref<HTMLInputElement>;
}

export function Input({ label, hideLabel, hint, error, size = 'md', id, className, ref, ...props }: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [props['aria-describedby'], hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className={cn('font-medium', size === 'xl' && 'text-2xl', hideLabel && 'sr-only')}>
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        {...props}
        aria-describedby={describedBy}
        className={cn(
          'rounded-lg border bg-white text-slate-900 focus:outline-3 focus:outline-offset-1 focus:outline-blue-600',
          size === 'xl' ? 'min-h-16 px-4 text-2xl' : 'min-h-10 px-3',
          error ? 'border-red-600' : 'border-slate-400',
          className,
        )}
      />
      {hint && (
        <p id={hintId} className="text-sm text-slate-600">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={cn('font-medium text-red-700', size === 'xl' && 'text-xl')}>
          {error}
        </p>
      )}
    </div>
  );
}
