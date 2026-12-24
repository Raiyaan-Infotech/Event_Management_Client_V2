"use client";

import { useMemo } from "react";
import { cleanHtml } from "@/lib/safe-html";

/** Rich text on screen, cleaned first — see lib/safe-html.ts. Use this instead of `dangerouslySetInnerHTML`. */
export function SafeHtml({ html, className }: { html: string | null | undefined; className?: string }) {
    const clean = useMemo(() => cleanHtml(html), [html]);
    return <div className={className} dangerouslySetInnerHTML={{ __html: clean }} />;
}
