"use client";

import Link from "next/link";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { useCallback, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarX2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiErrorCode } from "@/lib/api-client";
import { useClientEvent, type ClientEvent } from "@/hooks/use-client-events";

const REFUSED = ["menu_not_allowed", "event_not_allowed"];

/**
 * The owner did not give this contact person the open section: the server's own
 * sentence, above the section. Read from the page's failed requests, so every
 * section has it. Not shown for the event's Dashboard, whose tiles belong to many sections.
 */
export function AccessRefusedNote() {
    const cache = useQueryClient().getQueryCache();
    const read = () => {
        for (const q of cache.getAll()) {
            const error = q.isActive() ? q.state.error : null;
            if (error && REFUSED.includes(apiErrorCode(error) ?? "")) return error.message;
        }
        return "";
    };
    const message = useSyncExternalStore(useCallback((changed) => cache.subscribe(changed), [cache]), read, () => "");
    const section = useSearchParams().get("tab");
    const inSubPage = usePathname().split("/").length > 3;
    if (!message || ((!section || section === "overview") && !inSubPage)) return null;
    return (
        <div role="alert" data-access-refused className="mb-3 flex items-center gap-3 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-[13px] font-medium text-foreground">
            <ShieldAlert className="size-5 shrink-0 text-warning-ink" />{message}
        </div>
    );
}

/** Joined as a guest only. An older server does not send the flag: then the event opens as before. */
export const isJoinedOnly = (event?: ClientEvent) => event?.is_owner === false && !event.is_organizer;

/**
 * Someone who only joined an event (by its QR code) can read it in the app, but
 * the organizer's screens here are not theirs: say so instead of showing buttons
 * the server refuses. The host and the event's contact persons pass.
 */
export function EventOwnerGate({ children }: { children: React.ReactNode }) {
    const { id } = useParams<{ id: string }>();
    const eventId = Number(id);
    const event = useClientEvent(Number.isInteger(eventId) && eventId > 0 ? eventId : null).data;
    if (!isJoinedOnly(event)) return <>{children}</>;
    return (
        <div data-not-your-event className="flex min-h-[320px] flex-col items-center justify-center gap-2 rounded-xl border border-border bg-card px-6 py-16 text-center">
            <CalendarX2 className="size-8 text-muted-foreground" />
            <h1 className="text-[16px] font-semibold text-foreground">This is not your event</h1>
            <p className="max-w-sm text-[13px] text-muted-foreground">You joined it as a guest. Only the organizer can open these pages. Your invitation is in the mobile app.</p>
            <Button asChild variant="outline" size="sm" className="mt-2 h-9 text-[12.5px]"><Link href="/dashboard/events">Back to My Events</Link></Button>
        </div>
    );
}
