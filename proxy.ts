import { NextResponse, type NextRequest } from "next/server";

/**
 * First line of defence for the admin area: requests without an admin session
 * cookie never reach admin pages or admin APIs, and admin API writes must come
 * from this site. The real check (a valid, unexpired session in the database)
 * happens in every admin page and API handler via lib/admin-auth.ts.
 */
const ADMIN_COOKIE = "certpath_admin_session";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname.startsWith("/api/admin");
  const hasSession = !!request.cookies.get(ADMIN_COOKIE)?.value;

  if (!hasSession) {
    if (isApi) return NextResponse.json({ error: "Admin sign-in required." }, { status: 401 });
    const login = new URL("/admin-login", request.url);
    login.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(login);
  }

  if (isApi && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const origin = request.headers.get("origin");
    if (origin && new URL(origin).host !== request.nextUrl.host) {
      return NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 });
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin", "/admin/:path*", "/api/admin/:path*"],
};
