"use client";

import { useEffect } from "react";
import { APP_NAME } from "@/lib/brand";

/**
 * The browser tab's title for pages whose name is only known in the browser
 * (client pages cannot export `metadata`). `null` / "" leaves Next's own title.
 *
 * Next writes the layout's default title again after a navigation, sometimes
 * later than this effect — so it is watched while the page is open. The title
 * that was underneath is put back on leaving, so a page with its own
 * `metadata` never inherits this one's.
 */
export function usePageTitle(page: string | null | undefined) {
    const title = page ? `${page} · ${APP_NAME}` : "";
    useEffect(() => {
        if (!title) return;
        let underneath = document.title;
        const apply = () => {
            if (document.title === title) return;
            underneath = document.title;
            document.title = title;
        };
        apply();
        const watch = new MutationObserver(apply);
        watch.observe(document.head, { childList: true, subtree: true, characterData: true });
        return () => {
            watch.disconnect();
            if (document.title === title) document.title = underneath;
        };
    }, [title]);
}
