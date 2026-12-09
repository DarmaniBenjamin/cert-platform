/**
 * Small request helpers shared by proxy.ts and the API routes. No server-only
 * imports, so the proxy can use them too.
 */

/** The host the browser used, also behind a reverse proxy (nginx, Caddy, a host's load balancer). */
export function requestHost(headers: Headers) {
  return headers.get("x-forwarded-host")?.split(",")[0].trim() || headers.get("host") || "";
}

/** The public address from APP_URL (for example https://passpath.org), if it is set. */
function appHost() {
  try {
    return process.env.APP_URL ? new URL(process.env.APP_URL).host : null;
  } catch {
    return null;
  }
}

/**
 * True unless the request clearly comes from another website. Browsers send
 * Origin (and Sec-Fetch-Site) on every POST, PUT, PATCH and DELETE, so a form
 * or script on another site can't make a signed-in user's browser change data
 * here. Tools such as curl send neither header and are allowed; they have no
 * session cookie unless one is given to them.
 */
export function isSameOrigin(headers: Headers) {
  if (headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = headers.get("origin");
  if (!origin) return true;
  if (origin === "null") return false;
  try {
    const host = new URL(origin).host;
    return host === requestHost(headers) || host === appHost();
  } catch {
    return false;
  }
}

/** Whether the browser reached the site over HTTPS (directly or through a proxy that says so). */
export function isHttps(request: Request) {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0].trim();
  return (forwarded ?? new URL(request.url).protocol.replace(":", "")) === "https";
}

/**
 * The visitor's IP address, for rate limits and sign-in throttling.
 *
 * nginx (deploy/linode-setup.sh) adds the real address to the END of X-Forwarded-For
 * ($proxy_add_x_forwarded_for). Anything before it was sent by the visitor and can be made up,
 * so reading the first entry let anyone dodge every per-address limit by sending a fake
 * X-Forwarded-For with each request. The last entry is the one our own proxy wrote.
 */
export function clientAddress(headers: Headers) {
  const forwarded = headers.get("x-forwarded-for")?.split(",").map((part) => part.trim()).filter(Boolean);
  return forwarded?.[forwarded.length - 1] || headers.get("x-real-ip")?.trim() || "local";
}
