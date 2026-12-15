import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderHook } from '@testing-library/react';
import { createApiClient, ApiError } from '../api-client';
import { homeFor } from '../session';
import { LoginForm } from '../components/LoginForm';
import { RequireRole } from '../components/RequireRole';
import { useEventStream } from '../hooks/useEventStream';

const redirect = vi.fn();
vi.mock('next/navigation', () => ({ redirect: (p: string) => redirect(p) }));

afterEach(() => {
  cleanup();
  redirect.mockReset();
});

const jsonResponse = (status: number, body: unknown) =>
  new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('R1 api client', () => {
  it('sends credentials and returns JSON', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, { ok: 1 }));
    const api = createApiClient({ baseUrl: '/api', fetchImpl, onUnauthorized: vi.fn() });
    expect(await api.get('/visits/queue')).toEqual({ ok: 1 });
    expect(fetchImpl).toHaveBeenCalledWith('/api/visits/queue', expect.objectContaining({ credentials: 'include' }));
  });

  it('returns null for 204', async () => {
    const api = createApiClient({
      baseUrl: '/api',
      fetchImpl: vi.fn(async () => new Response(null, { status: 204 })),
      onUnauthorized: vi.fn(),
    });
    expect(await api.post('/auth/logout', {})).toBeNull();
  });

  it('turns an error body into ApiError with field errors', async () => {
    const body = { error: { code: 'VALIDATION', message: 'Invalid settings', fields: ['showUpRate'] } };
    const api = createApiClient({
      baseUrl: '/api',
      fetchImpl: vi.fn(async () => jsonResponse(422, body)),
      onUnauthorized: vi.fn(),
    });
    const err = await api.patch('/settings', { showUpRate: 2 }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 422, code: 'VALIDATION', fields: ['showUpRate'] });
  });

  it('calls onUnauthorized on 401', async () => {
    const onUnauthorized = vi.fn();
    const api = createApiClient({
      baseUrl: '/api',
      fetchImpl: vi.fn(async () => jsonResponse(401, { error: { code: 'UNAUTHENTICATED', message: 'x' } })),
      onUnauthorized,
    });
    await api.get('/auth/me').catch(() => undefined);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('maps a network failure to status 0', async () => {
    const api = createApiClient({
      baseUrl: '/api',
      fetchImpl: vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
      onUnauthorized: vi.fn(),
    });
    expect(await api.get('/x').catch((e) => e)).toMatchObject({ status: 0, code: 'NETWORK' });
  });
});

describe('R2 homeFor', () => {
  it.each([
    ['KIOSK', '/kiosk'],
    ['RECEPTION', '/reception'],
    ['TA', '/ta'],
    ['INTERVIEWER', '/ta/rounds'],
    ['ADMIN', '/admin'],
  ] as const)('%s → %s', (role, path) => expect(homeFor(role)).toBe(path));
});

describe('R3 LoginForm', () => {
  it('stays disabled until both fields are filled', async () => {
    render(<LoginForm login={vi.fn()} onSuccess={vi.fn()} />);
    const button = screen.getByRole('button', { name: /sign in/i });
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/email/i), 'riya@example.com');
    await userEvent.type(screen.getByLabelText(/password/i), 'pw');
    expect(button).toBeEnabled();
  });

  it('shows the server message on failure', async () => {
    const login = vi.fn(async () => {
      throw new ApiError({ status: 423, code: 'LOCKED', message: 'Account locked, try again in 15 minutes' });
    });
    render(<LoginForm login={login} onSuccess={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(/email/i), 'riya@example.com');
    await userEvent.type(screen.getByLabelText(/password/i), 'pw');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Account locked');
  });

  it('calls onSuccess with the user', async () => {
    const user = { id: 'u1', name: 'Riya', role: 'RECEPTION' };
    const onSuccess = vi.fn();
    render(<LoginForm login={vi.fn(async () => ({ user }))} onSuccess={onSuccess} />);
    await userEvent.type(screen.getByLabelText(/email/i), 'riya@example.com');
    await userEvent.type(screen.getByLabelText(/password/i), 'pw');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(onSuccess).toHaveBeenCalledWith(user);
  });
});

describe('R4 RequireRole', () => {
  it('redirects to /login without a session', () => {
    render(
      <RequireRole roles={['RECEPTION']} session={null}>
        <p>secret</p>
      </RequireRole>,
    );
    expect(redirect).toHaveBeenCalledWith('/login');
  });

  it('blocks a role that is not allowed', () => {
    render(
      <RequireRole roles={['RECEPTION']} session={{ id: 'k', name: 'Kiosk', role: 'KIOSK' }}>
        <p>secret</p>
      </RequireRole>,
    );
    expect(screen.queryByText('secret')).toBeNull();
    expect(screen.getByText(/don't have access/i)).toBeInTheDocument();
  });

  it('lets ADMIN through anywhere', () => {
    render(
      <RequireRole roles={['TA']} session={{ id: 'a', name: 'Admin', role: 'ADMIN' }}>
        <p>secret</p>
      </RequireRole>,
    );
    expect(screen.getByText('secret')).toBeInTheDocument();
  });
});

describe('R5 useEventStream', () => {
  class FakeEventSource {
    static last: FakeEventSource;
    listeners: Record<string, (e: any) => void> = {};
    closed = false;
    constructor(
      public url: string,
      public init?: unknown,
    ) {
      FakeEventSource.last = this;
    }
    addEventListener(type: string, fn: (e: any) => void) {
      this.listeners[type] = fn;
    }
    close() {
      this.closed = true;
    }
    emit(type: string, data?: unknown) {
      this.listeners[type]?.({ type, data: data === undefined ? undefined : JSON.stringify(data) });
    }
  }

  it('dispatches typed events, tracks status and closes on unmount', () => {
    vi.stubGlobal('EventSource', FakeEventSource);
    const onPool = vi.fn();
    const { result, unmount } = renderHook(() =>
      useEventStream('/api/notifications/stream', { POOL_STATE_CHANGED: onPool }),
    );
    expect(result.current.status).toBe('connecting');
    act(() => FakeEventSource.last.emit('open'));
    expect(result.current.status).toBe('open');
    act(() => FakeEventSource.last.emit('POOL_STATE_CHANGED', { freeForOthers: 3 }));
    expect(onPool).toHaveBeenCalledWith({ freeForOthers: 3 });
    act(() => FakeEventSource.last.emit('error'));
    expect(result.current.status).toBe('reconnecting');
    unmount();
    expect(FakeEventSource.last.closed).toBe(true);
    vi.unstubAllGlobals();
  });
});
