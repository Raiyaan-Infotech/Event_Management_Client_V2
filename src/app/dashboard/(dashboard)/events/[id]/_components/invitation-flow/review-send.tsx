"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
    ArrowLeft, Bell, CalendarDays, CalendarPlus, Check, CircleCheck, Clock, ExternalLink, FileText, Globe, Home,
    Info, Layers, List, Loader2, Mail, Pencil, Send, Smartphone, Tag, Users, X,
} from "lucide-react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useInvitationAudience, useSendInvitation, type SendInvitationPayload, type SendInvitationResult } from "@/hooks/use-invitation-sends";
import { ChannelPreview, type PreviewProps } from "./channel-preview";
import {
    CHANNEL_SHORT, autoCampaignName, defaultTimeZone, dropSendKey, emailHtml, escHtml, isCustomized, renderInviteHtml, renderLine, sendKeyFor, timeZoneOptions, todayIn, zoneAbbr, zonedToUtc,
    type FlowChannel,
} from "./compose";
import { composeError } from "./compose-message";
import { AUDIENCE_OPTIONS, eligible, inAudience } from "./select-guests";
import { weekday } from "./shared";
import { ApiError } from "@/lib/api-client";
import { cleanHtml } from "@/lib/safe-html";
import { APP_NAME } from "@/lib/brand";

/**
 * Step 5 — Review & Send (designs 05_1, 05_2): the summary, the invitation as
 * the first selected guest gets it, and Delivery Options — Send Immediately or
 * Schedule for Later (date, time, time zone). The button says which.
 */

const channelIcon = (c: FlowChannel, cls = "size-4") => (c === "email" ? <Mail className={cls} /> : c === "whatsapp" ? <FontAwesomeIcon icon={faWhatsapp} className={cls.replace(/size-/, "!size-")} /> : c === "in_app" ? <Smartphone className={cls} /> : <Bell className={cls} />);

/** "… sent to 3 guests who have valid email addresses." */
const reachText = (c: FlowChannel) => (c === "email" ? "with valid email addresses" : c === "whatsapp" ? "with valid WhatsApp numbers" : `registered in the ${APP_NAME} app`);

/** What the success screen shows (06_1 / 06_2). */
export interface SendOutcome {
    result: SendInvitationResult;
    channel: FlowChannel;
    templateLabel: string;
    sendToLabel: string;
    total: number;
    eligibleCount: number;
    customized: boolean;
    timezone: string;
}

