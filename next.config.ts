import type { NextConfig } from "next";

// No `images.remotePatterns`: nothing uses next/image with a remote picture.
// (The template's sample hosts — pravatar, clearbit, ui-avatars, google
// favicons, unsplash — were only used by its unused demo sections, removed
// 2026-12-18.) API pictures are plain <img>, which this setting does not touch.
/**
 * Security headers on every page (2026-12-18, AI-CHECKLIST #8). Vercel adds only
 * HSTS by itself. These stop the site being shown inside another site's frame
 * (clickjacking: a hidden admin page under a fake button), stop browsers guessing
 * a file's type, and keep full URLs out of the Referer sent to other sites.
 * Framing by this same site stays allowed (previews, srcdoc editors).
 */
const SECURITY_HEADERS = [
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The template's sample page: kept in the code as an example, not part of the portal.
  async redirects() {
    return [{ source: '/dashboard/event-categories', destination: '/dashboard', permanent: false }];
  },
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;
