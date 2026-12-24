import { flushSync } from "react-dom";

/**
 * "This browser signed out" — told to every open tab of the portal.
 *
 * View Event opens its own tab, so signing out in one tab used to leave guest
 * names and numbers readable in the others.
 */
const CHANNEL = "eventinvit-session";
const listeners = new Set<() => void>();

/** Hides the portal in this tab at once, and in every other open tab. */
export function announceSignedOut() {
    // Drawn before the page is left: the browser keeps a picture of the page for
    // its Back button, and that picture must not show the client's data.
    if (listeners.size) flushSync(() => listeners.forEach((run) => run()));
    try {
        const channel = new BroadcastChannel(CHANNEL);
        channel.postMessage("signed-out");
        channel.close();
    } catch { /* an old browser: the other tabs check when they are shown again */ }
}

export function onSignedOut(here: () => void, elsewhere: () => void) {
    listeners.add(here);
    let channel: BroadcastChannel | null = null;
    try {
        channel = new BroadcastChannel(CHANNEL);
        // The tab that signs out hears its own message too; the gate ignores it there.
        channel.onmessage = elsewhere;
    } catch { /* see above */ }
    return () => { listeners.delete(here); channel?.close(); };
}
