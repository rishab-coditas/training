'use client';

import type { CreateUserBody, UpdateUserBody } from '@vr/shared';
import { api } from '@/modules/shell/api-client';
import { AppLayout } from '@/modules/shell/components/AppLayout';
import type { SessionUser } from '@/modules/shell/roles';
import { AdminNav } from '@/modules/admin/components/AdminNav';
import { UsersTable, type UsersApi } from '@/modules/admin/components/UsersTable';
import { asList, useRemote } from '@/modules/admin/hooks/useRemote';
import type { AdminUser } from '@/modules/admin/types';

const usersApi: UsersApi = {
  create: (input) => api.post('/auth/users', input satisfies CreateUserBody),
  update: (id, patch) => api.patch(`/auth/users/${encodeURIComponent(id)}`, patch satisfies UpdateUserBody),
};

export function UsersApp({ user }: { user: SessionUser }) {
  // GET /api/auth/users returns { users }.
  const users = useRemote(async () => asList<AdminUser>(await api.get('/auth/users'), 'users'));

  return (
    <AppLayout user={user} title="Visitor Registry · Admin">
      <AdminNav current="/admin/users" />
      <div className="max-w-5xl">
        <h1 className="mb-4 text-xl font-semibold">Users and roles</h1>
        {users.error && (
          <p role="alert" className="mb-3 text-sm text-red-700">
            {users.error}
          </p>
        )}
        <UsersTable
          users={users.data ?? []}
          currentUserId={user.id}
          api={usersApi}
          onChanged={() => void users.reload()}
        />
      </div>
    </AppLayout>
  );
}
