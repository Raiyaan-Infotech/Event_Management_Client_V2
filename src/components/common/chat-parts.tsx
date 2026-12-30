"use client";

import { useEffect, useRef, useState } from "react";

/** Small pieces every chat of the portal uses (Wed Wishes, Contact Person, EventInvit Support). */

export const timeOf = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "");
export const dayStart = (t: number) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };

/** The pill between days: "Today, 10 Nov 2026". */
function dayLabel(t: number) {
    const full = new Date(t).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
    const today = dayStart(Date.now());
    if (t >= today) return `Today, ${full}`;
    if (t >= today - 86400000) return `Yesterday, ${full}`;
    return full;
}

export function DayPill({ at }: { at: number }) {
    return (
        <div className="flex justify-center py-1">
            <span className="rounded-full border border-border bg-card px-3 py-1 text-[10.5px] font-semibold text-muted-foreground shadow-xs">{dayLabel(at)}</span>
        </div>
    );
}

/**
 * The chat's height = what is left of the screen below its top (Jamal: "fit that view" — no page
 * scroll to reach the message box). Worked out on load and on resize; 420 px at the least.
 */
export function useFitHeight() {
    const ref = useRef<HTMLDivElement>(null);
    const [value, setValue] = useState<number | undefined>(undefined);
    useEffect(() => {
        const fit = () => {
            const el = ref.current;
            if (!el) return;
            // Top of the box as if the page were scrolled to the top (the window or the dashboard's own scroller).
            let scrolled = window.scrollY;
            for (let p = el.parentElement; p; p = p.parentElement) scrolled += p.scrollTop;
            const top = el.getBoundingClientRect().top + scrolled;
            setValue(Math.max(420, Math.floor(window.innerHeight - top - 16)));
        };
        fit();
        window.addEventListener("resize", fit);
        return () => window.removeEventListener("resize", fit);
    }, []);
    return [ref, value] as const;
}
