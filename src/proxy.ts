import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
  const session = request.cookies.get('mailflow_session');
  const { pathname } = request.nextUrl;

  // Define public paths that don't require authentication
  const isAuthRoute = pathname.startsWith('/api/auth');
  const isWebhookRoute = pathname.startsWith('/api/webhooks');
  const isLoginPath = pathname === '/login';
  const isLandingPage = pathname === '/';

  // Let Next.js internals, static files, favicon, API auth and webhook routes pass through
  if (
    pathname.startsWith('/_next') ||
    pathname.includes('.') ||
    isAuthRoute ||
    isWebhookRoute
  ) {
    return NextResponse.next();
  }

  // Landing page is always accessible to everyone
  if (isLandingPage) {
    return NextResponse.next();
  }

  // Redirect to /login if not authenticated and trying to access protected routes
  if (!session?.value && !isLoginPath) {
    const loginUrl = new URL('/login', request.url);
    return NextResponse.redirect(loginUrl);
  }

  // Redirect logged-in users visiting /login to /inbox
  if (session?.value && isLoginPath) {
    const inboxUrl = new URL('/inbox', request.url);
    return NextResponse.redirect(inboxUrl);
  }

  return NextResponse.next();
}

// Config to specify matching paths
export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
