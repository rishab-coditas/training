import { NextResponse, type NextRequest } from 'next/server';

// Next 16 "proxy" (formerly middleware). It lives in src/ because the app directory is src/app.
// It only checks that the session cookie exists; Express validates it on every /api call,
// and an expired cookie gets a 401 there, which the API client turns into a redirect to /login.
const SESSION_COOKIE = 'vr_session';

export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except the login page, the API (Express answers 401 itself), Next internals and
  // any path with a file extension (static assets such as /favicon.ico).
  matcher: ['/((?!login(?:/|$)|api(?:/|$)|_next/|.*\\.[^/]+$).*)'],
};
