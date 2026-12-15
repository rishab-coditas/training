// Works in server and client components: no hooks, no 'use client'.
import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { hasRole, homeFor, type Role, type SessionUser } from '../roles';

export interface RequireRoleProps {
  /** Roles allowed on this page. ADMIN is always allowed. */
  roles: readonly Role[];
  session: SessionUser | null;
  children: ReactNode;
}

export function RequireRole({ roles, session, children }: RequireRoleProps) {
  if (!session) {
    redirect('/login');
    return null;
  }
  if (!hasRole(session, roles)) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-3 p-8">
        <h1 className="text-2xl font-semibold">You don&apos;t have access to this page</h1>
        <p className="text-slate-600">
          Signed in as {session.name}.{' '}
          <a className="text-blue-700 underline" href={homeFor(session.role)}>
            Go to your home page
          </a>
        </p>
      </main>
    );
  }
  return <>{children}</>;
}
