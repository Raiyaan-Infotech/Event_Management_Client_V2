/**
 * The invitation page (/e/<token>) and the Android app.
 *
 * A tap in WhatsApp opens the app straight away when it is installed (App Link, verified by
 * public/.well-known/assetlinks.json). That does not work in every browser, and never for a
 * link on this same site, so the page has its own button.
 */

/** The app the button opens. Set only for a test app, e.g. com.eventinvite.app.v2.local. */
const APP_ID = process.env.NEXT_PUBLIC_ANDROID_APP_ID || "com.eventinvite.app.v2";

/** Where "Download EventInvit" goes. */
export const PLAY_STORE_URL = process.env.NEXT_PUBLIC_PLAY_STORE_URL || "https://play.google.com/store/apps/details?id=com.eventinvite.app.v2";

/** The address the app takes, on every server: it opens nothing else. */
const LINK_HOST = "client.eventinvit.in";

export type Device = "android" | "iphone" | "computer";

/** An iPad says it is a Mac, so it counts as a computer and gets the QR code. */
export const deviceOf = (userAgent: string | null): Device =>
    /android/i.test(userAgent ?? "") ? "android" : /iphone|ipod|ipad/i.test(userAgent ?? "") ? "iphone" : "computer";

/**
 * "Download EventInvit". WhatsApp's own browser shows the https address as a web page, so on
 * Android the link names the Play Store app itself. Without that app: the web page, as before.
 */
export function downloadHref(device: Device) {
    if (device !== "android") return PLAY_STORE_URL;
    const address = PLAY_STORE_URL.replace(/^https:\/\//, "");
    return `intent://${address}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.android.vending;S.browser_fallback_url=${encodeURIComponent(PLAY_STORE_URL)};end`;
}

/**
 * Opens the app on this invitation. When no app takes the link (not installed, or a version
 * from before invitation links, build 8 and older), the browser comes back to this page with
 * `?app=missing`, which offers the Play Store. Not to Google Play's website: WhatsApp's own
 * browser is not signed in there, and shows "not found" while the app is in closed testing.
 * Everything put in is encoded: a ";" would end the link's own fields.
 */
export function openInAppHref(token: string, guestCode: string | undefined) {
    const path = `/e/${encodeURIComponent(token)}${guestCode ? `~${encodeURIComponent(guestCode)}` : ""}`;
    const fallback = encodeURIComponent(`https://${LINK_HOST}${path}?app=missing`);
    return `intent://${LINK_HOST}${path}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=${APP_ID};S.browser_fallback_url=${fallback};end`;
}
