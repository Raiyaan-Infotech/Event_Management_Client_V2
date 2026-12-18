import type { NextConfig } from "next";

// No `images.remotePatterns`: nothing uses next/image with a remote picture.
// (The template's sample hosts — pravatar, clearbit, ui-avatars, google
// favicons, unsplash — were only used by its unused demo sections, removed
// 2026-12-18.) API pictures are plain <img>, which this setting does not touch.
const nextConfig: NextConfig = {};

export default nextConfig;
