import { NextResponse, type NextRequest } from "next/server";
import { isSameOrigin } from "@/lib/request-security";

/**
 * Runs before matching requests:
 *  - Every API write (POST, PUT, PATCH, DELETE) must come from this site, so
 *    another website can't use a signed-in visitor's cookies (CSRF).
 *  - Requests without an admin session cookie never reach admin pages or admin
 *    APIs. The real check (a valid, unexpired session in the database) happens
 *    in every admin page and API handler via lib/admin-auth.ts.
 */
const ADMIN_COOKIE = "certpath_admin_session";
const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");

  if (isApi && !SAFE_METHODS.includes(request.method) && !isSameOrigin(request.headers)) {
    return NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 });
  }

  const isAdminArea = pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/api/admin/");
  if (isAdminArea && !request.cookies.get(ADMIN_COOKIE)?.value) {
    if (isApi) return NextResponse.json({ error: "Admin sign-in required." }, { status: 401 });
    const login = new URL("/admin-login", request.url);
    login.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(login);
  }

  return NextResponse.next();
}

export const config = {
  // Course file uploads (up to 50 MB) skip the proxy, whose body limit is 10 MB; that route checks the admin session and origin itself.
  matcher: ["/admin", "/admin/:path*", "/api/((?!admin/import/bundle).*)"],
};
