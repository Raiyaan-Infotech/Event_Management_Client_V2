"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
    faCalendarDays,
    faPaperPlane,
    faClock,
    faCircleCheck,
    faUsers,
    faSearch,
    faLocationDot,
    faChevronLeft,
    faChevronRight,
    faTriangleExclamation,
    faArrowRight,
    faPen,
    faUserPlus,
    faShareNodes,
    faTrash,
    faCircle,
    faHeart,
    faLock,
    faGlobe,
    faCircleInfo,
    faFileLines,
    faTowerBroadcast,
    faBan,
    type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { EventThumbnail } from "@/components/common/event-thumbnail";
import { eventCustomImage } from "@/lib/event-templates";
import { ShareEventDialog } from "@/components/common/share-event-dialog";
import { DeleteEventDialog } from "@/components/common/delete-event-dialog";
import { useClientProfile, useEventOptions } from "@/hooks/use-client-portal";
import { useBookings, type Booking } from "@/hooks/use-bookings";
import { progressEventName, useBookingProgress } from "@/lib/booking-progress";
import { BookingCreateButton } from "@/components/common/booking-create-button";
import {
    useClientEvents,
    useDashboardStats,
    useDeleteEvent,
    type ClientEvent,
    type DerivedStatus,
} from "@/hooks/use-client-events";
import { ApiError } from "@/lib/api-client";
import { SignInPrompt } from '@/components/common/sign-in-prompt';

/**
 * My Events — Jamal's V2 design (2026-10-31): full-width stat tiles, status
 * tabs with counts, and one card per event with its pre-event setup progress
 * and the actions View / Edit / Add Guest / Share / Delete.
 *
 *   tiles + tab counts   GET /client/events/stats   (guests = participants)
 *   rows                 GET /client/events          tab + category + sort + search
 *   category filter      GET /client/event-options   the plan-scoped categories
 *
 * ── PRE-EVENT SETUP IS DERIVED, NOT STORED ───────────────────────────────────
 * "7 of 10" is counted from what the event row already holds (see SETUP_STEPS),
 * so it moves on its own as the host fills things in — nothing to tick by hand.
 *
 * The design's mockup had an empty box after the progress panel; it is not
 * reproduced: the details column takes the free width instead.
 */

const TABS = [
    { label: "All Events", value: "all", stat: "total_events" },
    { label: "Upcoming", value: "upcoming", stat: "upcoming_events" },
    { label: "Live", value: "live", stat: "live_events" },
    { label: "Completed", value: "past", stat: "past_events" },
    { label: "Drafts", value: "draft", stat: "draft_events" },
] as const;

type TabValue = (typeof TABS)[number]["value"];

const STATUS_BADGE: Record<DerivedStatus, string> = {
    live: "bg-info/15 text-info",
    upcoming: "bg-success/15 text-success-ink",
    past: "bg-muted text-muted-foreground",
    draft: "bg-warning/15 text-warning-ink",
    cancelled: "bg-destructive/10 text-destructive",
};

const STATUS_LABELS: Record<DerivedStatus, string> = {
    live: "Live",
    upcoming: "Published",
    past: "Completed",
    draft: "Draft",
    cancelled: "Cancelled",
};

/** The icon in front of each status label (Jamal, 2026-11-10: "✓ Published", "Draft" with a page icon). */
const STATUS_ICONS: Record<DerivedStatus, IconDefinition> = {
    live: faTowerBroadcast,
    upcoming: faCircleCheck,
    past: faCircleCheck,
    draft: faFileLines,
    cancelled: faBan,
};

/** "10 Jan 2026, 10:24 AM" */
const formatUpdated = (iso: string | null | undefined) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    const date = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    const time = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
    return `${date}, ${time}`;
};

const SORT_OPTIONS = [
    { value: "created_desc", label: "Latest" },
    { value: "date_asc", label: "Event date — soonest" },
    { value: "date_desc", label: "Event date — latest" },
    { value: "name_asc", label: "Name — A to Z" },
    { value: "name_desc", label: "Name — Z to A" },
] as const;

