"use client";

import { useEffect, useState } from "react";

/**
 * Create Event progress kept per BOOKED DATE (Jamal, 2026-11-23).
 *
 * A booked date's Create Event form is saved in this browser on every change, so leaving half way
 * (Exit, closed tab, back button) loses nothing: "Continue Setup" on the dashboard / My Events opens
 * the form again on the same step with the same answers. Cleared when the event is created, or by
 * "Start Over". Browser-only on purpose — a server draft needs category, title and times, and this
 * covers everything before that. Every read / write is guarded (private windows can throw).
 */

export interface BookingProgress<F = Record<string, unknown>> {
    step: number;
    form: F;
    menus: Record<number, boolean>;
    menuOrder: number[];
    compOverride: Record<string, boolean> | null;
    orderOverride: string[] | null;
    savedAt: string;
}

/** Create Event step names, by step number (event-wizard.tsx S_TYPE … S_REVIEW). */
export const CREATE_STEP_LABELS: Record<number, string> = {
    1: "Category",
    2: "Basic Details",
    3: "Date & Time",
    4: "Venue",
    5: "App Menus",
    6: "Organizer Details",
    7: "Review",
};
export const CREATE_STEP_COUNT = 7;

const key = (bookingId: number) => `ei.create-event.booking.${bookingId}`;
const EVENT = "ei-booking-progress";

export function loadBookingProgress<F = Record<string, unknown>>(bookingId: number): BookingProgress<F> | null {
    try {
        const raw = window.localStorage.getItem(key(bookingId));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as BookingProgress<F>;
        return parsed && typeof parsed.step === "number" && parsed.form ? parsed : null;
    } catch {
        return null;
    }
}

export function saveBookingProgress<F>(bookingId: number, progress: Omit<BookingProgress<F>, "savedAt">) {
    try {
        window.localStorage.setItem(key(bookingId), JSON.stringify({ ...progress, savedAt: new Date().toISOString() }));
    } catch {
        /* storage full / blocked — the form still works, it just is not remembered */
    }
}

export function clearBookingProgress(bookingId: number) {
    try {
        window.localStorage.removeItem(key(bookingId));
        window.dispatchEvent(new Event(EVENT));
    } catch {
        /* nothing to clear */
    }
}

/** The saved step of a booking's form, or null. Read after mount (no server / client mismatch). */
export function useBookingProgress(bookingId: number | null | undefined) {
    const [progress, setProgress] = useState<BookingProgress | null>(null);
    useEffect(() => {
        if (!bookingId) return;
        const read = () => setProgress(loadBookingProgress(bookingId));
        read();
        window.addEventListener(EVENT, read);
        window.addEventListener("storage", read);
        return () => {
            window.removeEventListener(EVENT, read);
            window.removeEventListener("storage", read);
        };
    }, [bookingId]);
    return progress;
}
