'use client';

import { createApiClient } from '@/modules/shell/api-client';
import { LoginForm, type LoginCredentials } from '@/modules/shell/components/LoginForm';
import { homeFor, type SessionUser } from '@/modules/shell/roles';

// No onUnauthorized here: a wrong password is a 401 and must show its message, not reload the page.
const loginApi = createApiClient({ baseUrl: '/api' });

const login = (credentials: LoginCredentials) => loginApi.post<{ user: SessionUser }>('/auth/login', credentials);

export function LoginScreen() {
  return (
    <LoginForm
      login={login}
      onSuccess={(user) => {
        // Full page load so the server components see the new session cookie.
        window.location.assign(homeFor(user.role));
      }}
    />
  );
}
