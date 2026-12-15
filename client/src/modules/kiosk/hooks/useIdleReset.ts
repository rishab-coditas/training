'use client';

import { useEffect, useRef } from 'react';

const ACTIVITY_EVENTS = ['keydown', 'pointerdown', 'input', 'touchstart'] as const;

/**
 * Calls `onIdle` after `timeoutMs` without a key, pointer or input event.
 * Any activity restarts the timer. Pass `null` to switch it off (e.g. on the Welcome screen).
 * The timer also restarts whenever `resetKey` changes (e.g. on a screen change).
 */
export function useIdleReset(timeoutMs: number | null, onIdle: () => void, resetKey?: unknown): void {
  const onIdleRef = useRef(onIdle);
  useEffect(() => {
    onIdleRef.current = onIdle;
  });

  useEffect(() => {
    if (timeoutMs == null) return;
    let timer = setTimeout(() => onIdleRef.current(), timeoutMs);
    const restart = () => {
      clearTimeout(timer);
      timer = setTimeout(() => onIdleRef.current(), timeoutMs);
    };
    for (const type of ACTIVITY_EVENTS) window.addEventListener(type, restart, true);
    return () => {
      clearTimeout(timer);
      for (const type of ACTIVITY_EVENTS) window.removeEventListener(type, restart, true);
    };
  }, [timeoutMs, resetKey]);
}
