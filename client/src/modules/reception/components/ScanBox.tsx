'use client';

import { useEffect, useId, useRef, type KeyboardEvent, type RefObject } from 'react';
import { cn } from '@/components/ui/cn';

export type ScanMode = 'ISSUE' | 'RETURN';

export interface ScanBoxProps {
  /** Called with the trimmed, upper-cased card code. */
  onScan: (cardCode: string) => void;
  mode: ScanMode;
  onModeChange: (mode: ScanMode) => void;
  /** While a dialog is open. Focus returns to the box when it is enabled again. */
  disabled?: boolean;
  /** Lets the parent put focus back in the box (e.g. after a row is selected). */
  inputRef?: RefObject<HTMLInputElement | null>;
}

export const normaliseCardCode = (raw: string) => raw.trim().toUpperCase();

/** Keyboard-wedge scanner input. Enter submits; F2 switches Issue / Return. */
export function ScanBox({ onScan, mode, onModeChange, disabled = false, inputRef }: ScanBoxProps) {
  const ownRef = useRef<HTMLInputElement>(null);
  const ref = inputRef ?? ownRef;
  const id = useId();

  // Focus on mount and whenever the box is enabled again (dialogs closed).
  useEffect(() => {
    if (!disabled) ref.current?.focus();
  }, [disabled, ref]);

  useEffect(() => {
    if (disabled) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'F2') return;
      e.preventDefault();
      onModeChange(mode === 'ISSUE' ? 'RETURN' : 'ISSUE');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disabled, mode, onModeChange]);

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const code = normaliseCardCode(e.currentTarget.value);
    e.currentTarget.value = '';
    if (code) onScan(code);
  }

  return (
    <section aria-label="Scan box" className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4">
      <label htmlFor={id} className="text-lg font-semibold">
        Scan card
      </label>
      <input
        ref={ref}
        id={id}
        type="text"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        disabled={disabled}
        onKeyDown={onKeyDown}
        aria-describedby={`${id}-mode`}
        placeholder={mode === 'ISSUE' ? 'Scan a card to issue…' : 'Scan a card to return…'}
        className="min-h-14 rounded-lg border-2 border-slate-400 px-4 font-mono text-2xl uppercase focus:border-blue-600 focus:outline-3 focus:outline-blue-600"
      />
      <div className="flex items-center gap-3">
        <div
          role="group"
          aria-label="Scan mode"
          className="inline-flex overflow-hidden rounded-lg border border-slate-300"
        >
          {(['ISSUE', 'RETURN'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => {
                onModeChange(m);
                ref.current?.focus();
              }}
              className={cn(
                'min-h-10 px-4 font-medium focus-visible:outline-3 focus-visible:outline-blue-600',
                mode === m ? 'bg-blue-700 text-white' : 'bg-white text-slate-800 hover:bg-slate-100',
              )}
            >
              {m === 'ISSUE' ? 'Issue' : 'Return'}
            </button>
          ))}
        </div>
        <p id={`${id}-mode`} className="text-sm text-slate-600">
          Mode: {mode === 'ISSUE' ? 'Issue' : 'Return'} (F2 switches)
        </p>
      </div>
    </section>
  );
}
