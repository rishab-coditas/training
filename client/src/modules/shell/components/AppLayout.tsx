'use client';

import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { api } from '../api-client';
import type { StreamStatus } from '../hooks/useEventStream';
import { ROLE_LABELS, type SessionUser } from '../roles';

const LIVE_TEXT: Record<StreamStatus, string> = {
  connecting: 'Connecting…',
  open: 'Live',
  reconnecting: 'Reconnecting…',
};

/** A small coloured dot plus text describing the live-update connection. */
export function LiveDot({ status, className }: { status: StreamStatus; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm', className)}>
      <span
        aria-hidden="true"
        className={cn(
          'inline-block size-2.5 rounded-full',
          status === 'open' && 'bg-green-600',
          status === 'connecting' && 'bg-amber-500',
          status === 'reconnecting' && 'animate-pulse bg-red-600',
        )}
      />
      <span>{LIVE_TEXT[status]}</span>
    </span>
  );
}

async function defaultLogout() {
  try {
    await api.post('/auth/logout', {});
  } finally {
    // Full page load on purpose: nothing from the signed-out session stays in memory.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/login');
  }
}

export interface AppLayoutProps {
  user: Pick<SessionUser, 'name' | 'role'>;
  children: ReactNode;
  /** Status of the page's event stream; omit when the page is not live. */
  liveStatus?: StreamStatus;
  /** Page title shown in the header. */
  title?: string;
  onLogout?: () => Promise<void> | void;
}

/** Staff layout: header with app name, user name and role, live status and logout. */
export function AppLayout({
  user,
  children,
  liveStatus,
  title = 'Visitor Registry',
  onLogout = defaultLogout,
}: AppLayoutProps) {
  const [leaving, setLeaving] = useState(false);
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center gap-4 border-b border-slate-200 bg-white px-4 py-2">
        <p className="text-lg font-semibold">{title}</p>
        {liveStatus && <LiveDot status={liveStatus} />}
        <div className="ml-auto flex items-center gap-3">
          <p className="text-right leading-tight">
            <span className="block font-medium">{user.name}</span>
            <span className="block text-sm text-slate-600">{ROLE_LABELS[user.role] ?? user.role}</span>
          </p>
          <Button
            variant="secondary"
            disabled={leaving}
            onClick={async () => {
              setLeaving(true);
              try {
                await onLogout();
              } finally {
                setLeaving(false);
              }
            }}
          >
            {leaving ? 'Signing out…' : 'Sign out'}
          </Button>
        </div>
      </header>
      <main className="flex-1 p-4">{children}</main>
    </div>
  );
}

/** Full-screen layout for the kiosk tablet: no header, large type, high contrast. */
export function KioskLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-white p-6 text-2xl text-slate-950">
      {children}
    </main>
  );
}
