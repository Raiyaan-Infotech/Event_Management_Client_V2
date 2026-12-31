"use client";

import { useEffect, useState } from "react";
import { Loader2, RotateCw, TriangleAlert, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * A part of the page that could not be loaded, shown in its own place: the menu
 * and the rest of the page stay. The button reloads the page because the browser
 * remembers a failed file and will not fetch it again on its own.
 */
export function SectionError({
    title = "This section could not be loaded",
    text = "Check your internet connection, then reload the page.",
}: { title?: string; text?: string }) {
    return (
        <div role="alert" className="flex min-h-[220px] w-full flex-col items-center justify-center gap-2 rounded-xl border border-border bg-card px-6 py-10 text-center">
            <TriangleAlert className="size-7 text-warning" />
            <h2 className="text-[15px] font-semibold text-foreground">{title}</h2>
            <p className="max-w-sm text-[13px] text-muted-foreground">{text}</p>
            <Button size="sm" className="mt-2 h-9" onClick={() => window.location.reload()}><RotateCw className="size-3.5" /> Reload page</Button>
        </div>
    );
}

/**
 * No internet: the same box, with the words of the apps' "You're offline" page. A page shows it
 * while `useOnline()` is false, so it goes away by itself when the connection is back.
 */
export function OfflineSection({ onRetry }: { onRetry: () => Promise<unknown> }) {
    const [busy, setBusy] = useState(false);
    return (
        <div role="alert" className="flex min-h-[220px] w-full flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-border bg-card px-6 py-10 text-center">
            <WifiOff className="size-7 text-warning" aria-hidden />
            <h2 className="text-[15px] font-semibold text-foreground">You&rsquo;re offline</h2>
            <p className="max-w-sm text-[13px] text-muted-foreground">Please check your internet connection and try again.</p>
            <Button size="sm" className="mt-2 h-9 max-sm:h-11" disabled={busy} onClick={() => { setBusy(true); onRetry().finally(() => setBusy(false)); }}>
                {busy ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCw className="size-3.5" />} Try again
            </Button>
        </div>
    );
}

/** What the error.tsx files inside the portal show: the page's own box, with the menus still there. */
export function PageError({ error }: { error: Error & { digest?: string } }) {
    useEffect(() => { console.error(error); }, [error]);
    return <SectionError title="This page could not be loaded" text="Reload the page. If it keeps happening, check your internet connection or choose another page from the menu." />;
}

/** The same, for a chart's small box. */
function ChartError() {
    return (
        <div role="alert" className="flex h-full w-full flex-col items-center justify-center gap-1 text-center text-[12px] text-muted-foreground">
            <p>The chart could not be loaded.</p>
            <button type="button" className="font-semibold text-primary hover:underline" onClick={() => window.location.reload()}>Reload page</button>
        </div>
    );
}

/**
 * `.catch()` for a file loaded on demand: the error box is shown where the part
 * would have been. The props of the missing part are accepted and not used.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const orSectionError = () => ({ default: (() => <SectionError />) as React.ComponentType<any> });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const orChartError = () => ({ default: ChartError as React.ComponentType<any> });