const PAGE_SIZE = 5;

/** The ten pre-event setup steps, each read straight off the event row. */
const SETUP_STEPS: { label: string; done: (e: ClientEvent) => boolean }[] = [
    { label: "Event category", done: (e) => !!e.event_category_id },
    { label: "Event name, date & time", done: (e) => !!e.name && !!e.start_date && !!e.start_time },
    { label: "Venue", done: (e) => !!e.venue_name },
    { label: "Mobile app home template", done: (e) => !!e.home_screen_template_id },
    { label: "App menus", done: (e) => (e.menu_ids?.length ?? 0) > 0 },
    { label: "Invitation design", done: (e) => !!e.theme_id },
    { label: "Cover image", done: (e) => !!(e.cover_image || e.custom_image) },
    { label: "Contact person", done: (e) => !!e.contact_phone },
    { label: "Guests added", done: (e) => (e.guest_count ?? 0) > 0 },
    { label: "Published", done: (e) => e.status !== "draft" },
];

/** "25 May 2025, 07:00 PM" from the stored DATE + TIME pair. */
function formatWhen(date: string | null, time: string | null): string {
    if (!date) return "--";
    const [y, m, d] = date.split("-").map(Number);
    // Built from parts, never `new Date("2026-05-25")` — that parses as UTC and
    // shows the previous day for anyone behind it.
    const local = new Date(y, (m || 1) - 1, d || 1);
    const stamp = `${String(local.getDate()).padStart(2, "0")} ${local.toLocaleString("en", {
        month: "short",
    })} ${local.getFullYear()}`;
    if (!time) return stamp;
    const [hh, mm] = time.split(":").map(Number);
    const suffix = hh >= 12 ? "PM" : "AM";
    const hour12 = hh % 12 === 0 ? 12 : hh % 12;
    return `${stamp}, ${String(hour12).padStart(2, "0")}:${String(mm ?? 0).padStart(2, "0")} ${suffix}`;
}

/**
 * A booked date whose event is not created yet is not an event row, so the list below cannot show
 * it. This strip does: one card per reserved booking with "Create Event Now", or "Continue Setup"
 * when the form was started and left (answers kept in this browser — lib/booking-progress.ts).
 */
function PendingSetupList() {
    const reserved = useBookings("reserved");
    const list = reserved.data ?? [];
    if (!list.length) return null;
    const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", weekday: "short" });
    return (
        <Card className="border border-primary/20 bg-primary/5 py-0 shadow-none">
            <CardContent className="flex flex-col gap-3 p-4">
                <div>
                    <p className="text-[14.5px] font-bold text-foreground">Pending Setup ({list.length})</p>
                    <p className="text-[12.5px] text-muted-foreground">Booked dates with no event created yet. Create the event any time before its date.</p>
                </div>
                <ul className="flex flex-col gap-2">
                    {list.map((b) => <PendingSetupRow key={b.id} booking={b} day={day} />)}
                </ul>
            </CardContent>
        </Card>
    );
}

/** One booked date: the event name typed so far (so the client can tell which event it is), date, plan. */
function PendingSetupRow({ booking: b, day }: { booking: Booking; day: (d: string) => string }) {
    const progress = useBookingProgress(b.id);
    const name = progressEventName(progress);
    return (
        <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3">
            <div className="flex min-w-0 flex-col gap-1">
                <p className="truncate text-[14px] font-bold text-foreground">
                    {name ?? <span className="font-semibold text-muted-foreground">{progress ? "Event name not added yet" : "New event — not started"}</span>}
                </p>
                <div className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-1 text-[13px]">
                    <span><span className="text-muted-foreground">Event Date </span><b>{day(b.start_date)}{b.end_date && b.end_date !== b.start_date ? ` – ${day(b.end_date)}` : ""}</b></span>
                    <span><span className="text-muted-foreground">Type </span><b>{b.booking_type}</b></span>
                    <span><span className="text-muted-foreground">Plan </span><b>{b.plan.name}</b></span>
                    <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">Slot Reserved</Badge>
                </div>
            </div>
            <BookingCreateButton bookingId={b.id} align="start" />
        </li>
    );
}

