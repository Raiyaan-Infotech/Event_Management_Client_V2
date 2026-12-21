'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
    CalendarDays, CalendarPlus, CheckCircle2, Clock, Crown, Eye, Image as ImageIcon, IndianRupee,
    Layers, Plus, Users, Video, HardDrive, UserCheck, type LucideIcon,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { formatMoney, useBillingDate, useEventPlans, type EventPlanDetail, type EventPlanRow } from '@/hooks/use-billing';
import { BookingCreateButton } from '@/components/common/booking-create-button';
import { CREATE_STEP_COUNT, CREATE_STEP_LABELS, progressEventName, useBookingProgress } from '@/lib/booking-progress';

/**
 * Subscription → Event Plans (Jamal, 2026-12-16). Every event is booked with its OWN plan, so
 * this lists each booked date / event with the plan chosen for it — there is no account plan.
 * GET /client/billing/event-plans.
 */

const STAGE: Record<string, { label: string; cls: string }> = {
    draft: { label: 'Draft', cls: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400' },
    upcoming: { label: 'Upcoming', cls: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-400' },
    live: { label: 'Live', cls: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400' },
    completed: { label: 'Completed', cls: 'bg-muted text-muted-foreground' },
    cancelled: { label: 'Cancelled', cls: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400' },
};
const PAYMENT: Record<string, { label: string; cls: string }> = {
    free: { label: 'Free', cls: 'bg-muted text-muted-foreground' },
    paid: { label: 'Paid', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400' },
    pending: { label: 'Pending', cls: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400' },
};

const datesWith = (formatDate: (v: string | null | undefined) => string) => (r: EventPlanRow) =>
    (r.end_date && r.end_date !== r.start_date ? `${formatDate(r.start_date)} – ${formatDate(r.end_date)}` : formatDate(r.start_date));
const chip = (cls: string, label: React.ReactNode) => <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[12px] font-semibold', cls)}>{label}</span>;

export function EventPlansPanel() {
    const { data, isLoading } = useEventPlans();
    const [open, setOpen] = useState<EventPlanRow | null>(null);

    if (isLoading) {
        return (
            <div className="flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[70px] rounded-xl" />)}</div>
                <Skeleton className="h-64 rounded-xl" />
            </div>
        );
    }

    const s = data?.summary;
    const rows = data?.rows ?? [];
    const tiles: { label: string; value: string; Icon: LucideIcon; cls: string }[] = [
        { label: 'Booked Dates', value: String(s?.booked_dates ?? 0), Icon: CalendarDays, cls: 'bg-pink-50 text-pink-600' },
        { label: 'Events Created', value: String(s?.events_created ?? 0), Icon: Layers, cls: 'bg-violet-50 text-violet-600' },
        { label: 'Paid Plans', value: String(s?.paid_plans ?? 0), Icon: Crown, cls: 'bg-amber-50 text-amber-600' },
        { label: 'Total Paid', value: formatMoney(s?.paid_total ?? 0, s?.currency_code || 'INR'), Icon: IndianRupee, cls: 'bg-emerald-50 text-emerald-600' },
    ];

    return (
        <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {tiles.map((t) => (
                    <div key={t.label} className="flex items-center gap-3 rounded-xl border bg-card px-4 py-2.5">
                        <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-lg', t.cls.split(' ')[0])}><t.Icon className={cn('h-5 w-5', t.cls.split(' ')[1])} /></span>
                        <div className="min-w-0">
                            <p className="truncate text-[12px] text-muted-foreground">{t.label}</p>
                            <p className="text-[19px] font-bold leading-tight tabular-nums text-foreground">{t.value}</p>
                        </div>
                    </div>
                ))}
            </div>

            <Card className="gap-0 py-0">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5">
                    <div>
                        <p className="text-[15px] font-bold text-foreground">Event Plans</p>
                        <p className="text-[12.5px] text-muted-foreground">Each event has its own plan — chosen when you book its date.</p>
                    </div>
                    <Button asChild size="sm"><Link href="/dashboard/events/check-availability"><Plus className="size-4" />Book Event Date</Link></Button>
                </div>
                {rows.length === 0 ? (
                    <CardContent className="flex flex-col items-center px-6 py-10 text-center">
                        <span className="grid size-12 place-items-center rounded-full bg-primary/10 text-primary"><CalendarPlus className="size-6" /></span>
                        <p className="mt-3 text-[15px] font-bold text-foreground">No event plans yet</p>
                        <p className="mt-1 max-w-md text-[12.5px] text-muted-foreground">There is no account plan to buy. Book your event date and choose the plan for that event — Free is included.</p>
                        <Button asChild className="mt-4"><Link href="/dashboard/events/check-availability"><CalendarDays className="size-4" />Check Event Availability</Link></Button>
                    </CardContent>
                ) : (
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-10 pl-5">#</TableHead>
                                    <TableHead>Event</TableHead>
                                    <TableHead>Event Date</TableHead>
                                    <TableHead>Plan</TableHead>
                                    <TableHead>Amount</TableHead>
                                    <TableHead>Payment</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="pr-5 text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {rows.map((r, i) => <PlanRow key={r.key} index={i + 1} row={r} onView={() => setOpen(r)} />)}
                            </TableBody>
                        </Table>
                    </div>
                )}
            </Card>

            <PlanDetails row={open} plan={open?.plan_id ? data?.plans[String(open.plan_id)] ?? null : null} onClose={() => setOpen(null)} />
        </div>
    );
}

function SetupStatus({ bookingId }: { bookingId: number }) {
    const progress = useBookingProgress(bookingId);
    if (!progress) return chip('bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400', <><CheckCircle2 className="size-3.5" />Reserved</>);
    const step = Math.min(Math.max(progress.step, 1), CREATE_STEP_COUNT);
    return (
        <span className="inline-flex flex-col items-start gap-0.5">
            {chip('bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400', <><Clock className="size-3.5" />Setup In Progress</>)}
            <span className="text-[11px] text-muted-foreground">Step {step} of {CREATE_STEP_COUNT} – {CREATE_STEP_LABELS[step]}</span>
        </span>
    );
}

/** No event row yet: the name typed in its Create Event form, so the client can tell which one it is. */
function PendingName({ row: r }: { row: EventPlanRow }) {
    const name = progressEventName(useBookingProgress(r.state === 'reserved' ? r.booking?.id : null));
    if (r.state === 'removed') return <p className="font-medium text-muted-foreground">Event deleted</p>;
    return name
        ? <p className="truncate font-semibold text-foreground" title={name}>{name}</p>
        : <p className="font-medium text-muted-foreground">No event yet</p>;
}

function PlanRow({ index, row: r, onView }: { index: number; row: EventPlanRow; onView: () => void }) {
    const dates = datesWith(useBillingDate());
    const pay = r.payment_status ? PAYMENT[r.payment_status] : null;
    const stage = r.event ? STAGE[r.event.stage] : null;
    return (
        <TableRow>
            <TableCell className="pl-5 text-muted-foreground">{index}</TableCell>
            <TableCell className="max-w-[240px]">
                {r.event
                    ? <p className="truncate font-semibold text-foreground">{r.event.name || 'Untitled event'}</p>
                    : <PendingName row={r} />}
                {r.booking && <p className="text-[11.5px] text-muted-foreground">{r.booking.booking_type}</p>}
            </TableCell>
            <TableCell className="whitespace-nowrap">{dates(r)}</TableCell>
            <TableCell className="font-semibold text-foreground">{r.plan_name ?? '—'}</TableCell>
            <TableCell className="tabular-nums">{r.amount === null ? '—' : formatMoney(r.amount, r.currency_code || 'INR')}</TableCell>
            <TableCell>{pay ? chip(pay.cls, pay.label) : <span className="text-muted-foreground">—</span>}</TableCell>
            <TableCell>
                {r.state === 'reserved' && r.booking
                    ? <SetupStatus bookingId={r.booking.id} />
                    : stage ? chip(stage.cls, stage.label) : <span className="text-muted-foreground">—</span>}
            </TableCell>
            <TableCell className="pr-5">
                <div className="flex items-center justify-end gap-2">
                    <Button size="sm" variant="outline" className="h-8" onClick={onView} disabled={!r.plan_id}><Eye className="size-3.5" />View Plan</Button>
                    {r.state === 'reserved' && r.booking && (
                        <BookingCreateButton bookingId={r.booking.id} className="h-8 px-3 text-[12.5px]" inline />
                    )}
                    {r.event && (
                        <Button asChild size="sm" variant="outline" className="h-8">
                            <Link href={`/event/${r.event.id}`} target="_blank" rel="noopener">Open Event</Link>
                        </Button>
                    )}
                </div>
            </TableCell>
        </TableRow>
    );
}

function Limit({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: number | string | null }) {
    return (
        <div className="flex items-center gap-2.5 rounded-lg border px-3 py-2">
            <Icon className="size-4 shrink-0 text-primary" />
            <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">{label}</p>
                <p className="text-[13px] font-semibold text-foreground">{value ?? 'Unlimited'}</p>
            </div>
        </div>
    );
}

function PlanDetails({ row, plan, onClose }: { row: EventPlanRow | null; plan: EventPlanDetail | null; onClose: () => void }) {
    const formatDate = useBillingDate();
    const dates = datesWith(formatDate);
    return (
        <Dialog open={!!row} onOpenChange={(o) => { if (!o) onClose(); }}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>{plan?.name ?? row?.plan_name ?? 'Plan'}</DialogTitle>
                    <DialogDescription>
                        {row?.event ? `Plan for “${row.event.name}”` : 'Plan for your booked date'} · {row ? dates(row) : ''}
                    </DialogDescription>
                </DialogHeader>
                {row && (
                    <div className="flex flex-col gap-4">
                        <dl className="divide-y rounded-lg border px-4 text-[13px]">
                            {([
                                ['Price', plan ? (plan.price > 0 ? formatMoney(plan.price, plan.currency_code) : 'Free') : '—'],
                                ['Paid for this event', row.amount === null ? '—' : formatMoney(row.amount, row.currency_code || 'INR')],
                                ['Payment', row.payment_status ? PAYMENT[row.payment_status]?.label ?? row.payment_status : '—'],
                                ['Booked On', formatDate(row.booked_at)],
                            ] as const).map(([k, v]) => (
                                <div key={k} className="flex items-start justify-between gap-4 py-2.5">
                                    <dt className="text-muted-foreground">{k}</dt><dd className="text-right font-semibold text-foreground">{v}</dd>
                                </div>
                            ))}
                        </dl>
                        {plan && (
                            <>
                                <div>
                                    <p className="mb-2 text-[12.5px] font-semibold text-foreground">Limits for this event</p>
                                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                                        <Limit icon={Users} label="Guests" value={plan.limits.guests} />
                                        <Limit icon={UserCheck} label="RSVPs" value={plan.limits.rsvps} />
                                        <Limit icon={ImageIcon} label="Photos" value={plan.limits.photos} />
                                        <Limit icon={Video} label="Videos" value={plan.limits.videos} />
                                        <Limit icon={HardDrive} label="Storage" value={plan.limits.storage} />
                                    </div>
                                </div>
                                {plan.features.length > 0 && (
                                    <div>
                                        <p className="mb-2 text-[12.5px] font-semibold text-foreground">Included features ({plan.features.length})</p>
                                        <ul className="grid max-h-48 grid-cols-2 gap-x-4 gap-y-1.5 overflow-y-auto text-[12.5px]">
                                            {plan.features.map((f) => (
                                                <li key={f.id} className="flex items-center gap-1.5"><CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />{f.label}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                                {!plan.is_active && <p className="text-[12px] text-amber-600">This plan is no longer offered for new bookings.</p>}
                            </>
                        )}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
