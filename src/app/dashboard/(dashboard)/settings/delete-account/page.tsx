'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft, Eye, EyeOff, Loader2, Trash2, TriangleAlert, XCircle, Info, ShieldCheck,
} from 'lucide-react';

import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';

import { useDeleteAccount, useDeletionSummary, useRequestDeletionCode } from '@/hooks/use-client-portal';
import { ApiError, apiErrorCode } from '@/lib/api-client';
import { announceSignedOut } from '@/lib/session-events';

/**
 * Delete Account.
 *
 * ── WHAT THE LISTS SAY ──────────────────────────────────────────────────────
 * Exactly what services/accountErasure.service.js does (2026-12-24): the data is deleted, not just the
 * sign-in. Change one, change the other. An account with events cannot go before they are deleted,
 * because guests use them.
 *
 * ── WHY THE SUCCESS SCREEN IS NOT IN THIS ROUTE ─────────────────────────────
 * The moment the account closes, the server clears the session cookies. Every
 * page under /dashboard sits inside ClientAuthGate, which reads `/client/me`,
 * takes the 401 as "not signed in" and redirects to the tenant WEBSITE's login
 * page. A confirmation rendered here would be pulled out from under the reader
 * on the gate's next refetch — and the previous behaviour (`router.replace('/')`)
 * was worse still: `/` redirects to `/dashboard`, so closing an account bounced
 * straight out to a login screen with no confirmation at all.
 *
 * /account-deleted lives OUTSIDE the dashboard tree and needs no session.
 */

