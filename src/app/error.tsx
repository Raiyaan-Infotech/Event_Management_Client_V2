"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function Error({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        console.error(error);
    }, [error]);

    return (
        <main className="grid min-h-screen place-items-center bg-background px-6 py-10">
            <div className="flex max-w-md flex-col items-center text-center">
                <span className="grid size-14 place-items-center rounded-full bg-destructive/10">
                    <AlertTriangle className="size-7 text-destructive" />
                </span>
                <h1 className="mt-4 text-xl font-semibold">Something went wrong</h1>
                <p className="mt-2 text-[13px] text-muted-foreground">
                    This page could not be loaded. Try again, and if it keeps happening, go back to
                    the dashboard.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                    <Button onClick={reset}>Try again</Button>
                    <Button asChild variant="outline">
                        <Link href="/dashboard">Go to dashboard</Link>
                    </Button>
                </div>
            </div>
        </main>
    );
}
