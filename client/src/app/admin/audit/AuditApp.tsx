'use client';

import { api } from '@/modules/shell/api-client';
import { AppLayout } from '@/modules/shell/components/AppLayout';
import type { SessionUser } from '@/modules/shell/roles';
import { AdminNav } from '@/modules/admin/components/AdminNav';
import { AuditLogViewer } from '@/modules/admin/components/AuditLogViewer';
import type { AuditFilters, AuditPage } from '@/modules/admin/types';

async function query(filters: AuditFilters): Promise<AuditPage> {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) if (v !== undefined && v !== '') params.set(k, String(v));
  const res = (await api.get(`/audit?${params.toString()}`)) as Partial<AuditPage> | null;
  return { items: res?.items ?? [], total: res?.total ?? 0 };
}

export function AuditApp({ user }: { user: SessionUser }) {
  return (
    <AppLayout user={user} title="Visitor Registry · Admin">
      <AdminNav current="/admin/audit" />
      <div className="max-w-6xl">
        <h1 className="mb-4 text-xl font-semibold">Audit log</h1>
        <p className="mb-3 text-sm text-slate-600">
          Newest first. Personal data in details is already masked by the server.
        </p>
        <AuditLogViewer query={query} />
      </div>
    </AppLayout>
  );
}
