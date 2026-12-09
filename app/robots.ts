import type { MetadataRoute } from "next";

/**
 * robots.txt: search engines may index the public site, but not the API or signed-in pages.
 * The admin area isn't listed on purpose: naming it here would point people to it. Its pages
 * answer "not found" to visitors and the sign-in page tells search engines not to index it.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/dashboard/"] },
  };
}