export default function MyEventsPage() {
    return (
        <Suspense
            fallback={
                <div className="flex flex-col gap-5">
                    <div>
                        <h1 className="text-[24px] font-bold leading-tight tracking-tight text-foreground">My Events</h1>
                        <p className="mt-1 text-[13.5px] text-muted-foreground">
                            Create and manage your events. Track progress and set up all the features.
                        </p>
                    </div>
                    <Skeleton className="h-[92px] w-full rounded-xl" />
                    <Skeleton className="h-[320px] w-full rounded-xl" />
                </div>
            }
        >
            <MyEventsContent />
        </Suspense>
    );
}

function MyEventsContent() {
    // The top bar's search box navigates here with ?search= (initial value only).
    const searchParams = useSearchParams();
    const initialSearch = searchParams.get("search") ?? "";

    const [tab, setTab] = useState<TabValue>("all");
    const [category, setCategory] = useState("all");
    const [sort, setSort] = useState<string>("created_desc");
    const [search, setSearch] = useState(initialSearch);
    const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
    const [page, setPage] = useState(1);
    const [pendingDelete, setPendingDelete] = useState<ClientEvent | null>(null);
    const [shareFor, setShareFor] = useState<ClientEvent | null>(null);

    // Debounced: a request per keystroke would race.
    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(search.trim()), 350);
        return () => clearTimeout(timer);
    }, [search]);
    useEffect(() => { setSearch(initialSearch); }, [initialSearch]);
    // Any filter change goes back to page 1.
    useEffect(() => { setPage(1); }, [tab, category, sort, debouncedSearch]);

    const stats = useDashboardStats();
    const options = useEventOptions();
    const { data: client } = useClientProfile();
    const events = useClientEvents({
        status: tab,
        category_id: category === "all" ? null : Number(category),
        sort,
        search: debouncedSearch || undefined,
        page,
        limit: PAGE_SIZE,
    });

    const remove = useDeleteEvent();

    const rows = events.data?.data ?? [];
    const pagination = events.data?.pagination;
    const totalPages = pagination?.totalPages ?? 1;
    const totalItems = pagination?.totalItems ?? 0;

    const authError =
        (events.error instanceof ApiError && events.error.isAuthError) ||
        (stats.error instanceof ApiError && stats.error.isAuthError);

    const tiles = useMemo(() => {
        const s = stats.data;
        return [
            { label: "Total Events", value: s?.total_events ?? 0, caption: "All time", icon: faCalendarDays, tint: "text-primary", bg: "bg-primary/10" },
            { label: "Published", value: s?.published_events ?? 0, caption: "Live & scheduled", icon: faPaperPlane, tint: "text-success", bg: "bg-success/10" },
            { label: "Upcoming", value: s?.upcoming_next_30_days ?? 0, caption: "Next 30 days", icon: faClock, tint: "text-warning", bg: "bg-warning/10" },
            { label: "Completed", value: s?.past_events ?? 0, caption: "Past events", icon: faCircleCheck, tint: "text-foreground/70", bg: "bg-muted" },
            { label: "Total Guests", value: s?.total_guests ?? 0, caption: "Across all events", icon: faUsers, tint: "text-info", bg: "bg-info/10" },
        ];
    }, [stats.data]);

    const tabCount = (stat: (typeof TABS)[number]["stat"]) => {
        const value = (stats.data as Record<string, unknown> | undefined)?.[stat];
        return typeof value === "number" ? value : null;
    };

    const categoryRows = options.data?.categories ?? [];

    return (
        <div className="flex flex-col gap-5">
            {/* ── Header ──────────────────────────────────────────────────── */}
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                    <h1 className="text-[24px] font-bold leading-tight tracking-tight text-foreground">My Events</h1>
                    <p className="mt-1 text-[13.5px] text-muted-foreground">
                        Create and manage your events. Track progress and set up all the features.
                    </p>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="relative min-w-0 sm:w-[230px]">
                        <FontAwesomeIcon
                            icon={faSearch}
                            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 !size-[12px] text-muted-foreground"
                        />
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search events..."
                            className="h-10 rounded-md pl-9 text-[13px]"
                        />
                    </div>
                    {/* "All Events" — the client's own plan-scoped categories. */}
                    <Select value={category} onValueChange={setCategory}>
                        <SelectTrigger aria-label="Event category" className="h-10 w-full rounded-md text-[13px] sm:w-[150px]">
                            <SelectValue placeholder="All Events" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Events</SelectItem>
                            {categoryRows.map((c) => (
                                <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {authError && (
                <Card className="border-warning/40 bg-warning/10 shadow-none py-0">
                    <CardContent className="flex items-start gap-3 p-4">
                        <FontAwesomeIcon icon={faTriangleExclamation} className="mt-0.5 !size-[13px] shrink-0 text-warning" />
                        <div>
                            <p className="text-[12.5px] font-semibold text-foreground">You are not signed in</p>
                            <p className="mt-0.5 text-[12px] text-muted-foreground">
                                Your session has ended. Sign in again to carry on.
                            </p>
                            <SignInPrompt className="mt-2.5" />
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* ── Booked dates with no event yet (Jamal, 2026-11-23) ────────── */}
            <PendingSetupList />

            {/* ── Stats ───────────────────────────────────────────────────── */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                {tiles.map((tile) => (
                    <Card key={tile.label} className="border border-border shadow-none py-0">
                        <CardContent className="flex items-center gap-3.5 p-4">
                            <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-xl", tile.bg)}>
                                <FontAwesomeIcon icon={tile.icon} className={cn("!size-[15px]", tile.tint)} />
                            </span>
                            <div className="min-w-0">
                                <p className="text-[12.5px] font-medium text-muted-foreground">{tile.label}</p>
                                {stats.isLoading ? (
                                    <Skeleton className="my-1 h-6 w-12" />
                                ) : (
                                    <p className="text-[22px] font-bold leading-tight tabular-nums text-foreground">
                                        {tile.value.toLocaleString()}
                                    </p>
                                )}
                                <p className="text-[11px] text-muted-foreground">{tile.caption}</p>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>

            {/* ── Tabs + sort ─────────────────────────────────────────────── */}
            <div className="flex flex-col gap-3 border-b border-border sm:flex-row sm:items-end sm:justify-between">
                <Tabs value={tab} onValueChange={(v) => setTab(v as TabValue)} className="min-w-0">
                    <div className="overflow-x-auto">
                        <TabsList variant="line" className="h-auto gap-0 p-0">
                            {TABS.map((t) => {
                                const count = tabCount(t.stat);
                                return (
                                    <TabsTrigger
                                        key={t.value}
                                        value={t.value}
                                        className="h-auto rounded-none px-4 py-3 text-[13px] data-[state=active]:font-semibold data-[state=active]:text-primary data-[state=active]:after:bg-primary data-[state=active]:after:opacity-100"
                                    >
                                        {t.label}
                                        {count !== null ? ` (${count})` : ""}
                                    </TabsTrigger>
                                );
                            })}
                        </TabsList>
                    </div>
                </Tabs>
                <div className="flex shrink-0 items-center gap-2 pb-2">
                    <span className="text-[12px] text-muted-foreground">Sort by</span>
                    <Select value={sort} onValueChange={setSort}>
                        <SelectTrigger aria-label="Sort by" className="h-9 w-[170px] rounded-md text-[12.5px]">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {SORT_OPTIONS.map((o) => (
                                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {/* A contact person's events stay closed until their number is proved with a code. */}
            {client?.mobile_confirm_needed && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3">
                    <p className="text-[13px] font-medium text-foreground">Confirm your mobile number to open the events you manage.</p>
                    <Button asChild size="sm" className="h-8 text-[12px]"><Link href="/dashboard/settings">Confirm number</Link></Button>
                </div>
            )}

            {/* ── Event cards ─────────────────────────────────────────────── */}
            {events.isLoading ? (
                <div className="flex flex-col gap-3">
                    {Array.from({ length: 3 }).map((_, i) => (
                        <Skeleton key={i} className="h-[136px] w-full rounded-xl" />
                    ))}
                </div>
            ) : events.isError && !authError ? (
                <Card className="border border-border shadow-none">
                    <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
                        <FontAwesomeIcon icon={faTriangleExclamation} className="!size-[26px] text-warning/60" />
                        <p className="text-[14px] font-semibold text-foreground">Could not load your events</p>
                        <p className="text-[13px] text-muted-foreground">
                            {events.error instanceof Error ? events.error.message : "Unknown error."}
                        </p>
                        <Button variant="outline" size="sm" className="mt-2 h-8 text-[12px]" onClick={() => events.refetch()}>
                            Try again
                        </Button>
                    </CardContent>
                </Card>
            ) : rows.length === 0 ? (
                <Card className="border border-border shadow-none">
                    <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
                        <FontAwesomeIcon icon={faCalendarDays} className="!size-[26px] text-muted-foreground/40" />
                        <p className="text-[14px] font-semibold text-foreground">No events here</p>
                        <p className="text-[13px] text-muted-foreground">
                            {debouncedSearch || category !== "all"
                                ? "Try a different search or filter."
                                : tab === "all"
                                    ? "Create your first event to get started."
                                    : "Nothing in this tab yet."}
                        </p>
                        {!debouncedSearch && category === "all" && tab === "all" && (
                            <Button asChild size="sm" className="mt-2 h-8 text-[12px]">
                                <Link href="/dashboard/events/check-availability">Create New Event</Link>
                            </Button>
                        )}
                    </CardContent>
                </Card>
            ) : (
                <ul className="flex flex-col gap-3">
                    {rows.map((event) => (
                        <EventRow
                            key={event.id}
                            event={event}
                            onShare={() => setShareFor(event)}
                            onDelete={() => setPendingDelete(event)}
                        />
                    ))}
                </ul>
            )}

            {/* ── Pagination ──────────────────────────────────────────────── */}
            {totalItems > 0 && (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-[12.5px] text-muted-foreground">
                        Showing {(page - 1) * PAGE_SIZE + 1} to {Math.min(page * PAGE_SIZE, totalItems)} of {totalItems} events
                    </p>
                    {totalPages > 1 && (
                        <div className="flex items-center gap-1.5">
                            <Button
                                variant="outline" size="icon" aria-label="Previous page" className="h-8 w-8 rounded-md"
                                disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}
                            >
                                <FontAwesomeIcon icon={faChevronLeft} className="!size-[11px]" />
                            </Button>
                            {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                                <Button
                                    key={n}
                                    variant={n === page ? "default" : "outline"}
                                    size="icon"
                                    aria-label={`Page ${n}`}
                                    aria-current={n === page ? "page" : undefined}
                                    className="h-8 w-8 rounded-md text-[12px]"
                                    onClick={() => setPage(n)}
                                >
                                    {n}
                                </Button>
                            ))}
                            <Button
                                variant="outline" size="icon" aria-label="Next page" className="h-8 w-8 rounded-md"
                                disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                            >
                                <FontAwesomeIcon icon={faChevronRight} className="!size-[11px]" />
                            </Button>
                        </div>
                    )}
                </div>
            )}

            {/* ── Share Event (link, QR, share via, guests) ───────────────── */}
            <ShareEventDialog event={shareFor} onClose={() => setShareFor(null)} />

            {/* Delete Event — centre popup, same look as Share Event */}
            <DeleteEventDialog event={pendingDelete} busy={remove.isPending} onClose={() => setPendingDelete(null)}
                // onSettled: a failed delete must close the popup too.
                onConfirm={(e) => remove.mutate(e.id, { onSettled: () => setPendingDelete(null) })} />
        </div>
    );
}

// ── One event card ──────────────────────────────────────────────────────────

function EventRow({
    event,
    onShare,
    onDelete,
}: {
    event: ClientEvent;
    onShare: () => void;
    onDelete: () => void;
}) {
    const steps = SETUP_STEPS.map((s) => ({ label: s.label, done: s.done(event) }));
    const done = steps.filter((s) => s.done).length;
    const percent = Math.round((done / steps.length) * 100);
    const complete = done === steps.length;
    const guests = event.guest_count ?? 0;
    const confirmed = event.confirmed_count ?? 0;

    return (
        <li className="grid min-w-0 grid-cols-1 items-stretch gap-4 rounded-xl border border-border bg-card p-4 md:grid-cols-[96px_minmax(0,1fr)] xl:grid-cols-[96px_minmax(0,1fr)_minmax(250px,300px)_140px] xl:gap-x-5">
            <EventThumbnail
                themeId={event.theme_id}
                customImage={eventCustomImage(event)}
                name={event.name}
                primaryColor={event.primary_color}
                className="h-[104px] w-[96px] self-center rounded-lg"
            />

            {/* Details */}
            <div className="flex min-w-0 flex-col gap-1.5 self-center">
                <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[14.5px] font-bold leading-snug text-foreground break-words">{event.name}</h3>
                    <Badge
                        variant="ghost"
                        className={cn("gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold", STATUS_BADGE[event.derived_status])}
                    >
                        <FontAwesomeIcon icon={STATUS_ICONS[event.derived_status]} className="!size-[10px]" />
                        {STATUS_LABELS[event.derived_status]}
                    </Badge>
                </div>
                <p className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
                    <FontAwesomeIcon icon={faCalendarDays} className="!size-[11px] shrink-0" />
                    <span className="break-words">{formatWhen(event.start_date, event.start_time)}</span>
                </p>
                <p className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
                    <FontAwesomeIcon icon={faLocationDot} className="!size-[11px] shrink-0" />
                    <span className="break-words">{event.venue_name || "Venue not set"}</span>
                </p>
                <p className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
                    <FontAwesomeIcon icon={faUsers} className="!size-[11px] shrink-0" />
                    <span>
                        {guests.toLocaleString()} Guest{guests === 1 ? "" : "s"} ({confirmed.toLocaleString()} Confirmed)
                    </span>
                </p>
                <div className="mt-0.5 flex flex-wrap gap-1.5">
                    {event.category?.name ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                            <FontAwesomeIcon icon={faHeart} className="!size-[10px]" />
                            {event.category.name}
                        </span>
                    ) : null}
                    <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium capitalize text-muted-foreground">
                        <FontAwesomeIcon icon={event.privacy === "private" ? faLock : faGlobe} className="!size-[10px]" />
                        {event.privacy}
                    </span>
                </div>
                {/* RSVP summary + last edit (Jamal, 2026-11-10 mockup) */}
                <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                        <FontAwesomeIcon icon={faCircleInfo} className="!size-[10px] shrink-0" />
                        RSVP: {confirmed + (event.pending_count ?? 0) === 0
                            ? "No responses yet"
                            : `${confirmed.toLocaleString()} Confirmed • ${(event.pending_count ?? 0).toLocaleString()} Pending`}
                    </span>
                    <span className="text-border">|</span>
                    <span>Last updated: {formatUpdated(event.updated_at)}</span>
                </p>
            </div>

            {/* Pre-event setup — a straight divider line on each side, no box */}
            <div className="flex min-w-0 items-center gap-3 border-t border-border pt-4 md:col-span-2 xl:col-span-1 xl:border-l xl:border-t-0 xl:pl-5 xl:pt-0">
                <ProgressRing percent={percent} complete={complete} />
                <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-bold text-foreground">{done} of {steps.length}</p>
                    <p className="text-[11.5px] text-muted-foreground">Pre-Event Setup Completed</p>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                            className={cn("h-full rounded-full", complete ? "bg-success" : "bg-primary")}
                            style={{ width: `${percent}%` }}
                        />
                    </div>
                    <Popover>
                        <PopoverTrigger asChild>
                            <button type="button" className="mt-1.5 inline-flex items-center gap-1 text-[11.5px] font-semibold text-primary hover:underline">
                                View Setup Details
                                <FontAwesomeIcon icon={faArrowRight} className="!size-[9px]" />
                            </button>
                        </PopoverTrigger>
                        <PopoverContent align="start" className="w-[260px] p-3">
                            <p className="mb-2 text-[12.5px] font-bold text-foreground">Pre-Event Setup</p>
                            <ul className="flex flex-col gap-1.5">
                                {steps.map((s) => (
                                    <li key={s.label} className="flex items-center gap-2 text-[12px]">
                                        <FontAwesomeIcon
                                            icon={s.done ? faCircleCheck : faCircle}
                                            className={cn("!size-[12px] shrink-0", s.done ? "text-success" : "text-muted-foreground/30")}
                                        />
                                        <span className={s.done ? "text-foreground" : "text-muted-foreground"}>{s.label}</span>
                                    </li>
                                ))}
                            </ul>
                            {!complete && (
                                <>
                                    <Separator className="my-2.5" />
                                    <Button asChild size="sm" className="h-8 w-full text-[12px]">
                                        <Link href={`/dashboard/events/${event.id}/edit${event.status === "draft" ? "?section=all" : ""}`}>Continue setup</Link>
                                    </Button>
                                </>
                            )}
                        </PopoverContent>
                    </Popover>
                </div>
            </div>

            {/* Actions */}
            <div className="grid content-center grid-cols-2 gap-1.5 border-t border-border pt-4 sm:grid-cols-5 md:col-span-2 xl:col-span-1 xl:grid-cols-1 xl:border-l xl:border-t-0 xl:pl-5 xl:pt-0">
                <Button asChild variant="outline" size="sm" className="h-7 justify-start border-primary/50 text-[12px] font-semibold text-primary hover:bg-primary/5 hover:text-primary">
                    <Link href={`/event/${event.id}`} target="_blank" rel="noopener">
                        <FontAwesomeIcon icon={faArrowRight} className="!size-[10px]" />
                        View Event
                    </Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="h-7 justify-start text-[12px]">
                    <Link href={`/dashboard/events/${event.id}/edit`}>
                        <FontAwesomeIcon icon={faPen} className="!size-[10px]" />
                        Edit Event
                    </Link>
                </Button>
                {/* Add Guest replaces Duplicate (Jamal, 2026-11-03): opens Add Guest for THIS event. */}
                <Button asChild variant="outline" size="sm" className="h-7 justify-start text-[12px]">
                    <Link href={`/dashboard/guests/add?event=${event.id}`}>
                        <FontAwesomeIcon icon={faUserPlus} className="!size-[10px]" />
                        Add Guest
                    </Link>
                </Button>
                <Button variant="outline" size="sm" className="h-7 justify-start text-[12px]" onClick={onShare}>
                    <FontAwesomeIcon icon={faShareNodes} className="!size-[10px]" />
                    Share
                </Button>
                <Button
                    variant="outline"
                    size="sm"
                    className="h-7 justify-start text-[12px] text-destructive hover:bg-destructive/5 hover:text-destructive"
                    onClick={onDelete}
                >
                    <FontAwesomeIcon icon={faTrash} className="!size-[10px]" />
                    Delete
                </Button>
            </div>
        </li>
    );
}

function ProgressRing({ percent, complete }: { percent: number; complete: boolean }) {
    const r = 26;
    const c = 2 * Math.PI * r;
    return (
        <div className="relative h-[64px] w-[64px] shrink-0">
            <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90">
                <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-muted" />
                <circle
                    cx="32" cy="32" r={r} fill="none" strokeWidth="6" strokeLinecap="round"
                    className={complete ? "stroke-success" : "stroke-primary"}
                    strokeDasharray={c}
                    strokeDashoffset={c - (c * percent) / 100}
                />
            </svg>
            <span className="absolute inset-0 grid place-items-center text-[13px] font-bold text-foreground">{percent}%</span>
        </div>
    );
}
