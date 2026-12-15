// The one way the browser talks to Express. Everything goes to `/api` on the same origin,
// so the httpOnly `vr_session` cookie travels with every request (credentials: 'include').

export interface ApiErrorInit {
  status: number;
  code: string;
  message: string;
  fields?: string[];
}

/** A failed API call. `message` is safe to show to staff (see docs/architecture/ARCHITECTURE.md "HTTP error contract"). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: string[];

  constructor({ status, code, message, fields }: ApiErrorInit) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    if (fields) this.fields = fields;
  }
}

export interface ApiClientOptions {
  /** Prefix for every path, e.g. `/api`. */
  baseUrl?: string;
  /** Injected for tests; defaults to the global `fetch`. */
  fetchImpl?: (input: string, init?: RequestInit) => Promise<Response>;
  /** Called once per 401 response (the default client sends the browser to `/login`). */
  onUnauthorized?: () => void;
}

export interface ApiClient {
  get<T = unknown>(path: string): Promise<T>;
  post<T = unknown>(path: string, body?: unknown): Promise<T>;
  patch<T = unknown>(path: string, body?: unknown): Promise<T>;
  /** Multipart upload; the browser sets the boundary header itself. */
  upload<T = unknown>(path: string, form: FormData): Promise<T>;
}

const NETWORK_MESSAGE = 'Cannot reach the server. Check the network connection.';

async function readJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function toApiError(status: number, body: unknown): ApiError {
  const error = (body as { error?: Partial<ApiErrorInit> } | null)?.error;
  if (error && typeof error.code === 'string') {
    return new ApiError({
      status,
      code: error.code,
      message: typeof error.message === 'string' ? error.message : 'Request failed',
      fields: Array.isArray(error.fields) ? error.fields : undefined,
    });
  }
  return new ApiError({ status, code: status >= 500 ? 'INTERNAL' : `HTTP_${status}`, message: 'Request failed' });
}

export function createApiClient({ baseUrl = '', fetchImpl, onUnauthorized }: ApiClientOptions = {}): ApiClient {
  const doFetch = fetchImpl ?? ((input: string, init?: RequestInit) => fetch(input, init));

  async function request<T>(method: string, path: string, body?: unknown, form?: FormData): Promise<T> {
    const init: RequestInit = { method, credentials: 'include', headers: { Accept: 'application/json' } };
    if (form) {
      init.body = form;
    } else {
      init.headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
      if (body !== undefined) init.body = JSON.stringify(body);
    }

    let res: Response;
    try {
      res = await doFetch(`${baseUrl}${path}`, init);
    } catch {
      throw new ApiError({ status: 0, code: 'NETWORK', message: NETWORK_MESSAGE });
    }

    if (res.status === 204) return null as T;
    const parsed = await readJson(res);
    if (res.ok) return parsed as T;

    if (res.status === 401) onUnauthorized?.();
    throw toApiError(res.status, parsed);
  }

  return {
    get: (path) => request('GET', path),
    post: (path, body) => request('POST', path, body),
    patch: (path, body) => request('PATCH', path, body),
    upload: (path, form) => request('POST', path, undefined, form),
  };
}

/** Default browser client: a 401 (expired or missing session) sends the user to the login page. */
export const api: ApiClient = createApiClient({
  baseUrl: '/api',
  onUnauthorized: () => {
    // A full page load (not router.push) drops all in-memory data from the expired session.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (typeof window !== 'undefined') window.location.assign('/login');
  },
});
