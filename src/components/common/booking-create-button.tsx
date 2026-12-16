"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarPlus, PlayCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DeletePopup } from "@/components/module-kit/sheets";
import { clearBookingProgress, CREATE_STEP_COUNT, CREATE_STEP_LABELS, useBookingProgress } from "@/lib/booking-progress";

/**
 * The button on a booked date with no event yet (dashboard, Booking Details, My Events).
 * Nothing started → "Create Event Now". Form started and left → "Continue Setup" + the step it
 * stopped on + "Start Over" (forgets the saved answers; the booking itself stays).
 * `inline` (table rows): one line, button + outline "Start Over", no step text (the row shows it).
 * `bare`: the button only — place <BookingStartOver> yourself (dashboard card keeps its buttons level).
 */
export function BookingCreateButton({ bookingId, className, align = "center", inline = false, bare = false }: { bookingId: number; className?: string; align?: "center" | "start"; inline?: boolean; bare?: boolean }) {
    const progress = useBookingProgress(bookingId);
    const [askReset, setAskReset] = useState(false);
    const href = `/dashboard/events/create?booking=${bookingId}`;

    if (!progress) {
        return (
            <Button asChild className={cn("h-9 px-8 font-semibold", className)}>
                <Link href={href}><CalendarPlus className="mr-1.5 h-4 w-4" />Create Event Now</Link>
            </Button>
        );
    }

    const step = Math.min(Math.max(progress.step, 1), CREATE_STEP_COUNT);
    const resetPopup = (
        <DeletePopup
            open={askReset}
            onClose={() => setAskReset(false)}
            title="Start over?"
            description="The answers you entered for this event will be cleared. Your booked date stays reserved."
            confirmLabel="Start Over"
            onConfirm={() => { clearBookingProgress(bookingId); setAskReset(false); }}
        />
    );
    if (bare) {
        return (
            <Button asChild className={cn("h-9 px-8 font-semibold", className)}>
                <Link href={href}><PlayCircle className="mr-1.5 h-4 w-4" />Continue Setup</Link>
            </Button>
        );
    }
    if (inline) {
        return (
            <>
                <Button asChild className={cn("h-9 px-8 font-semibold", className)}>
                    <Link href={href}><PlayCircle className="mr-1.5 h-4 w-4" />Continue Setup</Link>
                </Button>
                <Button size="sm" variant="outline" className="h-8 text-primary" onClick={() => setAskReset(true)}>
                    <RotateCcw className="size-3.5" />Start Over
                </Button>
                {resetPopup}
            </>
        );
    }
    return (
        <div className={cn("flex flex-col gap-1", align === "center" ? "items-center" : "items-start")}>
            <Button asChild className={cn("h-9 px-8 font-semibold", className)}>
                <Link href={href}><PlayCircle className="mr-1.5 h-4 w-4" />Continue Setup</Link>
            </Button>
            <p className="flex items-center gap-2 text-[11.5px] text-muted-foreground">
                <span>Step {step} of {CREATE_STEP_COUNT} – {CREATE_STEP_LABELS[step]}</span>
                <span aria-hidden>·</span>
                <button
                    type="button"
                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                    onClick={() => setAskReset(true)}
                >
                    <RotateCcw className="h-3 w-3" />Start Over
                </button>
            </p>
            {resetPopup}
        </div>
    );
}

/** "Start Over" link for a booking whose Create Event form was started; nothing when it was not. */
export function BookingStartOver({ bookingId, className }: { bookingId: number; className?: string }) {
    const progress = useBookingProgress(bookingId);
    const [askReset, setAskReset] = useState(false);
    if (!progress) return null;
    return (
        <>
            <p className={cn("flex items-center justify-center gap-1.5 text-[12.5px] text-muted-foreground", className)}>
                Want to begin again?
                <button type="button" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline" onClick={() => setAskReset(true)}>
                    <RotateCcw className="h-3.5 w-3.5" />Start Over
                </button>
            </p>
            <DeletePopup
                open={askReset}
                onClose={() => setAskReset(false)}
                title="Start over?"
                description="The answers you entered for this event will be cleared. Your booked date stays reserved."
                confirmLabel="Start Over"
                onConfirm={() => { clearBookingProgress(bookingId); setAskReset(false); }}
            />
        </>
    );
}
