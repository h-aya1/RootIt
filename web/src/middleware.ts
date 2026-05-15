import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Next.js Edge middleware runs before any page renders.
// We use it to redirect unauthenticated users away from dashboard routes
// and authenticated users away from auth pages.
//
// We can't access localStorage here (Edge runtime), so we use a cookie
// that the web app sets on login. The cookie is httpOnly=false so the
// client can set it — we only use it as a presence signal, not for
// security. Real auth verification happens at the API level.

const DASHBOARD_ROUTES = ["/dashboard", "/history", "/diagnosis", "/settings", "/onboarding"];
const AUTH_ROUTES = ["/login", "/signup"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = request.cookies.has("rootit_session");

  // Redirect unauthenticated users trying to access protected pages
  const isDashboard = DASHBOARD_ROUTES.some((r) => pathname.startsWith(r));
  if (isDashboard && !hasSession) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // Redirect logged-in users away from auth pages
  const isAuth = AUTH_ROUTES.some((r) => pathname.startsWith(r));
  if (isAuth && hasSession) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/history/:path*",
    "/diagnosis/:path*",
    "/settings/:path*",
    "/onboarding/:path*",
    "/login",
    "/signup",
  ],
};
