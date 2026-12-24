"use client";

import { useState } from "react";
import { EVENT_STATUS_COLOR, fmtCount, tint } from "@/components/charts/palette";
import Link from "next/link";
import {
    Activity, CalendarCheck2, CalendarDays, CheckCircle2, Clock, FileText, Info, Layers,
    PartyPopper, Play, Rocket, ShieldCheck, Star, Archive, type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useBookings, useBookingSummary, type Booking } from "@/hooks/use-bookings";
import { BookingCreateButton, BookingStartOver } from "@/components/common/booking-create-button";
import { CREATE_STEP_COUNT, CREATE_STEP_LABELS, useBookingProgress } from "@/lib/booking-progress";
import { layoutYmd, useDateLayout } from "@/hooks/use-client-settings";
import { APP_NAME } from "@/lib/brand";

/**
 * The dashboard's top half (Jamal's "Create Event updated v4" designs, 2026-11-19):
 *
 *   zero state     no booked date, no event      → Welcome + "No Event Date Booked Yet" + Getting Started
 *   initial state  a booked date, no event yet   → "Your event date is reserved!" + "Create Your Event Now"
 *   returning      events + a new booked date    → "New event date booked" + the same allotted card
 *   after          events, nothing pending       → "Your event is ready to manage!"
 *
 * Four tiles in every state: Total Booked Dates (booked dates waiting + events), Draft, Published, Past.
 */

