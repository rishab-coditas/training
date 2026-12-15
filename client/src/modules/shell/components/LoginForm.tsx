'use client';

import { useCallback, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import type { SessionUser } from '../roles';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface LoginFormProps<U = SessionUser> {
  /** Calls `POST /api/auth/login`; resolves to `{ user }` or throws an ApiError. */
  login: (credentials: LoginCredentials) => Promise<{ user: U }>;
  onSuccess: (user: U) => void;
}

const FALLBACK_ERROR = 'Could not sign in. Please try again.';

function errorMessage(err: unknown): string {
  const e = err as { status?: number; message?: unknown } | null;
  if (e?.status === 0) return 'Cannot reach the server. Check the network connection.';
  return typeof e?.message === 'string' && e.message ? e.message : FALLBACK_ERROR;
}

export function LoginForm<U = SessionUser>({ login, onSuccess }: LoginFormProps<U>) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failures, setFailures] = useState(0);
  // Stable callback ref: runs once per mounted alert (keyed per failure), not on every render.
  const focusOnMount = useCallback((el: HTMLDivElement | null) => el?.focus(), []);

  const canSubmit = email.trim() !== '' && password !== '' && !pending;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setPending(true);
    setError(null);
    try {
      const { user } = await login({ email: email.trim(), password });
      onSuccess(user);
    } catch (err) {
      setError(errorMessage(err));
      setFailures((n) => n + 1);
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4" aria-busy={pending}>
      {error && (
        // Focus moves to the error on each failed submit, so keyboard and screen-reader users get it at once.
        <Alert key={failures} tone="error" ref={focusOnMount} tabIndex={-1}>
          {error}
        </Alert>
      )}
      <Input
        label="Email"
        type="email"
        name="email"
        autoComplete="username"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        disabled={pending}
      />
      <Input
        label="Password"
        type="password"
        name="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        disabled={pending}
      />
      <Button type="submit" size="lg" disabled={!canSubmit}>
        {pending ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  );
}
