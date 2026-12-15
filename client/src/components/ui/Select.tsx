import { useId, type Ref, type SelectHTMLAttributes } from 'react';
import { cn } from './cn';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  label: string;
  options: readonly SelectOption[];
  /** Adds a first, empty option with this text (e.g. "Choose…"). */
  placeholder?: string;
  hideLabel?: boolean;
  hint?: string;
  error?: string;
  size?: 'md' | 'xl';
  ref?: Ref<HTMLSelectElement>;
}

export function Select({
  label,
  options,
  placeholder,
  hideLabel,
  hint,
  error,
  size = 'md',
  id,
  className,
  ref,
  ...props
}: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const hintId = hint ? `${selectId}-hint` : undefined;
  const errorId = error ? `${selectId}-error` : undefined;
  const describedBy = [props['aria-describedby'], hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={selectId} className={cn('font-medium', size === 'xl' && 'text-2xl', hideLabel && 'sr-only')}>
        {label}
      </label>
      <select
        ref={ref}
        id={selectId}
        aria-invalid={error ? true : undefined}
        {...props}
        aria-describedby={describedBy}
        className={cn(
          'rounded-lg border bg-white text-slate-900 focus:outline-3 focus:outline-offset-1 focus:outline-blue-600',
          size === 'xl' ? 'min-h-16 px-4 text-2xl' : 'min-h-10 px-3',
          error ? 'border-red-600' : 'border-slate-400',
          className,
        )}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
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
