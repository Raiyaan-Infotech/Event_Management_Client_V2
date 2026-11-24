"use client";

import { useSyncExternalStore } from "react";

/**
 * Browser-only values read without a `setState` in an effect.
 *
 * `useSyncExternalStore` renders the server snapshot during SSR and hydration,
 * then the browser value straight after — so there is no hydration mismatch and
 * no extra effect pass.
 */

const noopSubscribe = () => () => {};

/** false on the server and during hydration, true once running in the browser. */
export function useMounted(): boolean {
    return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

const subscribeToHistory = (onChange: () => void) => {
    window.addEventListener("popstate", onChange);
    return () => window.removeEventListener("popstate", onChange);
};

/**
 * One `?name=` value of the current URL.
 * `undefined` = not known yet (server / hydration); `null` = not in the URL.
 */
export function useQueryParam(name: string): string | null | undefined {
    return useSyncExternalStore(
        subscribeToHistory,
        () => new URLSearchParams(window.location.search).get(name),
        () => undefined,
    );
}
