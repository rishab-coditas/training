import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ROLES } from '@vr/shared';
import { Button } from '@/components/ui/Button';
import { resolveHome } from './home';

const redirect = vi.fn();
vi.mock('next/navigation', () => ({ redirect: (p: string) => redirect(p) }));
const getSession = vi.fn();
vi.mock('@/modules/shell/session', () => ({ getSession: () => getSession() }));

describe('client toolchain', () => {
  it('renders a React component in jsdom with jest-dom matchers', () => {
    render(<Button disabled>Sign in</Button>);
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled();
  });

  it('resolves the shared workspace package', () => {
    expect(ROLES).toContain('RECEPTION');
  });
});

describe('home page', () => {
  it('sends a signed-in user to their role home and everyone else to /login', () => {
    expect(resolveHome({ role: 'RECEPTION' })).toBe('/reception');
    expect(resolveHome({ role: 'KIOSK' })).toBe('/kiosk');
    expect(resolveHome(null)).toBe('/login');
  });

  it('redirects from / using the session', async () => {
    const { default: HomePage } = await import('./page');
    getSession.mockResolvedValueOnce({ id: 'u1', name: 'Riya', role: 'TA' });
    await HomePage();
    expect(redirect).toHaveBeenLastCalledWith('/ta');
    getSession.mockResolvedValueOnce(null);
    await HomePage();
    expect(redirect).toHaveBeenLastCalledWith('/login');
  });
});
