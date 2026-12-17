import Link from "next/link";
import { FileQuestion } from "lucide-react";

import { Button } from "@/components/ui/button";

export const metadata = { title: "Page not found" };

export default function NotFound() {
    return (
        <main className="grid min-h-screen place-items-center bg-background px-6 py-10">
            <div className="flex max-w-md flex-col items-center text-center">
                <span className="grid size-14 place-items-center rounded-full bg-muted">
                    <FileQuestion className="size-7 text-muted-foreground" />
                </span>
                <p className="mt-4 text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">404</p>
                <h1 className="mt-1 text-xl font-semibold">Page not found</h1>
                <p className="mt-2 text-[13px] text-muted-foreground">
                    The link may be broken, or the page may have moved.
                </p>
                <Button asChild className="mt-6">
                    <Link href="/dashboard">Go to dashboard</Link>
                </Button>
            </div>
        </main>
    );
}
