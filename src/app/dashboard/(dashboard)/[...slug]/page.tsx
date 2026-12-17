import Link from "next/link";
import { FileQuestion } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * Any /dashboard/* URL that matches no real page. Rendered inside the
 * dashboard shell so the sidebar stays, but it says plainly that the page
 * does not exist — it used to show a "being optimized" placeholder.
 */
export const metadata = { title: "Page not found" };

export default function CatchAllPage() {
    return (
        <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
            <span className="grid size-14 place-items-center rounded-full bg-muted">
                <FileQuestion className="size-7 text-muted-foreground" />
            </span>
            <p className="mt-4 text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">404</p>
            <h1 className="mt-1 text-xl font-semibold">Page not found</h1>
            <p className="mt-2 max-w-sm text-[13px] text-muted-foreground">
                This page doesn&apos;t exist. It may have moved, or the link may be wrong.
            </p>
            <Button asChild className="mt-6">
                <Link href="/dashboard">Back to dashboard</Link>
            </Button>
        </div>
    );
}
