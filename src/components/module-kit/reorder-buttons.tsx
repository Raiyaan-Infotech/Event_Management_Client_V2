"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Move up / Move down for a drag-to-reorder list, so the order can also be
 * changed with a keyboard or a finger (dragging keeps working). Same moves as
 * the album builder's Move Up / Move Down; the end buttons are off.
 */
export function ReorderButtons({
    name, index, count, onMove, className,
}: {
    /** What the item is called, for the screen-reader name ("Move Date up"). */
    name: string;
    index: number;
    count: number;
    onMove: (direction: -1 | 1) => void;
    className?: string;
}) {
    const btn = "grid size-6 place-items-center rounded text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";
    return (
        <span className={cn("ml-0.5 inline-flex items-center gap-0.5", className)}>
            <button type="button" className={btn} disabled={index === 0} aria-label={`Move ${name} up`}
                onClick={() => onMove(-1)}>
                <ArrowUp className="size-3.5" />
            </button>
            <button type="button" className={btn} disabled={index >= count - 1} aria-label={`Move ${name} down`}
                onClick={() => onMove(1)}>
                <ArrowDown className="size-3.5" />
            </button>
        </span>
    );
}