export default function DeleteAccountPage() {
    const summary = useDeletionSummary();
    const send = useRequestDeletionCode();
    const del = useDeleteAccount();

    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [picked, setPicked] = useState<'password' | 'mobile' | 'email' | null>(null);
    const [sentAt, setSentAt] = useState(0);
    const [now, setNow] = useState(0);
    const [showPassword, setShowPassword] = useState(false);
    const [understood, setUnderstood] = useState(false);

    const methods = summary.data?.methods ?? [];
    const events = summary.data?.events ?? [];
    const bookings = summary.data?.bookings ?? 0;
    const method = picked ?? methods[0]?.type ?? null;
    const byCode = method === 'mobile' || method === 'email';

    // Seconds until another code may be asked for.
    useEffect(() => {
        if (!sentAt) return;
        const t = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(t);
    }, [sentAt]);
    const wait = sentAt ? Math.max(0, Math.ceil((sentAt + (send.data?.resend_in ?? 60) * 1000 - now) / 1000)) : 0;
    // A used-up or expired code can be replaced as soon as the minute is over; until then it is of no use.
    const codeDead = ['deletion_code_expired', 'deletion_code_locked', 'deletion_code_missing'].includes(apiErrorCode(del.error) ?? '');

    const identityGiven = byCode ? code.length === 6 && !codeDead : password.length > 0;
    const canSubmit = understood && identityGiven && !del.isPending && events.length === 0;

    function pick(next: 'password' | 'mobile' | 'email') {
        setPicked(next);
        setCode('');
        setSentAt(0);
        del.reset();
        send.reset();
    }

    function sendCode() {
        if (!byCode || send.isPending) return;
        send.mutate(method, {
            onSuccess: () => {
                setCode('');
                del.reset();
                setSentAt(Date.now());
                setNow(Date.now());
            },
        });
    }

    function submit() {
        if (!canSubmit) return;
        del.mutate(
            {
                ...(byCode ? { code } : { password }),
                // The checkbox below names the booked dates.
                ...(bookings ? { accept_booking_loss: true } : {}),
            },
            {
                /*
                  A FULL navigation, not router.push. A soft one keeps the React
                  tree and the React Query cache alive, so the dashboard layout's
                  auth gate stays mounted with a profile query that will 401 on
                  its next refetch and redirect off-site. A hard load tears all
                  of it down. `replace` so Back cannot return to a form whose
                  session no longer exists.
                */
                onSuccess: () => {
                    window.location.replace('/account-deleted');
                    // The other open tabs show this account too.
                    announceSignedOut();
                },
                onError: (error) => {
                    if (apiErrorCode(error) === 'deletion_code_wrong') setCode('');
                    // Something changed meanwhile (a new event, a booked date): show it.
                    if (error instanceof ApiError && error.status === 409) void summary.refetch();
                },
            },
        );
    }

    return (
        <div className="flex min-w-0 flex-col gap-5">
            <div className="flex flex-col gap-1">
                <Button asChild variant="link" size="sm" className="h-auto w-fit p-0 text-[12.5px]">
                    <Link href="/dashboard/settings">
                        <ArrowLeft className="size-3.5" /> Back to Settings
                    </Link>
                </Button>
                <h1 className="text-2xl font-semibold tracking-tight">Delete Account</h1>
                <p className="text-sm break-words text-muted-foreground">
                    We&rsquo;re sorry to see you go. Please read the information below carefully
                    before confirming.
                </p>
            </div>

            <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
                <Card className="min-w-0 border-destructive/40 py-0">
                    <CardContent className="p-6">
                        <div className="flex items-start gap-3">
                            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-destructive/10">
                                <Trash2 className="size-[18px] text-destructive" />
                            </span>
                            <div className="min-w-0">
                                <h2 className="text-base font-semibold">Delete Your Account</h2>
                                <p className="mt-1 text-[12.5px] break-words text-muted-foreground">
                                    This deletes your account and your data for good. It cannot be
                                    undone, by you or by us.
                                </p>
                            </div>
                        </div>

                        <div className="mt-6 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                            <p className="text-[13px] font-semibold text-destructive">What is deleted</p>
                            <ul className="mt-3 flex flex-col gap-2">
                                <Consequence>Your profile: name, mobile number, email, photo, date of birth and address.</Consequence>
                                <Consequence>Your guest book, groups and notes, and everything left of events you deleted before.</Consequence>
                                <Consequence>
                                    Your answers, wishes, comments, likes and chats at events of other hosts.
                                </Consequence>
                                <Consequence>Your notifications, saved contacts, payment methods and settings.</Consequence>
                                <Consequence>Photos and videos you uploaded.</Consequence>
                                <Consequence>You are signed out on every device.</Consequence>
                            </ul>
                        </div>

                        <div className="mt-3 rounded-lg border bg-muted/40 p-4">
                            <p className="flex items-center gap-2 text-[13px] font-semibold">
                                <Info className="size-3.5 shrink-0 text-muted-foreground" />
                                What is kept
                            </p>
                            <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-4 text-[12.5px] break-words text-muted-foreground">
                                <li>Invoices and payment records of paid plans, for as long as tax and accounting law requires. Your email is removed from them.</li>
                                <li>Your name or number, if another host typed it into their own guest list. Only that host can remove it.</li>
                            </ul>
                        </div>

                        {events.length > 0 && (
                            <div role="alert" className="mt-3 rounded-lg border border-warning/50 bg-warning/10 p-4">
                                <p className="text-[13px] font-semibold">
                                    Delete your {events.length === 1 ? 'event' : `${events.length} events`} first
                                </p>
                                <p className="mt-1 text-[12.5px] break-words text-muted-foreground">
                                    Your guests use {events.length === 1 ? 'it' : 'them'}, so we do not delete {events.length === 1 ? 'it' : 'them'} without asking.
                                    Delete {events.length === 1 ? 'it' : 'them'} under Events, then come back here.
                                </p>
                                <ul className="mt-2 flex list-disc flex-col gap-1 pl-4 text-[12.5px] break-words">
                                    {events.slice(0, 5).map((event) => <li key={event.id}>{event.name}</li>)}
                                    {events.length > 5 && <li>and {events.length - 5} more</li>}
                                </ul>
                                <Button asChild variant="outline" size="sm" className="mt-3">
                                    <Link href="/dashboard/events">Go to Events</Link>
                                </Button>
                            </div>
                        )}

                        <Separator className="my-6" />

                        <p className="text-[13px] font-medium">
                            To continue, please confirm your identity.
                        </p>

                        {summary.isPending && (
                            <p className="mt-4 flex items-center gap-2 text-[12.5px] text-muted-foreground">
                                <Loader2 className="size-3.5 animate-spin" /> Loading…
                            </p>
                        )}
                        {summary.isError && (
                            <div role="alert" className="mt-4 text-[12.5px] text-destructive">
                                {summary.error instanceof ApiError ? summary.error.message : 'This could not be loaded.'}{' '}
                                <button type="button" className="font-medium underline" onClick={() => void summary.refetch()}>Try again</button>
                            </div>
                        )}
                        {summary.data && methods.length === 0 && (
                            <p role="alert" className="mt-4 max-w-md text-[12.5px] break-words text-muted-foreground">
                                This account has no password, mobile number or confirmed email to confirm with. Add and confirm a mobile
                                number in Settings first, or contact us.
                            </p>
                        )}

                        {methods.length > 1 && (
                            <div role="radiogroup" aria-label="Confirm with" className="mt-4 flex max-w-md flex-col gap-2">
                                {methods.map((m) => (
                                    <label key={m.type} className="flex cursor-pointer items-center gap-2.5 text-[12.5px] break-words">
                                        <input
                                            type="radio" name="delete-method" className="size-4 shrink-0 accent-primary"
                                            checked={method === m.type} disabled={del.isPending} onChange={() => pick(m.type)}
                                        />
                                        {m.type === 'password' ? 'My password' : `A code to ${m.to}`}
                                    </label>
                                ))}
                            </div>
                        )}

                        {method === 'password' && (
                            <div className="mt-4 max-w-md">
                                <Label htmlFor="delete-password" className="text-[12.5px]">
                                    Enter your password
                                </Label>
                                {/*
                                  The eye button sits OUTSIDE nothing — the input is
                                  the only positioned child of this wrapper, so the
                                  absolute button measures against it and not against
                                  the label above.
                                */}
                                <div className="relative mt-1.5">
                                    <Input
                                        id="delete-password"
                                        type={showPassword ? 'text' : 'password'}
                                        value={password}
                                        autoComplete="current-password"
                                        placeholder="Your password"
                                        className="pr-10"
                                        onChange={(e) => setPassword(e.target.value)}
                                        onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
                                    />
                                    <button
                                        type="button"
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                        onClick={() => setShowPassword((v) => !v)}
                                        className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                                    >
                                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                                    </button>
                                </div>
                            </div>
                        )}
                        {byCode && (
                            <div className="mt-4 max-w-md">
                                {methods.length === 1 && !sentAt && (
                                    <p className="mb-2 text-[12.5px] break-words text-muted-foreground">
                                        We send a 6-digit code to {methods[0].to}.
                                    </p>
                                )}
                                {sentAt > 0 && (
                                    <>
                                        <Label htmlFor="delete-code" className="text-[12.5px]">
                                            Code sent to {send.data?.sent_to}
                                        </Label>
                                        <Input
                                            id="delete-code" className="mt-1.5" autoFocus inputMode="numeric" autoComplete="one-time-code"
                                            maxLength={6} placeholder="6-digit code" value={code}
                                            onChange={(e) => {
                                                setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                                                if (del.isError && !codeDead) del.reset();
                                            }}
                                            onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
                                        />
                                    </>
                                )}
                                <Button
                                    type="button" variant="outline" size="sm" className="mt-2"
                                    disabled={send.isPending || wait > 0} onClick={sendCode}
                                >
                                    {send.isPending && <Loader2 className="size-3.5 animate-spin" />}
                                    {!sentAt ? 'Send code' : wait > 0 ? `Send a new code in ${wait} s` : 'Send a new code'}
                                </Button>
                                {send.isError && (
                                    <p role="alert" className="mt-2 text-[12px] break-words text-destructive">
                                        {send.error instanceof ApiError ? send.error.message : 'The code could not be sent. Please try again.'}
                                    </p>
                                )}
                            </div>
                        )}

                        <label className="mt-5 flex max-w-md cursor-pointer items-start gap-2.5">
                            <Checkbox
                                checked={understood}
                                onCheckedChange={(v) => setUnderstood(v === true)}
                                className="mt-0.5"
                            />
                            <span className="text-[12.5px] break-words text-muted-foreground">
                                I understand that my account and data are deleted for good
                                {bookings > 0 && `, and that my ${bookings} booked ${bookings === 1 ? 'date is' : 'dates are'} cancelled`}.
                            </span>
                        </label>

                        {del.isError && (
                            <p role="alert" className="mt-4 max-w-md text-[12.5px] break-words text-destructive">
                                {del.error instanceof ApiError ? del.error.message : 'Your account could not be deleted. Please try again.'}
                            </p>
                        )}

                        <div className="mt-6 flex flex-wrap items-center gap-2">
                            <Button variant="destructive" disabled={!canSubmit} onClick={submit}>
                                {del.isPending
                                    ? <Loader2 className="size-4 animate-spin" />
                                    : <Trash2 className="size-4" />}
                                Permanently Delete Account
                            </Button>
                            <Button asChild variant="outline">
                                <Link href="/dashboard/settings">Cancel</Link>
                            </Button>
                        </div>
                    </CardContent>
                </Card>

                <div className="flex min-w-0 flex-col gap-4">
                    <Card className="py-0">
                        <CardContent className="p-6">
                            <span className="grid size-9 place-items-center rounded-full bg-warning/15">
                                <TriangleAlert className="size-[17px] text-warning" />
                            </span>
                            <h2 className="mt-3 text-[13.5px] font-semibold">Before you go</h2>
                            <p className="mt-1.5 text-[12.5px] break-words text-muted-foreground">
                                If you only wanted to stop the emails or change your plan, you do not
                                need to delete anything.
                            </p>
                            <div className="mt-4 flex flex-col gap-2">
                                <Button asChild variant="outline" size="sm" className="justify-start">
                                    <Link href="/dashboard/billing">Change or cancel your plan</Link>
                                </Button>
                                <Button asChild variant="outline" size="sm" className="justify-start">
                                    <Link href="/dashboard/billing/contact-sales">Talk to us first</Link>
                                </Button>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="py-0">
                        <CardContent className="p-6">
                            <span className="grid size-9 place-items-center rounded-full bg-primary/10">
                                <ShieldCheck className="size-[17px] text-primary" />
                            </span>
                            <h2 className="mt-3 text-[13.5px] font-semibold">
                                Why we ask again
                            </h2>
                            <p className="mt-1.5 text-[12.5px] break-words text-muted-foreground">
                                You are already signed in, but a session can be a borrowed laptop or
                                a tab left open. This is the one action in the portal that cannot be
                                undone here, so it asks for something only you know.
                            </p>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}

function Consequence({ children }: { children: React.ReactNode }) {
    return (
        <li className="flex items-start gap-2 text-[12.5px] break-words text-foreground/80">
            <XCircle className="mt-[1px] size-3.5 shrink-0 text-destructive" />
            <span className="min-w-0">{children}</span>
        </li>
    );
}
