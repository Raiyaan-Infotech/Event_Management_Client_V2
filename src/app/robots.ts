import type { MetadataRoute } from "next";

/**
 * Search engines have nothing to find here: the portal is behind a sign-in and
 * invitations are private links. /e/ stays readable, because the link previews of
 * chat apps follow this file too and because "noindex" (e/[token]/page.tsx) only
 * works on a page that may be read.
 */
export default function robots(): MetadataRoute.Robots {
    return { rules: { userAgent: "*", allow: "/e/", disallow: "/" } };
}
