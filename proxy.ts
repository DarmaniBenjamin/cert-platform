import { NextResponse, type NextRequest } from "next/server";
import { clientAddress, isSameOrigin } from "@/lib/request-security";

/**
 * Runs before matching requests:
 *  - Every API write (POST, PUT, PATCH, DELETE) must come from this site, so
 *    another website can't use a signed-in visitor's cookies (CSRF).
 *  - Every API is rate limited per visitor, so a script can't hammer the server.
 *  - The admin area is hidden: without an admin session cookie, admin pages and
 *    admin APIs answer "not found" instead of pointing to the sign-in page. Admins
 *    sign in at /admin-login. The real check (a valid, unexpired session in the
 *    database) happens in every admin page and API handler via lib/admin-auth.ts.
 */
const ADMIN_COOKIE = "certpath_admin_session";
const STUDENT_COOKIE = "certpath_student_session";
const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

/*
 * API rate limit, per minute: 300 requests for each signed-in account (its session cookie)
 * and 300 for each IP address when signed out. Normal use stays far below it (a lab saves about
 * once a second while you type). A classroom sharing one internet connection isn't blocked
 * because signed-in students are counted separately, but one address still can't go over 1500
 * a minute, so inventing fake session cookies doesn't get around the limit.
 * Kept in memory, per server process.
 */
const API_WINDOW_MS = 60 * 1000;
const PER_ACCOUNT = 300;
const PER_ADDRESS_SIGNED_OUT = 300;
const PER_ADDRESS_MAX = 1500;
const apiHits = new Map<string, { count: number; until: number }>();

/** Count one request against `key` and return the count in the current minute. */
function count(key: string, now: number) {
  const entry = apiHits.get(key);
  if (!entry || entry.until <= now) {
    apiHits.set(key, { count: 1, until: now + API_WINDOW_MS });
    return 1;
  }
  return ++entry.count;
}

function apiRateLimited(request: NextRequest) {
  const now = Date.now();
  if (apiHits.size > 10000) for (const [key, entry] of apiHits) if (entry.until <= now) apiHits.delete(key);
  const session = request.cookies.get(STUDENT_COOKIE)?.value ?? request.cookies.get(ADMIN_COOKIE)?.value;
  const perAddress = count(`ip:${clientAddress(request.headers)}`, now);
  if (!session) return perAddress > PER_ADDRESS_SIGNED_OUT;
  // The cookie value is long and random; its first 24 characters are enough to tell accounts apart.
  return perAddress > PER_ADDRESS_MAX || count(`s:${session.slice(0, 24)}`, now) > PER_ACCOUNT;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");

  if (isApi && !SAFE_METHODS.includes(request.method) && !isSameOrigin(request.headers)) {
    return NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 });
  }

  // Stripe's webhook calls come from Stripe's servers and are checked by signature instead.
  if (isApi && pathname !== "/api/stripe/webhook" && apiRateLimited(request)) {
    return NextResponse.json({ error: "Too many requests. Wait a minute and try again." }, { status: 429, headers: { "Retry-After": "60" } });
  }

  const isAdminArea = pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/api/admin/");
  if (isAdminArea && !request.cookies.get(ADMIN_COOKIE)?.value) {
    if (isApi) return NextResponse.json({ error: "Not found." }, { status: 404 });
    // Shows the site's normal "page not found" page, with a 404 status.
    return NextResponse.rewrite(new URL("/not-found-admin", request.url));
  }

  return NextResponse.next();
}

export const config = {
  // Course file uploads (up to 50 MB) skip the proxy, whose body limit is 10 MB; that route checks the admin session and origin itself.
  matcher: ["/admin", "/admin/:path*", "/api/((?!admin/import/bundle).*)"],
};
