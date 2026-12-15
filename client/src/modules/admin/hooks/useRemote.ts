'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface Remote<T> {
  data: T | undefined;
  error: string | null;
  reload: () => Promise<void>;
}

const message = (err: unknown) =>
  err && typeof err === 'object' && 'message' in err && typeof err.message === 'string' && err.message
    ? err.message
    : 'Could not load the data';

/** Loads once on mount and again on `reload()`. Keeps the last good data while reloading. */
export function useRemote<T>(loader: () => Promise<T>): Remote<T> {
  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader;
  });
  const [state, setState] = useState<{ data: T | undefined; error: string | null }>({ data: undefined, error: null });

  const reload = useCallback(async () => {
    try {
      const data = await loaderRef.current();
      setState({ data, error: null });
    } catch (err) {
      setState((s) => ({ ...s, error: message(err) }));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { ...state, reload };
}

/** Accepts a bare array or `{ [key]: array }` (list endpoints whose envelope is not fixed by the spec). */
export function asList<T>(res: unknown, key: string): T[] {
  if (Array.isArray(res)) return res as T[];
  if (res && typeof res === 'object') {
    const v = (res as Record<string, unknown>)[key] ?? (res as Record<string, unknown>).items;
    if (Array.isArray(v)) return v as T[];
  }
  return [];
}