export function ReviewSend(p: Omit<PreviewProps, "guestName" | "mobile"> & {
    channel: FlowChannel;
    templateLabel: string;
    templateCode: string;
    onPrevious: () => void;
    onEditStep: (n: 3 | 4) => void;
    onDone: (o: SendOutcome) => void;
    /** Invitation History name, kept in the send's state. */
    campaignName: string;
    onCampaignName: (v: string) => void;
}) {
    const { event, compose, channel } = p;
    const audience = useInvitationAudience(event.id);
    const guests = useMemo(() => audience.data?.guests ?? [], [audience.data]);
    const members = guests.filter((g) => inAudience(g, compose.who));
    const eligibleMembers = members.filter((g) => eligible(g, channel));
    const picked = new Set(compose.guests);
    const recipients = eligibleMembers.filter((g) => picked.has(g.id));
    const sendTo = AUDIENCE_OPTIONS.find((o) => o.value === compose.who)?.label ?? "—";
    const customized = isCustomized(compose, event);

    const [mode, setMode] = useState<"now" | "later">("now");
    const [tz, setTz] = useState(defaultTimeZone);
    const zones = useMemo(() => timeZoneOptions(), []);
    const [date, setDate] = useState(() => todayIn(defaultTimeZone()));
    const [time, setTime] = useState("10:00");
    const send = useSendInvitation();
    /** Locked in the click itself: a second click comes before React has drawn the button as disabled. */
    const locked = useRef(false);

    // Pre-filled (Jamal, 2026-12-15): "Email Invitation – 15 Dec 2026"; the host may rename it.
    useEffect(() => {
        if (!p.campaignName) p.onCampaignName(autoCampaignName(channel));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [channel]);

    const contactWord = channel === "email" ? "Email" : channel === "whatsapp" ? "WhatsApp Number" : "App Account";
    const guestName = recipients[0]?.name ?? "Guest";

    const submit = () => {
        if (locked.current) return;
        const err = composeError(compose);
        if (err) { toast.error(err); p.onEditStep(3); return; }
        if (!compose.who || !recipients.length) { toast.error("Choose at least one guest who can get it."); p.onEditStep(4); return; }
        let scheduled_at: string | undefined;
        if (mode === "later") {
            if (!date || !time) { toast.error("Choose the date and time."); return; }
            const when = zonedToUtc(date, time, tz);
            if (Number.isNaN(when.getTime()) || when.getTime() < Date.now()) { toast.error("Choose a date and time in the future."); return; }
            scheduled_at = when.toISOString();
        }
        const message = channel === "email" ? emailHtml(compose.email) : channel === "in_app" ? compose.in_app.message.trim() : channel === "whatsapp" ? p.whatsapp?.text ?? "" : compose.push.message.trim();
        const body: SendInvitationPayload = {
            event_id: event.id,
            audience: compose.who,
            channel,
            channels: [channel],
            guest_ids: recipients.map((g) => g.id),
            subject: channel === "email" ? compose.email.subject.trim() : undefined,
            message,
            messages: { [channel]: message },
            payload: channel === "in_app"
                ? { in_app: { title: compose.in_app.title, short_message: compose.in_app.short_message, image: compose.in_app.image, button_label: compose.in_app.button_label, destination: compose.in_app.destination } }
                : channel === "push"
                    ? { push: { title: compose.push.title, image: compose.push.image, destination: compose.push.destination, sound: compose.push.sound, badge: compose.push.badge } }
                    : undefined,
            template_code: p.templateCode || undefined,
            campaign_name: p.campaignName.trim() || autoCampaignName(channel),
            timezone: tz,
            scheduled_at,
        };
        const o: Omit<SendOutcome, "result"> = { channel, templateLabel: p.templateLabel, sendToLabel: sendTo, total: members.length, eligibleCount: recipients.length, customized, timezone: tz };
        locked.current = true;
        send.mutate({ ...body, request_key: sendKeyFor(event.id, JSON.stringify(body)) }, {
            onSuccess: (r) => { dropSendKey(event.id); p.onDone({ ...o, result: r }); },
            // 409 = this key was used for something else. Any other error keeps the key, so trying again cannot send twice.
            onError: (e) => { if (e instanceof ApiError && e.status === 409) dropSendKey(event.id); },
            onSettled: () => { locked.current = false; },
        });
    };

    /** Email only: the message in a new tab, as the guest's mail app shows it. */
    const openInTab = () => {
        const w = window.open("", "_blank");
        if (!w) { toast.error("Your browser blocked the new tab."); return; }
        const img = event.invitation_image ? `<p style="text-align:center;margin:0 0 20px"><img src="${escHtml(event.invitation_image)}" alt="" style="max-width:360px;width:100%;border-radius:8px"></p>` : "";
        const subject = renderLine(compose.email.subject, event, guestName, p.link, p.code);
        w.document.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escHtml(subject)}</title></head>
<body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif"><div style="max-width:640px;margin:24px auto;background:#fff;border-radius:12px;padding:28px;color:#27272a;font-size:15px;line-height:1.6">
<p style="color:#71717a;font-size:13px;margin:0 0 16px"><b>Subject:</b> ${escHtml(subject)}</p>${img}
${cleanHtml(renderInviteHtml(emailHtml(compose.email), event, guestName, p.link, p.code))}
<p style="margin:24px 0"><span style="background:#e6007e;color:#fff;padding:12px 22px;border-radius:8px;font-weight:600;display:inline-block">Open your invitation</span></p></div></body></html>`);
        w.document.close();
    };

    return (
        <div className="flex flex-col gap-4">
            <div className="grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.15fr)_minmax(0,0.95fr)]">
                {/* ── Review Summary ── */}
                <div className="flex flex-col gap-4">
                    <section className="rounded-xl border border-border bg-card" data-review-summary>
                        <h2 className="flex items-center gap-2 border-b border-border px-5 py-4 text-[17px] font-bold text-foreground"><Layers className="size-5 text-primary" />Review Summary</h2>
                        <dl className="divide-y divide-border px-5 text-[13px]">
                            <Row icon={channelIcon(channel)} label="Channel"><Pill className="bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">{CHANNEL_SHORT[channel]}</Pill></Row>
                            <Row icon={<FileText className="size-4" />} label="Template" edit={() => p.onEditStep(3)}><span className="font-semibold">{p.templateLabel || "—"}</span></Row>
                            <Row icon={<Pencil className="size-4" />} label="Customization" edit={() => p.onEditStep(3)}>
                                {customized
                                    ? <Pill className="bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">Customized<CircleCheck className="size-3.5" /></Pill>
                                    : <Pill className="bg-muted text-muted-foreground">Default</Pill>}
                            </Row>
                            <Row icon={<Users className="size-4" />} label="Guest Selection" edit={() => p.onEditStep(4)}><span className="font-semibold">{sendTo}</span></Row>
                            <Row icon={<Users className="size-4" />} label="Total Guests"><Pill className="bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">{members.length}</Pill></Row>
                            <Row icon={channelIcon(channel)} label={`Guests with ${contactWord}`}><Pill className="bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">{eligibleMembers.length}</Pill></Row>
                            <Row icon={<Info className="size-4" />} label={`Guests without ${contactWord}`}><Pill className="bg-muted text-foreground">{members.length - eligibleMembers.length}</Pill></Row>
                            <Row icon={<CircleCheck className="size-4" />} label="Selected Guests"><Pill className="bg-primary/10 text-primary">{recipients.length}</Pill></Row>
                        </dl>
                    </section>
                    <p className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-[12.5px] text-sky-900 dark:border-sky-500/20 dark:bg-sky-500/10 dark:text-sky-200" data-review-note>
                        <Info className="mt-0.5 size-4 shrink-0" />
                        <span><strong className="block">Note</strong>The invitation will be sent to {recipients.length} guest{recipients.length === 1 ? "" : "s"} {reachText(channel)}.</span>
                    </p>
                </div>

                {/* ── Preview ── */}
                <section className="flex min-w-0 flex-col rounded-xl border border-border bg-card">
                    <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-4">
                        <h2 className="flex items-center gap-2 text-[17px] font-bold text-foreground">{channelIcon(channel, "size-5 text-primary")}Invitation Preview ({CHANNEL_SHORT[channel]})</h2>
                        {channel === "email" && <Button variant="outline" size="sm" className="h-8 text-[12px]" onClick={openInTab}>Preview in New Tab<ExternalLink className="size-3.5" /></Button>}
                    </div>
                    <div className="flex-1 bg-muted/30 p-4">
                        <ChannelPreview {...p} saved guestName={guestName} mobile={channel !== "email"} />
                    </div>
                </section>

                {/* ── Delivery Options ── */}
                <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5" data-delivery-options>
                    <label className="flex flex-col gap-1.5 text-[13px] font-semibold" data-campaign-name-field>
                        <span className="flex items-center gap-2 text-[15px] font-bold"><Tag className="size-4 text-primary" />Campaign Name</span>
                        <Input value={p.campaignName} maxLength={120} onChange={(e) => p.onCampaignName(e.target.value)}
                            placeholder={autoCampaignName(channel)} aria-label="Campaign name" className="h-10 text-[13px] font-normal" />
                        <span className="text-[11.5px] font-normal text-muted-foreground">Shown in Invitation History. Only you see it.</span>
                    </label>
                    <h2 className="flex items-center gap-2 border-t border-border pt-3 text-[17px] font-bold text-foreground"><Send className="size-5 text-primary" />Delivery Options</h2>
                    {([
                        { v: "now", title: "Send Immediately", text: "Send the invitation to the selected guests now." },
                        { v: "later", title: "Schedule for Later", text: "Choose a date and time to send the invitation." },
                    ] as const).map((o) => (
                        <button key={o.v} type="button" role="radio" aria-checked={mode === o.v} onClick={() => setMode(o.v)}
                            className={cn("flex items-start gap-3 rounded-xl border-2 p-3.5 text-left transition", mode === o.v ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50")}>
                            <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2", mode === o.v ? "border-primary" : "border-muted-foreground/40")}>
                                {mode === o.v && <span className="size-2.5 rounded-full bg-primary" />}
                            </span>
                            <span><span className="block text-[14.5px] font-bold text-foreground">{o.title}</span><span className="block text-[12.5px] text-muted-foreground">{o.text}</span></span>
                        </button>
                    ))}
                    <div className={cn("flex flex-col gap-3 rounded-xl border border-border p-3.5", mode === "now" && "pointer-events-none opacity-50")} aria-disabled={mode === "now"}>
                        <label className="flex flex-col gap-1.5 text-[13px] font-semibold">Schedule Date
                            <span className="flex h-10 items-center gap-2 rounded-lg border border-border px-3">
                                <CalendarDays className="size-4 text-muted-foreground" />
                                <input type="date" value={date} min={todayIn(tz)} disabled={mode === "now"} onChange={(e) => setDate(e.target.value)} className="flex-1 bg-transparent text-[13px] font-normal outline-none" aria-label="Schedule date" />
                            </span>
                        </label>
                        <label className="flex flex-col gap-1.5 text-[13px] font-semibold">Schedule Time
                            <span className="flex h-10 items-center gap-2 rounded-lg border border-border px-3">
                                <Clock className="size-4 text-muted-foreground" />
                                <input type="time" value={time} disabled={mode === "now"} onChange={(e) => setTime(e.target.value)} className="flex-1 bg-transparent text-[13px] font-normal outline-none" aria-label="Schedule time" />
                            </span>
                        </label>
                        {mode === "later" && (
                            <label className="flex flex-col gap-1.5 text-[13px] font-semibold">Time Zone
                                <Select value={tz} onValueChange={setTz}>
                                    <SelectTrigger className="h-10 text-[13px] font-normal" aria-label="Time zone"><Globe className="size-4 text-muted-foreground" /><SelectValue /></SelectTrigger>
                                    <SelectContent>{zones.map((z) => <SelectItem key={z.value} value={z.value}>{z.label}</SelectItem>)}</SelectContent>
                                </Select>
                            </label>
                        )}
                    </div>
                    {mode === "later" && (
                        <p className="flex items-start gap-2 rounded-lg bg-sky-50 px-3 py-2.5 text-[12px] text-sky-900 dark:bg-sky-500/10 dark:text-sky-200">
                            <Info className="mt-0.5 size-4 shrink-0" />The invitation will be automatically sent at the scheduled time.
                        </p>
                    )}
                </section>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
                <Button variant="outline" className="h-11 px-6 text-[14px]" onClick={p.onPrevious}><ArrowLeft className="size-4" />Previous</Button>
                <Button className="h-11 px-7 text-[14px] font-semibold" disabled={send.isPending || !recipients.length} onClick={submit}>
                    {send.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                    {send.isPending ? (mode === "later" ? "Scheduling..." : "Sending...") : mode === "later" ? "Schedule Invitation" : "Send Invitation"}
                </Button>
            </div>
        </div>
    );
}

function Row({ icon, label, children, edit }: { icon: React.ReactNode; label: string; children: React.ReactNode; edit?: () => void }) {
    return (
        <div className="flex items-center gap-3 py-3">
            <span className="text-muted-foreground">{icon}</span>
            <dt className="w-[150px] shrink-0 text-muted-foreground">{label}</dt>
            <dd className="flex min-w-0 flex-1 items-center gap-2">{children}
                {edit && <button type="button" onClick={edit} className="ml-auto text-[11.5px] font-semibold text-primary hover:underline">Edit</button>}
            </dd>
        </div>
    );
}

function Pill({ children, className }: { children: React.ReactNode; className?: string }) {
    return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12.5px] font-bold", className)}>{children}</span>;
}

/* ── After the send (designs 06_1 / 06_2) ──────────────────────────────── */

const stamp = (iso: string | null | undefined, tz: string) => {
    const d = new Date(iso ?? "");
    if (Number.isNaN(d.getTime())) return { date: "—", time: "—", day: "" };
    const date = d.toLocaleDateString("en-GB", { timeZone: tz, day: "numeric", month: "short", year: "numeric" });
    const time = d.toLocaleTimeString("en-US", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
    const ymd = d.toLocaleDateString("en-CA", { timeZone: tz });
    return { date, time, day: weekday(ymd) };
};

export function SentScreen({ o, onHistory, onDashboard }: { o: SendOutcome; onHistory: () => void; onDashboard: () => void }) {
    const s = stamp(o.result.sent_at, o.timezone);
    const failed = o.result.failed ?? 0;
    const delivered = o.result.delivered ?? o.result.recipients;
    // Nobody reached = say so, with the reason; never "Sent Successfully" for 0 guests.
    const sending = o.result.status === "sending";
    const none = !sending && delivered === 0 && failed > 0;
    const reasons = o.result.by_channel?.[o.channel]?.reasons ?? [];
    return (
        <section className="flex flex-col items-center gap-6 py-6 text-center" data-sent-screen data-outcome={none ? "failed" : "sent"}>
            <div className="relative">
                <span className={cn("grid size-32 place-items-center rounded-[28px]", none ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary")}>{channelIcon(o.channel, "size-16")}</span>
                <span className={cn("absolute -bottom-2 -right-2 grid size-14 place-items-center rounded-full text-white shadow-lg ring-4 ring-background", none ? "bg-destructive" : "bg-emerald-500")}>
                    {none ? <X className="size-8" /> : <Check className="size-8" />}
                </span>
            </div>
            <div>
                {none ? (
                    <>
                        <h2 className="text-[30px] font-bold text-foreground">Invitation <span className="text-destructive">Not Sent</span></h2>
                        <p className="mx-auto mt-1 max-w-xl text-[15px] text-muted-foreground">None of the {failed} selected guest{failed === 1 ? "" : "s"} could be reached.</p>
                    </>
                ) : sending ? (
                    <>
                        <h2 className="text-[30px] font-bold text-foreground">Invitation <span className="text-primary">Being Sent</span></h2>
                        <p className="mx-auto mt-1 max-w-xl text-[15px] text-muted-foreground">Your invitation is on its way to the selected guests. Open Invitation History to follow the delivery.</p>
                    </>
                ) : (
                    <>
                        <h2 className="text-[30px] font-bold text-foreground">Invitation Sent <span className="text-primary">Successfully!</span></h2>
                        <p className="mx-auto mt-1 max-w-xl text-[15px] text-muted-foreground">Your event invitation has been sent to the selected guests.{o.channel !== "whatsapp" && <> We&apos;ll keep you updated with the delivery status.</>}</p>
                        {failed > 0 && <p className="mx-auto mt-2 max-w-xl text-[13px] text-destructive">{failed} of {o.result.recipients} could not be sent. You can resend {failed === 1 ? "it" : "them"} from the invitation list.</p>}
                    </>
                )}
                {failed > 0 && reasons.length > 0 && (
                    <ul className="mx-auto mt-2 max-w-xl text-[13px] text-muted-foreground" data-fail-reasons>
                        {reasons.map((r) => <li key={r}>Reason: {r}</li>)}
                    </ul>
                )}
            </div>
            <div className="grid w-full max-w-5xl grid-cols-1 gap-4 rounded-2xl border border-primary/15 bg-primary/[0.03] p-5 text-left sm:grid-cols-2 lg:grid-cols-4">
                <Big icon={channelIcon(o.channel, "size-7")} tint="bg-sky-50 text-sky-600 dark:bg-sky-500/10" label="Channel" value={CHANNEL_SHORT[o.channel]} />
                <Big icon={<Users className="size-7" />} tint="bg-violet-50 text-violet-600 dark:bg-violet-500/10" label="Recipients" value={`${sending ? o.result.recipients : delivered} Guest${(sending ? o.result.recipients : delivered) === 1 ? "" : "s"}`} />
                <Big icon={<CalendarDays className="size-7" />} tint="bg-primary/10 text-primary" label="Send Time" value={`${s.date}, ${s.time}`} />
                <Big icon={<FileText className="size-7" />} tint="bg-sky-50 text-sky-600 dark:bg-sky-500/10" label="Template" value={o.templateLabel || "—"} />
            </div>
            <div className="flex flex-wrap justify-center gap-3">
                <Button variant="outline" className="h-12 border-primary px-7 text-[15px] font-semibold" onClick={onHistory}><List className="size-5" />View Invitation History</Button>
                <Button className="h-12 px-7 text-[15px] font-semibold" onClick={onDashboard}><Home className="size-5" />Return to Dashboard</Button>
            </div>
        </section>
    );
}

export function ScheduledScreen({ o, onHistory, onAnother, onBack }: { o: SendOutcome; onHistory: () => void; onAnother: () => void; onBack: () => void }) {
    const s = stamp(o.result.scheduled_at, o.timezone);
    return (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,0.75fr)_minmax(0,2fr)]" data-scheduled-screen>
            <section className="rounded-xl border border-border bg-card">
                <h2 className="flex items-center gap-2 border-b border-border px-5 py-4 text-[17px] font-bold text-foreground"><Layers className="size-5 text-primary" />Schedule Summary</h2>
                <dl className="divide-y divide-border px-5 text-[13px]">
                    <Row icon={channelIcon(o.channel)} label="Channel"><Pill className="bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">{CHANNEL_SHORT[o.channel]}</Pill></Row>
                    <Row icon={<FileText className="size-4" />} label="Template"><span className="font-semibold">{o.templateLabel || "—"}</span></Row>
                    <Row icon={<Pencil className="size-4" />} label="Customization">
                        {o.customized ? <Pill className="bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">Customized<CircleCheck className="size-3.5" /></Pill> : <Pill className="bg-muted text-muted-foreground">Default</Pill>}
                    </Row>
                    <Row icon={<Users className="size-4" />} label="Guest Selection"><span className="font-semibold">{o.sendToLabel}</span></Row>
                    <Row icon={<Users className="size-4" />} label="Total Guests"><Pill className="bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">{o.total}</Pill></Row>
                    <Row icon={channelIcon(o.channel)} label="Recipients"><Pill className="bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">{o.result.recipients}</Pill></Row>
                    <Row icon={<CalendarDays className="size-4" />} label="Delivery"><Pill className="bg-primary/10 text-primary">Scheduled for Later</Pill></Row>
                </dl>
            </section>
            <section className="flex flex-col items-center gap-5 rounded-xl border border-border bg-card px-6 py-8 text-center">
                <div className="relative">
                    <span className="grid size-28 place-items-center rounded-[26px] bg-primary/10 text-primary"><CalendarDays className="size-14" /></span>
                    <span className="absolute -right-2 -top-2 grid size-12 place-items-center rounded-full bg-emerald-500 text-white shadow-lg ring-4 ring-card"><Check className="size-7" /></span>
                </div>
                <div>
                    <h2 className="text-[28px] font-bold text-foreground">Invitation Scheduled Successfully!</h2>
                    <p className="mx-auto mt-1 max-w-xl text-[14.5px] text-muted-foreground">Your invitation has been scheduled and will be sent to the selected guests at the specified date and time.</p>
                </div>
                <div className="grid w-full max-w-2xl gap-4 sm:grid-cols-2">
                    <Big icon={<CalendarDays className="size-7" />} tint="bg-card text-primary" box label="Scheduled Date" value={`${s.date}${s.day ? ` (${s.day})` : ""}`} />
                    <Big icon={<Clock className="size-7" />} tint="bg-card text-primary" box label="Scheduled Time" value={`${s.time} (${zoneAbbr(o.timezone)})`} />
                </div>
                <p className="flex w-full max-w-2xl items-center gap-2 rounded-lg bg-sky-50 px-4 py-3 text-[13px] text-sky-900 dark:bg-sky-500/10 dark:text-sky-200">
                    <Info className="size-4 shrink-0" />The invitation will be sent to {o.result.recipients} guest{o.result.recipients === 1 ? "" : "s"} {reachText(o.channel)}.
                </p>
                <div className="flex flex-wrap justify-center gap-3">
                    <Button className="h-11 px-6 text-[14px] font-semibold" onClick={onHistory}><List className="size-4" />View Invitation History</Button>
                    <Button variant="outline" className="h-11 px-6 text-[14px]" onClick={onAnother}><CalendarPlus className="size-4" />Schedule Another</Button>
                    <Button variant="outline" className="h-11 px-6 text-[14px]" onClick={onBack}><ArrowLeft className="size-4" />Back to My Event</Button>
                </div>
            </section>
        </div>
    );
}

function Big({ icon, tint, label, value, box }: { icon: React.ReactNode; tint: string; label: string; value: string; box?: boolean }) {
    return (
        <div className={cn("flex items-center gap-3", box && "rounded-xl border border-primary/15 bg-primary/5 px-4 py-3 text-left")}>
            <span className={cn("grid size-14 shrink-0 place-items-center rounded-xl", tint)}>{icon}</span>
            <span className="min-w-0">
                <span className="block text-[13px] text-muted-foreground">{label}</span>
                <span className="block text-[17px] font-bold text-foreground">{value}</span>
            </span>
        </div>
    );
}

