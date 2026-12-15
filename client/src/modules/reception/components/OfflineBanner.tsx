'use client';

import { useEffect, useState } from 'react';
import type { StreamStatus } from '@/modules/shell/hooks/useEventStream';

export interface OfflineBannerProps {
  status: StreamStatus;
  /** How long the stream may be reconnecting before the banner shows. */
  thresholdMs?: number;
}

/** Red banner once live updates have been down for 30 s (spec R12). */
export function OfflineBanner({ status, thresholdMs = 30_000 }: OfflineBannerProps) {
  // A fresh timer per reconnecting episode: the inner component mounts when reconnecting starts.
  return status === 'reconnecting' ? <DelayedBanner delayMs={thresholdMs} /> : null;
}

function DelayedBanner({ delayMs }: { delayMs: number }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), delayMs);
    return () => clearTimeout(timer);
  }, [delayMs]);

  if (!visible) return null;
  return (
    <div role="alert" className="rounded-lg bg-red-700 px-4 py-3 text-lg font-semibold text-white">
      Connection lost — switch to the paper register
    </div>
  );
}
