/**
 * The invitation page (/e/<token>) and the Android app.
 *
 * A tap in WhatsApp opens the app straight away when it is installed (App Link, verified by
 * public/.well-known/assetlinks.json). That does not work in every browser, and never for a
 * link on this same site, so the page has its own button.
 */

/** The app the button opens. Set only for a test app, e.g. com.eventinvite.app.v2.local. */
const APP_ID = process.env.NEXT_PUBLIC_ANDROID_APP_ID || "com.eventinvite.app.v2";

/**
 * Empty until the app is on Google Play; "Install the app" is shown only when this is set, e.g.
 * https://play.google.com/store/apps/details?id=com.eventinvite.app.v2
 */
export const PLAY_STORE_URL = process.env.NEXT_PUBLIC_PLAY_STORE_URL || "";

/** The address the app takes, on every server: it opens nothing else. */
const LINK_HOST = "client.eventinvit.in";

export type Device = "android" | "iphone" | "computer";

/** An iPad says it is a Mac, so it counts as a computer and gets the QR code. */
export const deviceOf = (userAgent: string | null): Device =>
    /android/i.test(userAgent ?? "") ? "android" : /iphone|ipod|ipad/i.test(userAgent ?? "") ? "iphone" : "computer";

/**
 * Opens the app on this invitation. Without the app, Chrome comes back to this page with
 * `?app=missing`. Both parts come from the address, so they are encoded: a ";" would end the
 * link's own fields.
 */
export function openInAppHref(token: string, guestCode: string | undefined, origin: string) {
    const path = `/e/${encodeURIComponent(token)}${guestCode ? `~${encodeURIComponent(guestCode)}` : ""}`;
    const fallback = encodeURIComponent(`${origin}${path}?app=missing`);
    return `intent://${LINK_HOST}${path}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=${APP_ID};S.browser_fallback_url=${fallback};end`;
}
