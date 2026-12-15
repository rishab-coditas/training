'use client';

import { useId, useState, type FormEvent } from 'react';
import { ROLES, type Role } from '@vr/shared';
import type { AdminUser, NewUserInput, UserPatch } from '../types';

export interface UsersApi {
  create: (input: NewUserInput) => Promise<unknown>;
  update: (id: string, patch: UserPatch) => Promise<unknown>;
}

export interface UsersTableProps {
  users: AdminUser[];
  currentUserId: string;
  api: UsersApi;
  /** Called after any successful change so the page can reload the list. */
  onChanged?: () => void;
}

const message = (err: unknown, fallback: string) =>
  err && typeof err === 'object' && 'message' in err && typeof err.message === 'string' && err.message
    ? err.message
    : fallback;

type RowEdit = { id: string; mode: 'role' | 'password' } | null;

export function UsersTable({ users, currentUserId, api, onChanged }: UsersTableProps) {
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState<RowEdit>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const run = async (action: () => Promise<unknown>, done: string) => {
    setError(null);
    setStatus(null);
    try {
      await action();
      setStatus(done);
      setEdit(null);
      onChanged?.();
      return true;
    } catch (err) {
      setError(message(err, 'Could not save the change'));
      return false;
    }
  };

  const button = 'rounded border border-slate-300 px-2 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <section className="flex flex-col gap-4">
      <div className="flex justify-end">
        {!adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white"
          >
            Add user
          </button>
        )}
      </div>

      {adding && (
        <CreateUserForm
          onCancel={() => setAdding(false)}
          onCreate={async (input) => {
            const ok = await run(() => api.create(input), `Created ${input.name}.`);
            if (ok) setAdding(false);
          }}
        />
      )}

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {status && (
        <p role="status" className="text-sm text-green-700">
          {status}
        </p>
      )}

      <table className="w-full rounded-lg bg-white text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200">
            <th className="p-2">Name</th>
            <th className="p-2">Email</th>
            <th className="p-2">Role</th>
            <th className="p-2">Active</th>
            <th className="p-2">Actions</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => {
            const self = u.id === currentUserId;
            return (
              <tr key={u.id} className="border-b border-slate-100 align-top">
                <td className="p-2 font-medium">{u.name}</td>
                <td className="p-2">{u.email}</td>
                <td className="p-2">
                  {edit?.id === u.id && edit.mode === 'role' ? (
                    <RoleEditor
                      current={u.role}
                      onCancel={() => setEdit(null)}
                      onSave={(role) => run(() => api.update(u.id, { role }), `${u.name} is now ${role}.`)}
                    />
                  ) : (
                    u.role
                  )}
                </td>
                <td className="p-2">{u.active ? 'Yes' : 'No'}</td>
                <td className="p-2">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setEdit({ id: u.id, mode: 'role' })}
                      disabled={self}
                      title={self ? "You can't change your own role" : undefined}
                      className={button}
                    >
                      Change role
                    </button>
                    {u.active ? (
                      <button
                        type="button"
                        disabled={self}
                        title={self ? "You can't deactivate your own account" : undefined}
                        onClick={() => run(() => api.update(u.id, { active: false }), `${u.name} deactivated.`)}
                        className={button}
                      >
                        Deactivate
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => run(() => api.update(u.id, { active: true }), `${u.name} reactivated.`)}
                        className={button}
                      >
                        Reactivate
                      </button>
                    )}
                    <button type="button" onClick={() => setEdit({ id: u.id, mode: 'password' })} className={button}>
                      Reset password
                    </button>
                  </div>
                  {edit?.id === u.id && edit.mode === 'password' && (
                    <PasswordReset
                      onCancel={() => setEdit(null)}
                      onSave={(password) =>
                        run(
                          () => api.update(u.id, { password }),
                          `Password reset for ${u.name}. Share it with them in person.`,
                        )
                      }
                    />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function CreateUserForm({
  onCreate,
  onCancel,
}: {
  onCreate: (input: NewUserInput) => Promise<void>;
  onCancel: () => void;
}) {
  const id = useId();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('RECEPTION');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const complete = name.trim() && email.trim() && password;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!complete) return;
    setBusy(true);
    try {
      await onCreate({ name: name.trim(), email: email.trim(), role, password });
    } finally {
      setBusy(false);
    }
  };

  const input = 'rounded border border-slate-300 px-2 py-1';

  return (
    <form onSubmit={onSubmit} className="grid gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2">
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-name`} className="text-sm font-medium">
          Name
        </label>
        <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} className={input} required />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-email`} className="text-sm font-medium">
          Email
        </label>
        <input
          id={`${id}-email`}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={input}
          required
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-role`} className="text-sm font-medium">
          Role
        </label>
        <select id={`${id}-role`} value={role} onChange={(e) => setRole(e.target.value as Role)} className={input}>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-password`} className="text-sm font-medium">
          Temporary password
        </label>
        <input
          id={`${id}-password`}
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={input}
          required
        />
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <button
          type="submit"
          disabled={!complete || busy}
          className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          Create user
        </button>
        <button type="button" onClick={onCancel} className="rounded px-4 py-2 text-sm text-slate-600 underline">
          Cancel
        </button>
      </div>
    </form>
  );
}

function RoleEditor({
  current,
  onSave,
  onCancel,
}: {
  current: string;
  onSave: (role: Role) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [role, setRole] = useState(current as Role);
  return (
    <div className="flex flex-wrap items-center gap-1">
      <label htmlFor={id} className="sr-only">
        New role
      </label>
      <select
        id={id}
        value={role}
        onChange={(e) => setRole(e.target.value as Role)}
        className="rounded border border-slate-300 px-1 py-0.5 text-xs"
      >
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={role === current}
        onClick={() => onSave(role)}
        className="rounded bg-slate-900 px-2 py-0.5 text-xs text-white disabled:opacity-50"
      >
        Apply
      </button>
      <button type="button" onClick={onCancel} className="text-xs underline">
        Cancel
      </button>
    </div>
  );
}

function PasswordReset({ onSave, onCancel }: { onSave: (password: string) => void; onCancel: () => void }) {
  const id = useId();
  const [password, setPassword] = useState('');
  return (
    <div className="mt-2 flex flex-wrap items-end gap-2">
      <div className="flex flex-col">
        <label htmlFor={id} className="text-xs">
          New temporary password
        </label>
        <input
          id={id}
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="rounded border border-slate-300 px-2 py-1 text-xs"
        />
      </div>
      <button
        type="button"
        disabled={!password}
        onClick={() => onSave(password)}
        className="rounded bg-slate-900 px-2 py-1 text-xs text-white disabled:opacity-50"
      >
        Set password
      </button>
      <button type="button" onClick={onCancel} className="text-xs underline">
        Cancel
      </button>
    </div>
  );
}