const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The booking date texts, laid out in the client's Date Format setting (the calendar day is never converted). */
function useBookingDates() {
    const layout = useDateLayout();
    const dayText = (d: string) => `${layoutYmd(layout, d)} (${WEEK[new Date(`${d}T00:00:00`).getDay()]})`;
    const bookingDates = (b: Booking) => (b.end_date && b.end_date !== b.start_date ? `${dayText(b.start_date)} – ${dayText(b.end_date)}` : dayText(b.start_date));
    const atText = (iso: string) => {
        const d = new Date(iso);
        return `${dayText(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`)} at ${d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`;
    };
    return { dayText, bookingDates, atText };
}

export interface DashboardCounts {
    draft: number;
    published: number;
    past: number;
    total: number;
}

export function DashboardBookingState({ counts, loading }: { counts: DashboardCounts; loading: boolean }) {
    const { dayText } = useBookingDates();
    const summary = useBookingSummary();
    const reserved = useBookings("reserved");
    const all = useBookings();
    const [details, setDetails] = useState<Booking | null>(null);
    const [pickedId, setPickedId] = useState<number | null>(null);

    const waiting = reserved.data ?? [];
    const hasEvents = counts.total > 0;
    const busy = loading || summary.isLoading || reserved.isLoading;
    const state: "zero" | "initial" | "returning" | "after" = !hasEvents ? (waiting.length ? "initial" : "zero") : waiting.length ? "returning" : "after";

    // The booked date selected in the allotted card; the banner and the card both follow it.
    const picked = waiting.find((b) => b.id === pickedId) ?? waiting[0];
    const step = stepOf(useBookingProgress(picked?.id));

    const banner = step && picked && (state === "initial" || state === "returning")
        ? { title: "Event setup in progress — continue where you left off ⏳", text: `You started creating the event for ${dayText(picked.start_date)} but haven't finished. Continue from Step ${step} of ${CREATE_STEP_COUNT} – ${CREATE_STEP_LABELS[step]} any time before the event date; your answers are saved.` }
        : {
            zero: { title: `Welcome to ${APP_NAME}! 👋`, text: "You're all set to start managing your events. First, check date availability and book an event date, then create your event and share it with your guests." },
            initial: { title: "Your event date is reserved! 🎉", text: "You have successfully booked an event date. Complete your event setup any time before the event date." },
            returning: { title: "New event date booked — event setup pending ✨", text: "Your new event date has been allotted. Create the event any time before the booked date to start invitations and RSVP." },
            after: { title: "Your event is ready to manage! 🎉", text: "You've successfully booked a date and created your event. Now you can send invitations, track RSVPs, and follow your event activity all in one place." },
        }[state];
    const card = { bookings: waiting, booking: picked, step, onPick: setPickedId, onDetails: setDetails };

    // Same colour per status as the Event Status donut and the table pills (charts/palette.ts).
    // "Published" = current + upcoming events, shown in the Current colour.
    const tiles: { label: string; value: number | undefined; Icon: LucideIcon; color: string }[] = [
        { label: "Total Booked Dates", value: summary.data?.total_booked_dates, Icon: CalendarDays, color: "var(--primary)" },
        { label: "Draft Events", value: counts.draft, Icon: FileText, color: EVENT_STATUS_COLOR.draft },
        { label: "Published Events", value: counts.published, Icon: Play, color: EVENT_STATUS_COLOR.live },
        { label: "Past Events", value: counts.past, Icon: Archive, color: EVENT_STATUS_COLOR.past },
    ];

    return (
        <>
            <div>
                <h1 className="text-[20px] font-bold leading-tight text-foreground">Organizer Dashboard</h1>
                <p className="text-[12.5px] text-muted-foreground">Manage your booked dates, create events, and track event activity from one place.</p>
            </div>

            {/* Banner */}
            <div className="relative flex items-center gap-4 overflow-hidden rounded-xl border border-primary/15 bg-gradient-to-r from-primary/10 via-primary/5 to-primary/10 px-5 py-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/70 text-primary dark:bg-white/10"><PartyPopper className="h-6 w-6" /></span>
                <div className="min-w-0 flex-1 border-l border-primary/15 pl-4">
                    {busy ? <Skeleton className="h-5 w-72" /> : <p className="text-[16px] font-bold text-foreground">{banner.title}</p>}
                    <p className="mt-0.5 max-w-3xl text-[12.5px] leading-snug text-muted-foreground">{busy ? <Skeleton className="h-4 w-96 max-w-full" /> : banner.text}</p>
                </div>
                <span className="hidden h-14 w-14 shrink-0 place-items-center rounded-xl bg-white/70 text-primary md:grid dark:bg-white/10"><CalendarCheck2 className="h-8 w-8" /></span>
            </div>

            {/* Tiles */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {tiles.map((t) => (
                    <div key={t.label} className="flex items-center gap-3 rounded-xl border bg-card px-4 py-2.5">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg" style={{ background: tint(t.color) }}><t.Icon className="h-5 w-5" style={{ color: t.color }} /></span>
                        <div className="min-w-0">
                            <p className="truncate text-[12px] text-muted-foreground">{t.label}</p>
                            {busy ? <Skeleton className="mt-1 h-5 w-10" /> : <p className="text-[19px] font-bold leading-tight text-foreground">{fmtCount(t.value)}</p>}
                        </div>
                    </div>
                ))}
            </div>

            {!busy && state === "zero" && <ZeroState />}
            {!busy && state === "initial" && picked && <InitialState card={{ ...card, booking: picked }} activity={all.data ?? []} />}
            {!busy && state === "returning" && picked && <AllottedCard {...card} booking={picked} />}

            <BookingDetails booking={details} onClose={() => setDetails(null)} />
        </>
    );
}

/* ── Zero state (mockup 1) ───────────────────────────────────────────────── */

function ZeroState() {
    return (
        <>
            <div className="grid gap-4 xl:grid-cols-[1.65fr_1fr]">
                <Card className="items-center gap-0 rounded-xl border px-8 py-6 text-center shadow-none">
                    <Illustration badge="search" />
                    <p className="mt-4 text-[22px] font-bold leading-tight text-foreground">No Event Date Booked Yet</p>
                    <p className="mt-2 max-w-xl text-[14px] leading-relaxed text-muted-foreground">You haven&apos;t booked any event date yet. To create an event, you must first check date availability and book a date.</p>
                    <div className="mt-5 flex flex-wrap justify-center gap-4">
                        <Button asChild className="h-10 min-w-[240px] px-6 text-[14px] font-semibold"><Link href="/dashboard/events/check-availability"><CalendarDays className="mr-1.5 h-4 w-4" />Check Event Availability</Link></Button>
                        <Button asChild variant="outline" className="h-10 min-w-[240px] px-6 text-[14px] font-semibold"><a href="#how-it-works"><Play className="mr-1.5 h-4 w-4" />View How It Works</a></Button>
                    </div>
                </Card>
                <Steps
                    id="how-it-works" icon={Rocket} title="Getting Started" text="Follow these simple steps to create and publish your first event."
                    steps={[
                        ["Book event date", "Check availability and book your preferred event date."],
                        ["Complete payment/plan", "Confirm your booking by completing the payment or activating a suitable plan."],
                        ["Create event", "Add event details, customize, and publish your event for your guests."],
                    ]}
                />
            </div>
            <RecentActivity items={[]} />
        </>
    );
}

/* ── Initial state (mockup 2) ────────────────────────────────────────────── */

/** First event: the allotted card + slot note + Recent Activity. */
function InitialState({ card, activity }: { card: AllottedCardProps; activity: Booking[] }) {
    return (
        <>
            <AllottedCard {...card} />
            <p className="flex items-center gap-4 rounded-xl border border-primary/20 bg-primary/5 px-5 py-2.5 text-[12.5px]">
                <ShieldCheck className="h-5 w-5 shrink-0 text-primary" />
                <span className="border-l border-primary/20 pl-4"><b className="text-primary">Your booking slot is secured.</b> <span className="text-muted-foreground">The event will remain in pending setup until you create it.</span></span>
            </p>
            <RecentActivity items={activity} />
        </>
    );
}

/**
 * The big "Event Date Allotted" card, used whether or not the client already has events (Jamal, 2026-12-16).
 * One booked date → its facts row. Several → one selectable card per booking; the headline, text, icon and
 * buttons follow the selected one (setup started and left → "Event Setup Incomplete — Continue Your Event").
 */
interface AllottedCardProps {
    bookings: Booking[];
    /** The selected booked date (state lives in DashboardBookingState so the banner follows it too). */
    booking: Booking;
    /** Step its Create Event form was left on, 0 = not started. */
    step: number;
    onPick: (id: number) => void;
    onDetails: (b: Booking) => void;
}

function AllottedCard({ bookings, booking, step, onPick, onDetails }: AllottedCardProps) {
    const { dayText, bookingDates } = useBookingDates();
    const many = bookings.length > 1;
    return (
        <div className="grid gap-4 xl:grid-cols-[1.65fr_1fr]">
            <Card className="items-center gap-0 rounded-xl border px-8 py-6 text-center shadow-none">
                <Illustration badge={step ? "play" : "check"} />
                <p className="mt-4 text-[22px] font-bold leading-tight text-foreground">
                    {step ? "Event Setup Incomplete — Continue Your Event" : "Event Date Allotted — Create Your Event Now"}
                </p>
                <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-muted-foreground">
                    {step
                        ? `You started setting up the event for ${dayText(booking.start_date)} but didn't finish. Continue from Step ${step} of ${CREATE_STEP_COUNT} – ${CREATE_STEP_LABELS[step]}; your answers are saved.`
                        : many
                            ? `You have ${bookings.length} reserved event dates with no event created yet. Select a booking below, then set up its event details.`
                            : "Your event date is reserved, but you haven't created the event yet. Set up your event details now and publish your invitation for your guests."}
                </p>
                {many ? (
                    <div role="radiogroup" aria-label="Select a booked date" className="mt-5 flex w-full flex-col gap-2 text-left">
                        {bookings.map((b) => <BookingOption key={b.id} booking={b} selected={b.id === booking.id} onSelect={() => onPick(b.id)} />)}
                    </div>
                ) : (
                    <div className="mt-5 grid w-full grid-cols-2 gap-y-3 rounded-xl border py-3.5 text-left md:grid-cols-4 md:divide-x">
                        <Fact icon={CalendarDays} label="Event Date" value={bookingDates(booking)} />
                        <Fact icon={Layers} label="Booking Type" value={booking.booking_type} />
                        <Fact icon={Star} label="Selected Plan" value={booking.plan.name} />
                        <Fact icon={ShieldCheck} label="Slot Status" value={<StatusChip step={step} />} />
                    </div>
                )}
                <p className="mt-4 flex items-center gap-1.5 text-[13px] text-muted-foreground"><Info className="h-4 w-4" />You can create the event anytime before the event date.</p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-4">
                    <BookingCreateButton key={booking.id} bookingId={booking.id} bare className="h-10 min-w-[240px] px-6 text-[14px]" />
                    <Button variant="outline" className="h-10 min-w-[240px] px-6 text-[14px] font-semibold" onClick={() => onDetails(booking)}><Play className="mr-1.5 h-4 w-4" />View Booking Details</Button>
                </div>
                <BookingStartOver key={`reset-${booking.id}`} bookingId={booking.id} className="mt-2.5" />
            </Card>
            <Steps
                icon={Rocket} title="Next Steps" text="Follow these simple steps to set up and publish your event."
                steps={[
                    ["Complete event details", "Add event information such as title, venue, time, and other key details."],
                    ["Choose menus and theme", "Select your food menus and a beautiful invitation theme that fits your event."],
                    ["Preview and publish invitation", "Review your event, make any final changes, and publish the invitation for your guests."],
                ]}
            />
        </div>
    );
}

/* ── Small parts ─────────────────────────────────────────────────────────── */

/** A selectable booked date inside the "Event Date Allotted" card (several bookings). */
function BookingOption({ booking, selected, onSelect }: { booking: Booking; selected: boolean; onSelect: () => void }) {
    const { bookingDates } = useBookingDates();
    const step = stepOf(useBookingProgress(booking.id));
    return (
        <button
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={onSelect}
            className={cn(
                "flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                selected ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:border-primary/40 hover:bg-muted/40",
            )}
        >
            <span className={cn("grid h-4 w-4 shrink-0 place-items-center rounded-full border-2", selected ? "border-primary" : "border-muted-foreground/40")}>
                {selected && <span className="h-2 w-2 rounded-full bg-primary" />}
            </span>
            <div className="grid min-w-0 flex-1 grid-cols-2 gap-3 md:grid-cols-4">
                <Fact icon={CalendarDays} label="Event Date" value={bookingDates(booking)} />
                <Fact icon={Layers} label="Booking Type" value={booking.booking_type} />
                <Fact icon={Star} label="Selected Plan" value={booking.plan.name} />
                <Fact icon={ShieldCheck} label="Slot Status" value={<StatusChip step={step} />} />
            </div>
        </button>
    );
}

/** Calendar illustration (mockup): pink calendar on a soft blob, sparks, and a round badge — tick when the
 *  date is booked, play when setup was started, search when nothing is booked yet. Theme colour via currentColor. */
function Illustration({ badge }: { badge: "check" | "play" | "search" }) {
    return (
        <svg viewBox="0 0 170 120" className="h-[128px] w-[182px] text-primary" aria-hidden>
            <defs>
                <linearGradient id="ill-head" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="currentColor" stopOpacity="0.72" />
                    <stop offset="1" stopColor="currentColor" />
                </linearGradient>
                <filter id="ill-shadow" x="-20%" y="-20%" width="140%" height="150%">
                    <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="currentColor" floodOpacity="0.18" />
                </filter>
            </defs>
            {/* soft blob */}
            <path d="M22 78c-6-26 20-48 58-52 40-4 74 8 78 34 4 28-24 50-64 52-38 2-66-10-72-34z" fill="currentColor" opacity="0.1" />
            {/* sparks */}
            <g stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
                <path d="M30 22l7 8" /><path d="M44 12l2 10" /><path d="M20 38l9 3" />
            </g>
            {/* calendar */}
            <g filter="url(#ill-shadow)">
                <rect x="50" y="20" width="84" height="76" rx="11" fill="#fff" />
                <path d="M50 31a11 11 0 0 1 11-11h62a11 11 0 0 1 11 11v10H50z" fill="url(#ill-head)" />
            </g>
            <rect x="67" y="12" width="7" height="17" rx="3.5" fill="currentColor" />
            <rect x="110" y="12" width="7" height="17" rx="3.5" fill="currentColor" />
            <g fill="currentColor" opacity="0.16">
                {[0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => <rect key={`${r}${c}`} x={60 + c * 17} y={49 + r * 14} width="12" height="9" rx="2.5" />))}
            </g>
            {/* badge */}
            <circle cx="130" cy="90" r="19" fill="currentColor" stroke="#fff" strokeWidth="4" />
            {badge === "check" && <path d="M121 90l6.5 6.5L140 84" fill="none" stroke="#fff" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />}
            {badge === "play" && <path d="M126 81.5v17l13.5-8.5z" fill="#fff" strokeLinejoin="round" stroke="#fff" strokeWidth="1.5" />}
            {badge === "search" && <g fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round"><circle cx="127.5" cy="87.5" r="6.5" /><path d="M132.5 92.5l5.5 5.5" /></g>}
        </svg>
    );
}

function Fact({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: React.ReactNode }) {
    return (
        <div className="flex min-w-0 items-center gap-3 px-4">
            <Icon className="h-5 w-5 shrink-0 text-primary" />
            <div className="min-w-0">
                <p className="text-[12px] text-muted-foreground">{label}</p>
                <div className="text-[14.5px] font-bold text-foreground">{value}</div>
            </div>
        </div>
    );
}

function ReservedChip() {
    return <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[12px] font-semibold text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" />Reserved</span>;
}

/** Step the booking's Create Event form was left on (1..7), or 0 when it was never started. */
function stepOf(progress: { step: number } | null) {
    return progress ? Math.min(Math.max(progress.step, 1), CREATE_STEP_COUNT) : 0;
}

/** Reserved, or — setup started and left — "In Progress" with the step it stopped on. */
function StatusChip({ step }: { step: number }) {
    if (!step) return <ReservedChip />;
    return (
        <span className="inline-flex flex-col items-start gap-0.5">
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[12px] font-semibold text-amber-700"><Clock className="h-3.5 w-3.5" />Setup In Progress</span>
            <span className="text-[11px] font-medium text-muted-foreground">Step {step} of {CREATE_STEP_COUNT} – {CREATE_STEP_LABELS[step]}</span>
        </span>
    );
}

function Steps({ id, icon: Icon, title, text, steps }: { id?: string; icon: LucideIcon; title: string; text: string; steps: [string, string][] }) {
    return (
        <Card id={id} className="gap-0 rounded-xl border px-6 py-5 shadow-none scroll-mt-20">
            <div className="flex items-start gap-3">
                <Icon className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
                <div><p className="text-[19px] font-bold text-foreground">{title}</p><p className="text-[13.5px] text-muted-foreground">{text}</p></div>
            </div>
            <ol className="mt-6 flex flex-col">
                {steps.map(([t, d], i) => (
                    <li key={t} className="flex gap-4">
                        <div className="flex flex-col items-center">
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-[15px] font-bold text-primary">{i + 1}</span>
                            {i < steps.length - 1 && <span className="my-1 w-px flex-1 border-l-2 border-dotted border-primary/30" aria-hidden />}
                        </div>
                        <div className={cn("pt-1", i < steps.length - 1 && "pb-7")}>
                            <p className="text-[15.5px] font-bold text-foreground">{t}</p>
                            <p className="mt-0.5 text-[13.5px] text-muted-foreground">{d}</p>
                        </div>
                    </li>
                ))}
            </ol>
        </Card>
    );
}

function RecentActivity({ items }: { items: Booking[] }) {
    const { dayText, atText } = useBookingDates();
    return (
        <Card className="gap-0 rounded-xl border p-4 shadow-none">
            <div className="flex items-start gap-3">
                <Activity className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <div><p className="text-[15px] font-bold text-foreground">Recent Activity</p><p className="text-[12px] text-muted-foreground">A timeline of your latest actions, such as bookings, event creations, and updates.</p></div>
            </div>
            {items.length === 0 ? (
                <div className="mt-3 flex flex-col items-center rounded-xl border px-4 py-4 text-center">
                    <Clock className="h-7 w-7 text-muted-foreground/60" />
                    <p className="mt-1.5 text-[13.5px] font-bold text-foreground">No activity yet</p>
                    <p className="text-[12px] text-muted-foreground">Your event activity will appear here once you book a date or create an event.</p>
                </div>
            ) : (
                <ul className="mt-3 flex flex-col gap-2">
                    {items.slice(0, 5).map((b) => (
                        <li key={b.id} className="flex flex-wrap items-center gap-4 rounded-xl border px-4 py-2.5">
                            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><CalendarDays className="h-5 w-5" /></span>
                            <div className="min-w-[200px] flex-1">
                                <p className="text-[13.5px] font-bold text-foreground">{b.status === "used" ? "Event created from booked date" : "Event date booked successfully"}</p>
                                <p className="text-[12px] text-muted-foreground">{atText(b.used_at ?? b.booked_at)}</p>
                            </div>
                            <p className="max-w-md text-[12px] text-muted-foreground md:border-l md:pl-4">
                                {b.status === "used" ? `Your event for ${dayText(b.start_date)} has been created.` : "No event has been created yet. Create your event to set up the details and publish the invitation."}
                            </p>
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}

function BookingDetails({ booking, onClose }: { booking: Booking | null; onClose: () => void }) {
    const { bookingDates, atText } = useBookingDates();
    return (
        <Dialog open={!!booking} onOpenChange={(o) => { if (!o) onClose(); }}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader><DialogTitle>Booking Details</DialogTitle></DialogHeader>
                {booking && (
                    <div className="flex flex-col gap-4">
                        <dl className="divide-y rounded-lg border px-4 text-[13px]">
                            {([
                                ["Event Date", bookingDates(booking)],
                                ["Booking Type", booking.booking_type],
                                ["Plan", booking.plan.name],
                                ["Payment", booking.payment_status === "free" ? "Free plan — no payment" : "Paid"],
                                ["Slot Status", "Reserved"],
                                ["Booked On", atText(booking.booked_at)],
                            ] as const).map(([k, v]) => (
                                <div key={k} className="flex items-start justify-between gap-4 py-2.5">
                                    <dt className="text-muted-foreground">{k}</dt><dd className="text-right font-semibold text-foreground">{v}</dd>
                                </div>
                            ))}
                        </dl>
                        <BookingCreateButton bookingId={booking.id} className="h-10 w-full" />
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
