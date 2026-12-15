'use client';

import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { t, type ResultMessage } from '../kiosk.messages';

export interface ResultScreenProps {
  message: ResultMessage;
  onDone: () => void;
  /** Error results use a red accent. */
  tone?: 'info' | 'error';
}

export function ResultScreen({ message, onDone, tone = 'info' }: ResultScreenProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section className="flex w-full max-w-2xl flex-col items-center gap-8 text-center" aria-live="polite">
      <h1
        ref={headingRef}
        tabIndex={-1}
        className={tone === 'error' ? 'text-4xl font-semibold text-red-800' : 'text-4xl font-semibold text-blue-900'}
      >
        {message.title}
      </h1>
      {message.detail && <p className="text-3xl">{message.detail}</p>}
      <Button size="xl" className="min-w-64" onClick={onDone}>
        {t('common.done')}
      </Button>
    </section>
  );
}
