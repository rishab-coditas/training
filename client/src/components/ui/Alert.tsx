import type { HTMLAttributes, ReactNode, Ref } from 'react';
import { cn } from './cn';

export type AlertTone = 'info' | 'success' | 'warning' | 'error';

export interface AlertProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  tone?: AlertTone;
  title?: ReactNode;
  ref?: Ref<HTMLDivElement>;
}

const TONES: Record<AlertTone, string> = {
  info: 'border-blue-300 bg-blue-50 text-blue-900',
  success: 'border-green-300 bg-green-50 text-green-900',
  warning: 'border-amber-300 bg-amber-50 text-amber-950',
  error: 'border-red-300 bg-red-50 text-red-900',
};

/**
 * A message box. `error` alerts get role="alert" (announced at once); other tones have no live role
 * unless you pass one (e.g. role="status").
 */
export function Alert({ tone = 'info', title, className, children, role, ...props }: AlertProps) {
  return (
    <div
      role={role ?? (tone === 'error' ? 'alert' : undefined)}
      className={cn('rounded-lg border px-4 py-3', TONES[tone], className)}
      {...props}
    >
      {title && <p className="font-semibold">{title}</p>}
      {children}
    </div>
  );
}
