"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Loader2, Lock, type LucideIcon } from "lucide-react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faGift } from "@fortawesome/free-solid-svg-icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { StatusPill, type Tone } from "@/components/module-kit";
import { mediaUrl } from "@/lib/media-url";
import { cn } from "@/lib/utils";
import { RSVP_LABEL, type PushStatus, type RsvpAnswer } from "@/hooks/use-push-notifications";
import { APP_NAME } from "@/lib/brand";

/**
 * Shared pieces of the Push Notifications + Audience pages (Jamal's mockup, 2026-12-04):
 * the icon header with breadcrumbs, the phone lock-screen preview, the centred confirm popup,
 * the time zones and the date words.
 */

/* ── Sub-page navigation (?tab=push&sec=…&view=…&id=…) ──────────────────── */

export function usePushNav() {
    const params = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();
    const go = (next: Record<string, string | number | null>) => {
        const q = new URLSearchParams(params.toString());
        for (const [k, v] of Object.entries(next)) {
            if (v === null || v === "") q.delete(k); else q.set(k, String(v));
        }
        router.push(`${pathname}?${q.toString()}`, { scroll: false });
        if (typeof window !== "undefined") window.scrollTo({ top: 0 });
    };
    return {
        view: params.get("view") ?? "list",
        id: params.get("id") !== null ? Number(params.get("id")) : null,
        go,
    };
}

/* ── Header ─────────────────────────────────────────────────────────────── */

