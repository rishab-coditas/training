'use client';

import { useEffect, useRef, useState } from 'react';

export type StreamStatus = 'connecting' | 'open' | 'reconnecting';

/** Handlers keyed by SSE event type (e.g. `POOL_STATE_CHANGED`); each gets the parsed JSON `data`. */
export type EventHandlers = Record<string, (data: unknown) => void>;

export interface UseEventStreamOptions {
  /** After the browser gives up (readyState CLOSED, e.g. the server restarted with a 5xx), retry after this long. */
  retryMs?: number;
}

const CLOSED = 2;

function parse(data: unknown): unknown {
  if (typeof data !== 'string') return data;
  try {
    return JSON.parse(data);
  } catch {
    return data;
  }
}

/**
 * Subscribes to a Server-Sent Events URL with the session cookie.
 * Browsers reconnect on their own; this hook reports `reconnecting` after an `error`
 * and `open` again once the connection is back. Pass `null` as the URL to stay disconnected.
 */
export function useEventStream(
  url: string | null,
  handlers: EventHandlers,
  { retryMs = 5000 }: UseEventStreamOptions = {},
): { status: StreamStatus } {
  const [status, setStatus] = useState<StreamStatus>('connecting');
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  });

  // Re-subscribe only when the set of event types changes, not when handler identities do.
  const types = Object.keys(handlers).sort().join(',');

  useEffect(() => {
    if (!url || typeof EventSource === 'undefined') return;
    let source: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let disposed = false;

    const connect = () => {
      const es = new EventSource(url, { withCredentials: true });
      source = es;
      es.addEventListener('open', () => setStatus('open'));
      es.addEventListener('error', () => {
        setStatus('reconnecting');
        if (es.readyState === CLOSED && !disposed) {
          es.close();
          retryTimer = setTimeout(connect, retryMs);
        }
      });
      for (const type of types ? types.split(',') : []) {
        es.addEventListener(type, (event) => {
          handlersRef.current[type]?.(parse((event as MessageEvent).data));
        });
      }
    };

    connect();
    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      source?.close();
    };
  }, [url, types, retryMs]);

  return { status };
}