export function PushHeader({
    icon: Icon, title, subtitle, crumbs, actions,
}: { icon: LucideIcon; title: string; subtitle: string; crumbs?: { label: string; onClick?: () => void }[]; actions?: React.ReactNode }) {
    return (
        <div className="flex flex-col gap-2">
            {crumbs && crumbs.length > 0 && (
                <nav className="flex flex-wrap items-center gap-1 text-[12.5px]" aria-label="Breadcrumb">
                    {crumbs.map((c, i) => (
                        <span key={c.label} className="flex items-center gap-1">
                            {i > 0 && <ChevronRight className="size-3.5 text-muted-foreground" />}
                            {c.onClick
                                ? <button type="button" onClick={c.onClick} className="text-foreground/80 hover:text-primary hover:underline">{c.label}</button>
                                : <span className="font-medium text-primary">{c.label}</span>}
                        </span>
                    ))}
                </nav>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="size-6" /></span>
                    <div className="min-w-0">
                        <h3 className="text-[19px] leading-tight font-bold">{title}</h3>
                        <p className="text-[12.5px] text-muted-foreground">{subtitle}</p>
                    </div>
                </div>
                {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
            </div>
        </div>
    );
}

/** A form section with the pink title bar ("Notification Content", "Audience", "Delivery"). */
export function PinkSection({ title, children, className, right }: { title: string; children: React.ReactNode; className?: string; right?: React.ReactNode }) {
    return (
        <div className={cn("overflow-hidden rounded-xl border border-border bg-card", className)}>
            <div className="flex items-center justify-between gap-2 bg-primary/8 px-4 py-2.5">
                <p className="text-[14.5px] font-bold">{title}</p>
                {right}
            </div>
            <div className="flex flex-col gap-3 px-4 py-3">{children}</div>
        </div>
    );
}

/* ── Time zones ─────────────────────────────────────────────────────────── */

/** `value` is what the backend reads the GMT offset from. */
export const ZONES = [
    { short: "IST", value: "(GMT +05:30) India Standard Time" },
    { short: "GST", value: "(GMT +04:00) Gulf Standard Time" },
    { short: "SGT", value: "(GMT +08:00) Singapore Time" },
    { short: "GMT", value: "(GMT +00:00) Greenwich Mean Time" },
    { short: "EST", value: "(GMT -05:00) Eastern Standard Time" },
] as const;

export const zoneShort = (label: string | null | undefined) =>
    ZONES.find((z) => z.value === label)?.short ?? (label ? label.replace(/^\(GMT[^)]*\)\s*/, "") : "IST");

/** 00:00 … 23:45 every 15 minutes, as "HH:mm" values. */
export const TIME_SLOTS = Array.from({ length: 96 }, (_, i) => {
    const h = Math.floor(i / 4);
    const m = (i % 4) * 15;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
});

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "09:00" -> "9:00 AM". */
export const time12 = (hhmm: string | null | undefined) => {
    if (!hhmm) return "";
    const [h, m] = hhmm.split(":").map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

/** "2026-12-12" -> "12 Dec 2026". */
export const dayWords = (day: string | null | undefined) => {
    if (!day) return "";
    const [y, m, d] = day.split("-").map(Number);
    return `${d} ${MONTHS[(m ?? 1) - 1]} ${y}`;
};

/** "2026-12-12" -> "Sat, 12 Dec 2026". */
export const dayLong = (day: string) => {
    const [y, m, d] = day.split("-").map(Number);
    const dt = new Date(y, (m ?? 1) - 1, d ?? 1);
    return `${DAYS[dt.getDay()]}, ${d} ${MONTHS[(m ?? 1) - 1]} ${y}`;
};

/** An instant in the viewer's clock: "28 Nov 2026, 07:30 PM". */
export const instantWords = (iso: string | null | undefined) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    const h = d.getHours();
    return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${String(h % 12 || 12).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

/** "12 Dec 2026, 09:00 AM IST" from the stored wall clock. */
export const scheduleWords = (date: string | null, time: string | null, zone: string | null) => {
    if (!date || !time) return "—";
    const t = time12(time);
    return `${dayWords(date)}, ${t.length === 7 ? `0${t}` : t} ${zoneShort(zone)}`;
};

/** Today in the browser as YYYY-MM-DD. */
export const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/**
 * A new notification's default schedule (Jamal, 2026-12-09): 2 minutes from now, to the minute — a fixed
 * 09:00 was usually already past, so Schedule failed with "That time has already passed".
 */
export const nextSlot = () => {
    const d = new Date(Date.now() + 2 * 60_000);
    d.setSeconds(0, 0);
    if (d.getTime() < Date.now() + 60_000) d.setMinutes(d.getMinutes() + 1);
    const pad = (n: number) => String(n).padStart(2, "0");
    return { day: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
};

/* ── Pills ──────────────────────────────────────────────────────────────── */

export const STATUS_PILL: Record<PushStatus, { label: string; tone: Tone }> = {
    draft: { label: "Draft", tone: "muted" },
    scheduled: { label: "Scheduled", tone: "info" },
    sending: { label: "Sending", tone: "info" },
    sent: { label: "Sent", tone: "success" },
    failed: { label: "Failed", tone: "danger" },
};

const RSVP_TONE: Record<RsvpAnswer, Tone> = { yes: "success", no: "danger", maybe: "violet", none: "muted" };

export function RsvpPill({ value }: { value: RsvpAnswer }) {
    return <StatusPill tone={RSVP_TONE[value] ?? "muted"}>{RSVP_LABEL[value] ?? "Awaiting Reply"}</StatusPill>;
}

export function AudiencePill({ children, tone = "info" }: { children: React.ReactNode; tone?: Tone }) {
    return <StatusPill tone={tone} className="px-3">{children}</StatusPill>;
}

/* ── Phone preview ──────────────────────────────────────────────────────── */

/** The lock screen with the push on it — what a guest sees. */
export function PhonePreview({
    title, message, image, day, time,
}: { title: string; message: string; image?: string | null; day?: string | null; time?: string | null }) {
    const now = new Date();
    const clock = time ? time12(time).replace(/ (AM|PM)$/, "") : `${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, "0")}`;
    const date = day ? dayLong(day) : dayLong(todayKey());
    return (
        <div className="mx-auto w-full max-w-[290px]">
            <div className="relative aspect-[9/18.5] rounded-[42px] bg-neutral-900 p-[10px] shadow-xl">
                <div className="relative h-full overflow-hidden rounded-[34px] bg-[linear-gradient(160deg,#6d4ad8_0%,#8b5cf6_35%,#c084fc_70%,#f0abfc_100%)]">
                    <div className="absolute top-2 left-1/2 h-6 w-24 -translate-x-1/2 rounded-full bg-neutral-900" />
                    <div className="flex items-center justify-between px-6 pt-2.5 text-[11px] font-semibold text-white">
                        <span>{clock}</span><span className="tracking-tight">▮▮▮ ◔ ▬</span>
                    </div>
                    <div className="mt-6 flex flex-col items-center text-white">
                        <Lock className="size-4" />
                        <p className="mt-1 text-[46px] leading-none font-light tabular-nums">{clock}</p>
                        <p className="mt-1 text-[13px] font-medium">{date}</p>
                    </div>
                    <div className="mx-3 mt-5 rounded-2xl bg-white/90 p-3 shadow-md backdrop-blur">
                        <div className="flex items-start gap-2.5">
                            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-white">
                                <FontAwesomeIcon icon={faGift} className="!size-[14px]" />
                            </span>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-[12px] font-bold text-neutral-900">{APP_NAME}</p>
                                    <span className="text-[10.5px] text-neutral-500">now</span>
                                </div>
                                <p className="truncate text-[12px] font-semibold text-neutral-900">{title || "Notification title"}</p>
                                <p className="line-clamp-3 text-[11.5px] leading-snug text-neutral-700">{message || "Your message appears here."}</p>
                            </div>
                        </div>
                        {image && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={mediaUrl(image)} alt="" className="mt-2 h-28 w-full rounded-lg object-cover" />
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

/* ── Centred confirm popup (Cancel Schedule, Deactivate, Delete) ─────────── */

export function ConfirmPopup({
    open, onClose, icon: Icon, tone, title, summary, text, cancelLabel, confirmLabel, busy, onConfirm,
}: {
    open: boolean; onClose: () => void; icon: LucideIcon; tone: "danger" | "amber" | "primary";
    title: string; summary: React.ReactNode; text: React.ReactNode; cancelLabel: string; confirmLabel: string;
    busy?: boolean; onConfirm: () => void;
}) {
    const ring = { danger: "bg-destructive/10 text-destructive", amber: "bg-amber-100 text-amber-600", primary: "bg-primary/10 text-primary" }[tone];
    return (
        <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
            <DialogContent className="max-w-md text-center">
                <span className={cn("mx-auto grid size-16 place-items-center rounded-full", ring)}><Icon className="size-8" /></span>
                <DialogTitle className="text-[22px] font-bold">{title}</DialogTitle>
                <div className="flex items-center justify-center gap-3 rounded-xl bg-primary/8 px-4 py-3 text-[13.5px] font-semibold">{summary}</div>
                <p className="text-[13.5px] text-foreground/80">{text}</p>
                <div className="mt-1 grid grid-cols-2 gap-3">
                    <Button variant="outline" size="lg" disabled={busy} onClick={onClose}>{cancelLabel}</Button>
                    <Button size="lg" variant={tone === "danger" ? "destructive" : "default"} disabled={busy} onClick={onConfirm}>
                        {busy && <Loader2 className="size-4 animate-spin" />} {confirmLabel}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
