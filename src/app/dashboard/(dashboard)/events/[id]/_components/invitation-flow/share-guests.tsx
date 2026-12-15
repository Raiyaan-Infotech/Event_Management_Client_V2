"use client";

import { useMemo, useRef, useState } from "react";
import {
    Braces, CalendarDays, Check, ChevronDown, Clock, Copy, Download, Eye, FileText, Filter, Home, Link2, List,
    ListOrdered, Loader2, Mail, Plus, Redo2, Search, Send, Smartphone, Smile, Undo2, Users, UserRound,
} from "lucide-react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { RichTextEditor, htmlIsEmpty, htmlToText, type RichTextEditorRef } from "@/components/common/rich-text-editor";
import type { ClientEvent } from "@/hooks/use-client-events";
import {
    AUDIENCE_CHANNELS, useInvitationAudience, useSendInvitation,
    type AudienceGuest, type InviteAudience, type InviteChannel, type SendInvitationResult,
} from "@/hooks/use-invitation-sends";

/** Send To (Jamal, 2026-12-14): who gets it decides which channels exist. */
const AUDIENCE_OPTIONS: { value: InviteAudience; label: string; hint: string }[] = [
    { value: "guest", label: "Guests (Not registered)", hint: "New to the EventInvit app" },
    { value: "participant", label: "Participants (Registered)", hint: "Already have an EventInvit app account" },
    { value: "both", label: "Both", hint: "Guests and participants" },
];
export const CHANNEL_NAME: Record<InviteChannel, string> = { whatsapp: "WhatsApp", email: "Email", in_app: "In App" };
import { hostsOf, initials, prettyDate, prettyTime } from "./shared";

/**
 * Step 3 — Share Invitation with Guests (designs 03_1, 03_2, 03_3&4).
 * Guests by group and/or one by one, WhatsApp or Email, the message (with
 * placeholders), optional schedule. Email is really sent (Jamal, 2026-12-09) —
 * the backend fills the placeholders per guest. WhatsApp is only saved per
 * guest until a provider is connected, and the screen says so.
 */

const MAX_CHARS = 500;
interface InviteCtx { event: ClientEvent; guestName: string; link: string; code: string }
const t = (v?: string | null) => (v ?? "").trim();
/** Every value a message can use. Order = the order in the Placeholders list. */
const PLACEHOLDERS: { token: string; label: string; value: (c: InviteCtx) => string }[] = [
    { token: "{guest_name}", label: "Guest name", value: (c) => c.guestName || "Guest" },
    { token: "{event_name}", label: "Event name", value: (c) => t(c.event.name) },
    { token: "{couple_names}", label: "Couple / host names", value: (c) => hostsOf(c.event) },
    // The event form saves host_one = Groom Name, host_two = Bride Name.
    { token: "{groom_name}", label: "Groom name", value: (c) => t(c.event.host_one) },
    { token: "{bride_name}", label: "Bride name", value: (c) => t(c.event.host_two) },
    { token: "{event_date}", label: "Start date", value: (c) => (c.event.start_date ? prettyDate(c.event.start_date) : "") },
    { token: "{event_time}", label: "Start time", value: (c) => (c.event.start_time ? prettyTime(c.event.start_time) : "") },
    { token: "{end_date}", label: "End date", value: (c) => (c.event.end_date ? prettyDate(c.event.end_date) : "") },
    { token: "{end_time}", label: "End time", value: (c) => (c.event.end_time ? prettyTime(c.event.end_time) : "") },
    { token: "{venue}", label: "Venue (name + address)", value: (c) => [t(c.event.venue_name), t(c.event.venue_address)].filter(Boolean).join(", ") },
    { token: "{venue_name}", label: "Venue name", value: (c) => t(c.event.venue_name) },
    { token: "{venue_address}", label: "Venue address", value: (c) => t(c.event.venue_address) },
    { token: "{venue_landmark}", label: "Landmark", value: (c) => t(c.event.venue_landmark) },
    { token: "{map_link}", label: "Google Maps link", value: (c) => t(c.event.venue_map_link) },
    { token: "{organizer}", label: "Organizer", value: (c) => t(c.event.organizer) },
    { token: "{contact_phone}", label: "Contact phone", value: (c) => t(c.event.contact_phone) },
    { token: "{contact_email}", label: "Contact email", value: (c) => t(c.event.contact_email) },
    { token: "{event_code}", label: "Event code", value: (c) => c.code },
    { token: "{invitation_link}", label: "Invitation link", value: (c) => c.link },
];
const EMOJI = ["🌸", "💕", "💐", "🎉", "✨", "💍", "🙏", "😊", "❤️", "🕌", "🎊", "🌙"];

/**
 * Each channel has its own message (Jamal, 2026-12-15): Email = rich text (HTML,
 * with an HTML view), In App = plain text (the app shows text). No emoji (2026-12-14).
 */
const DEFAULT_APP = "Hello {guest_name},\nYou are warmly invited to {event_name} of {couple_names}.\nDate: {event_date}, {event_time}\nVenue: {venue}\nMap: {map_link}\nPlease join us and bless the couple.\nYour invitation: {invitation_link}\nFor any help: {contact_phone}";
const DEFAULT_EMAIL = ["Dear {guest_name},", "You are warmly invited to {event_name} of {couple_names}.", "Date: {event_date}, {event_time}", "Venue: {venue}", "Map: {map_link}", "Please join us and bless the couple with your gracious presence.", "Your invitation: {invitation_link}", "For any help: {contact_phone}"]
    .map((l) => `<p>${l}</p>`).join("");
/** The editor writes every space as &nbsp; (lines would not wrap in a mail client); cleaned on preview and send, not while typing. */
const cleanSpaces = (html: string) => html.replace(/&nbsp;/g, " ");
const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** renderInvite for the email HTML (same rules as the server): a paragraph whose placeholders are all empty is left out. */
export const renderInviteHtml = (html: string, event: ClientEvent, guestName: string, link: string, code = "") => {
    const ctx: InviteCtx = { event, guestName, link, code };
    const values = new Map(PLACEHOLDERS.map((p) => [p.token, p.value(ctx)]));
    const hosts = values.get("{couple_names}");
    return cleanSpaces(html).split(/(?<=<\/p>|<\/li>|<br\s*\/?>)/i).map((raw) => {
        const chunk = hosts ? raw : raw.replace(/\s+of\s+\{couple_names\}/g, "");
        const used = chunk.match(/\{[a-z_]+\}/g)?.filter((tok) => values.has(tok)) ?? [];
        if (used.length && used.every((tok) => !values.get(tok))) return "";
        return chunk.replace(/\{[a-z_]+\}/g, (tok) => (values.has(tok) ? escHtml(values.get(tok)!) : tok));
    }).join("")
        // Preview only: no scripts or handlers from a pasted HTML view.
        .replace(/<(script|style|iframe|object|embed)\b[\s\S]*?<\/\1\s*>/gi, "")
        .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
};

/**
 * The message as one guest would read it. A line whose placeholders are all
 * empty for this event (no map link, no contact phone…) is left out, so the
 * guest never sees a bare "🗺️".
 */
export const renderInvite = (text: string, event: ClientEvent, guestName: string, link: string, code = "") => {
    const ctx: InviteCtx = { event, guestName, link, code };
    const values = new Map(PLACEHOLDERS.map((p) => [p.token, p.value(ctx)]));
    const hosts = values.get("{couple_names}");
    return text.split("\n").flatMap((raw) => {
        // No host names: "invited to X of {couple_names}." becomes "invited to X." (same as the server).
        const line = hosts ? raw : raw.replace(/\s+of\s+\{couple_names\}/g, "");
        const used = line.match(/\{[a-z_]+\}/g)?.filter((tok) => values.has(tok)) ?? [];
        if (used.length && used.every((tok) => !values.get(tok))) return [];
        return [line.replace(/\{[a-z_]+\}/g, (tok) => (values.has(tok) ? values.get(tok)! : tok))];
    }).join("\n");
};

const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

interface Draft { channel?: InviteChannel; channels?: InviteChannel[]; who?: InviteAudience; subject: string; message?: string; emailMessage?: string; appMessage?: string; groups: number[]; guests: number[] }
const draftKey = (eventId: number) => `invite-draft:${eventId}`;
const readDraft = (eventId: number): Draft | null => {
    try { const raw = window.localStorage.getItem(draftKey(eventId)); return raw ? (JSON.parse(raw) as Draft) : null; } catch { return null; }
};

export function ShareGuests({
    event, link, code = "", onSent,
}: { event: ClientEvent; link: string; code?: string; onSent: (r: SendInvitationResult) => void }) {
    const audience = useInvitationAudience(event.id);
    const draft = useMemo(() => (typeof window !== "undefined" ? readDraft(event.id) : null), [event.id]);
    const [mode, setMode] = useState<"group" | "individual">("group");
    const [groups, setGroups] = useState<Set<number>>(new Set(draft?.groups ?? []));
    const [picked, setPicked] = useState<Set<number>>(new Set(draft?.guests ?? []));
    const [search, setSearch] = useState("");
    const [groupFilter, setGroupFilter] = useState<string>("all");
    // Send To starts empty (Jamal, 2026-12-15); the two cards show once it is chosen. A saved draft keeps its own.
    const startWho: InviteAudience | null = draft?.who ?? null;
    const [who, setWho] = useState<InviteAudience | null>(startWho);
    const [chosen, setChosen] = useState<InviteChannel[]>(() => {
        const saved = (draft?.channels ?? (draft?.channel ? [draft.channel] : [])).filter((c) => !!startWho && AUDIENCE_CHANNELS[startWho].includes(c));
        // Nothing ticked until the user ticks it (Jamal, 2026-12-14).
        return saved;
    });
    const [subject, setSubject] = useState(draft?.subject ?? `Invitation to ${event.name}`);
    const [emailMessage, setEmailMessage] = useState(draft?.emailMessage ?? DEFAULT_EMAIL);
    const [message, setMessage] = useState(draft?.appMessage ?? draft?.message ?? DEFAULT_APP);
    /** Which channel's editor is open. */
    const [tab, setTab] = useState<InviteChannel>("email");
    const emailEditor = useRef<RichTextEditorRef>(null);
    const [schedule, setSchedule] = useState(false);
    const [date, setDate] = useState(todayISO());
    const [time, setTime] = useState("10:00");
    const [preview, setPreview] = useState(false);
    /** The Send To that has nobody in it — shows the "no guests" popup. */
    const [emptyWho, setEmptyWho] = useState<InviteAudience | null>(null);
    const box = useRef<HTMLTextAreaElement>(null);
    const send = useSendInvitation(onSent);

    const guests = useMemo(() => audience.data?.guests ?? [], [audience.data]);
    const allGroups = audience.data?.groups ?? [];

    /** Everyone the selection reaches: picked groups + picked individuals. */
    const selectedIds = useMemo(() => {
        const ids = new Set<number>(picked);
        for (const g of guests) if (g.group && groups.has(g.group.id)) ids.add(g.id);
        return ids;
    }, [guests, groups, picked]);
    /** In the chosen Send To: registered = Participant, not registered = Guest. */
    const inAudience = (g: AudienceGuest) => !!who && (who === "both" || (who === "participant" ? !!g.registered : !g.registered));
    const contactFor = (g: AudienceGuest, ch: InviteChannel) => (ch === "email" ? !!g.email : ch === "in_app" ? !!g.registered : !!(g.whatsapp || g.mobile));
    /** Reached if at least one chosen channel can reach them. */
    const hasContact = (g: AudienceGuest) => chosen.some((ch) => contactFor(g, ch));
    const reachableFor = (g: AudienceGuest) => inAudience(g) && hasContact(g);
    const selectedGuests = guests.filter((g) => selectedIds.has(g.id));
    const willReach = selectedGuests.filter(reachableFor).length;
    const outOfAudience = selectedGuests.filter((g) => !inAudience(g)).length;
    const noContact = selectedGuests.filter((g) => inAudience(g) && !hasContact(g)).length;
    const registeredCount = guests.filter((g) => g.registered).length;
    const channels = who ? AUDIENCE_CHANNELS[who] : [];
    /** Chosen channels in the card order. */
    const picks = channels.filter((c) => chosen.includes(c));
    const hasEmail = picks.includes("email");
    /** The open editor tab, kept to a chosen channel. */
    const openTab: InviteChannel | undefined = picks.includes(tab) ? tab : picks[0];

    const groupRows = allGroups.filter((g) => g.name.toLowerCase().includes(search.trim().toLowerCase()));
    const guestRows = guests.filter((g) => {
        const q = search.trim().toLowerCase();
        const okQ = !q || `${g.name} ${g.mobile ?? ""} ${g.email ?? ""}`.toLowerCase().includes(q);
        const okG = groupFilter === "all" || (groupFilter === "none" ? !g.group : String(g.group?.id) === groupFilter);
        return okQ && okG && inAudience(g);
    });

    const toggleSet = (set: Set<number>, id: number, on: boolean) => {
        const next = new Set(set);
        if (on) next.add(id); else next.delete(id);
        return next;
    };

    /* ── message editing ── */
    const insert = (before: string, after = "", fallback = "") => {
        const el = box.current;
        if (!el) return;
        const { selectionStart: s, selectionEnd: e, value } = el;
        const sel = value.slice(s, e) || fallback;
        const next = `${value.slice(0, s)}${before}${sel}${after}${value.slice(e)}`.slice(0, MAX_CHARS);
        setMessage(next);
        requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + before.length, s + before.length + sel.length); });
    };
    const linePrefix = (numbered: boolean) => {
        const el = box.current;
        if (!el) return;
        const { selectionStart: s, selectionEnd: e, value } = el;
        const start = value.lastIndexOf("\n", s - 1) + 1;
        const block = value.slice(start, e).split("\n").map((l, i) => `${numbered ? `${i + 1}. ` : "• "}${l}`).join("\n");
        setMessage(`${value.slice(0, start)}${block}${value.slice(e)}`.slice(0, MAX_CHARS));
        requestAnimationFrame(() => el.focus());
    };
    const history = (cmd: "undo" | "redo") => {
        box.current?.focus();
        // The textarea keeps its own undo stack; execCommand reaches it.
        document.execCommand(cmd);
    };

    const applyChosen = (next: InviteChannel[]) => setChosen(next);
    /** Multi-select (Jamal, 2026-12-14): click a card to add or remove it. A newly ticked channel opens its editor tab. */
    const toggleChannel = (c: InviteChannel) => {
        const on = !chosen.includes(c);
        applyChosen(on ? [...chosen, c] : chosen.filter((x) => x !== c));
        if (on) setTab(c);
    };
    /** A Send To without a chosen channel (Guests have no In App) drops it; nothing is ticked for the user. */
    const switchWho = (w: InviteAudience) => {
        // Jamal, 2026-12-15: choosing Send To ticks everyone in it on the left
        // (By Individuals). Nobody in it = a popup, and Send To stays as it was.
        const members = guests.filter((g) => w === "both" || (w === "participant" ? !!g.registered : !g.registered));
        if (!members.length) { setEmptyWho(w); return; }
        setMode("individual");
        setSearch("");
        setGroupFilter("all");
        setGroups(new Set());
        setPicked(new Set(members.map((g) => g.id)));
        setWho(w);
        const kept = chosen.filter((c) => AUDIENCE_CHANNELS[w].includes(c));
        if (kept.length !== chosen.length) applyChosen(kept);
    };

    const saveDraft = () => {
        try {
            window.localStorage.setItem(draftKey(event.id), JSON.stringify({ channels: picks, who: who ?? undefined, subject, emailMessage, appMessage: message, groups: [...groups], guests: [...picked] } satisfies Draft));
            toast.success("Draft saved on this device.");
        } catch {
            toast.error("Could not save the draft in this browser.");
        }
    };

    const submit = () => {
        if (!picks.length) { toast.error("Choose at least one sharing channel."); return; }
        if (!selectedIds.size) { toast.error("Choose at least one group or guest."); return; }
        if (!willReach) { toast.error("None of the selected guests can be reached this way. Check Send To and the channels."); return; }
        if (!who) { toast.error("Choose who to send to."); return; }
        if (hasEmail && !subject.trim()) { setTab("email"); toast.error("Please enter the email subject."); return; }
        if (hasEmail && htmlIsEmpty(emailMessage)) { setTab("email"); toast.error("Please write the email message."); return; }
        if (hasEmail && htmlToText(emailMessage).length > MAX_CHARS * 2) { setTab("email"); toast.error(`The email message can be at most ${MAX_CHARS * 2} characters.`); return; }
        if (picks.includes("in_app") && !message.trim()) { setTab("in_app"); toast.error("Please write the In App message."); return; }
        let scheduled_at: string | undefined;
        if (schedule) {
            const when = new Date(`${date}T${time}`);
            if (Number.isNaN(when.getTime()) || when.getTime() < Date.now()) { toast.error("Choose a date and time in the future."); return; }
            scheduled_at = when.toISOString();
        }
        send.mutate({
            event_id: event.id,
            audience: who,
            channel: picks[0],
            channels: picks,
            group_ids: [...groups],
            guest_ids: [...picked],
            subject: hasEmail ? subject.trim() : undefined,
            message: picks.includes("in_app") ? message.trim() : htmlToText(emailMessage),
            messages: Object.fromEntries(picks.map((ch) => [ch, ch === "email" ? cleanSpaces(emailMessage) : message.trim()])),
            scheduled_at,
        }, {
            onSuccess: () => { try { window.localStorage.removeItem(draftKey(event.id)); } catch { /* ignore */ } },
        });
    };

    const sample = selectedGuests[0]?.name ?? guests[0]?.name ?? "Guest";

    return (
        <div className="flex flex-col gap-4">
            {/* ── Send To (Jamal, 2026-12-15): on top, starts empty; the cards below show once chosen ── */}
            <section className="rounded-xl border border-border bg-card p-5">
                <p className="mb-2 text-[15px] font-bold text-foreground">Send To <span className="text-destructive">*</span></p>
                <Select value={who ?? ""} onValueChange={(v) => switchWho(v as InviteAudience)}>
                    <SelectTrigger className="h-11 w-full text-[13px] md:max-w-md" aria-label="Send to"><SelectValue placeholder="Choose who gets this invitation" /></SelectTrigger>
                    <SelectContent>
                        {AUDIENCE_OPTIONS.map((o) => (
                            <SelectItem key={o.value} value={o.value} className="text-[13px]">
                                <span className="font-semibold">{o.label}</span>
                                <span className="ml-1.5 text-[11.5px] text-muted-foreground">— {o.hint}</span>
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                {!who && <p className="mt-2 text-[12px] text-muted-foreground">Choose who to send to, then pick the channels, write each message and select the guests.</p>}
            </section>

            {who && (
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            {/* ── Select Guests (right) ────────────────────────────────── */}
            <section className="order-2 flex min-w-0 flex-col gap-4 rounded-xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-start gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Users className="size-5" /></span>
                    <div className="min-w-0 flex-1">
                        <h2 className="text-[17px] font-bold text-foreground">Select Guests</h2>
                        <p className="text-[12.5px] text-muted-foreground">Choose guests by Group or Individuals, or a combination of both.</p>
                        {guests.length > 0 && (
                            <p className="mt-1.5 flex flex-wrap gap-1.5 text-[11.5px]" data-audience-counts>
                                <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">{registeredCount} Participant{registeredCount === 1 ? "" : "s"} (Registered)</span>
                                <span className="rounded-full bg-muted px-2 py-0.5 font-semibold text-muted-foreground">{guests.length - registeredCount} Guest{guests.length - registeredCount === 1 ? "" : "s"} (Not registered)</span>
                            </p>
                        )}
                    </div>
                    <span className="rounded-full border border-primary/30 bg-primary/5 px-3 py-1 text-[12px] font-bold text-primary" data-selected-count>
                        {selectedIds.size} Guest{selectedIds.size === 1 ? "" : "s"} Selected
                    </span>
                </div>

                <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Select guests by">
                    {([["group", "By Group"], ["individual", "By Individuals"]] as const).map(([v, label]) => (
                        <button key={v} type="button" role="radio" aria-checked={mode === v} onClick={() => { setMode(v); setSearch(""); }}
                            className={cn("flex h-10 items-center gap-2.5 rounded-lg border px-4 text-[13px] font-semibold transition",
                                mode === v ? "border-primary bg-primary/5 text-primary" : "border-border text-foreground hover:bg-muted")}>
                            <span className={cn("grid size-4 place-items-center rounded-full border-2", mode === v ? "border-primary" : "border-muted-foreground/50")}>
                                {mode === v && <span className="size-2 rounded-full bg-primary" />}
                            </span>
                            {label}
                        </button>
                    ))}
                </div>

                <div className="rounded-xl border border-border p-4">
                    <div className="mb-3 flex flex-wrap items-start gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                            {mode === "group" ? <Users className="size-5" /> : <UserRound className="size-5" />}
                        </span>
                        <div className="min-w-0 flex-1">
                            <p className="text-[14.5px] font-bold text-foreground">{mode === "group" ? "Select Groups" : "Select Individuals"}</p>
                            <p className="text-[12px] text-muted-foreground">{mode === "group" ? "Choose one or more groups to invite." : "Choose specific guests from your guest list."}</p>
                        </div>
                        <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[11.5px] font-semibold text-primary">
                            {mode === "group" ? `${groups.size} Group${groups.size === 1 ? "" : "s"} Selected` : `${picked.size} Guest${picked.size === 1 ? "" : "s"} Selected`}
                        </span>
                    </div>

                    <div className="mb-3 flex gap-2">
                        <div className="relative flex-1">
                            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input value={search} onChange={(e) => setSearch(e.target.value)} className="h-9 pl-9 text-[12.5px]"
                                placeholder={mode === "group" ? "Search groups..." : "Search by name, mobile or email..."} />
                        </div>
                        {mode === "individual" && (
                            <Select value={groupFilter} onValueChange={setGroupFilter}>
                                <SelectTrigger className="h-9 w-[150px] text-[12.5px]" aria-label="Filter by group"><Filter className="size-3.5" /><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All groups</SelectItem>
                                    {allGroups.map((g) => <SelectItem key={g.id} value={String(g.id)}>{g.name}</SelectItem>)}
                                    <SelectItem value="none">No group</SelectItem>
                                </SelectContent>
                            </Select>
                        )}
                    </div>

                    {audience.isLoading ? (
                        <div className="flex flex-col gap-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
                    ) : guests.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-border py-10 text-center">
                            <p className="text-[13px] font-semibold text-foreground">No guests on this event yet</p>
                            <p className="mt-1 text-[12px] text-muted-foreground">Add guests in the Guests menu, then come back to share.</p>
                        </div>
                    ) : mode === "group" ? (
                        <div className="overflow-hidden rounded-lg border border-border">
                            <table className="w-full text-[12.5px]">
                                <thead className="bg-muted/40 text-left text-[11.5px] font-semibold text-muted-foreground">
                                    <tr>
                                        <th className="w-10 px-3 py-2">
                                            <Checkbox aria-label="Select all groups" checked={groupRows.length > 0 && groupRows.every((g) => groups.has(g.id))}
                                                onCheckedChange={(v) => setGroups(v === true ? new Set([...groups, ...groupRows.map((g) => g.id)]) : new Set([...groups].filter((id) => !groupRows.some((g) => g.id === id))))} />
                                        </th>
                                        <th className="px-2 py-2">Group Name</th>
                                        <th className="px-3 py-2 text-right">Total Guests</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {groupRows.length === 0 ? (
                                        <tr><td colSpan={3} className="px-3 py-6 text-center text-muted-foreground">{allGroups.length ? "No groups match." : "No groups on this event's guests. Use By Individuals."}</td></tr>
                                    ) : groupRows.map((g) => (
                                        <tr key={g.id} className="border-t border-border" data-group={g.name}>
                                            <td className="px-3 py-2"><Checkbox aria-label={`Select ${g.name}`} checked={groups.has(g.id)} onCheckedChange={(v) => setGroups(toggleSet(groups, g.id, v === true))} /></td>
                                            <td className="px-2 py-2">
                                                <span className="flex items-center gap-2.5 font-semibold text-foreground">
                                                    <span className="grid size-7 place-items-center rounded-full" style={{ backgroundColor: `${g.color || "#E91E63"}22`, color: g.color || "#E91E63" }}><Users className="size-3.5" /></span>
                                                    {g.name}
                                                </span>
                                            </td>
                                            <td className="px-3 py-2 text-right font-semibold">
                                                {who === "both" ? g.guest_count : `${guests.filter((x) => x.group?.id === g.id && inAudience(x)).length} of ${g.guest_count}`}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="max-h-[420px] overflow-auto rounded-lg border border-border">
                            <table className="w-full text-[12.5px]">
                                <thead className="sticky top-0 bg-muted/60 text-left text-[11.5px] font-semibold text-muted-foreground backdrop-blur">
                                    <tr>
                                        <th className="w-10 px-3 py-2">
                                            <Checkbox aria-label="Select all guests" checked={guestRows.length > 0 && guestRows.every((g) => picked.has(g.id))}
                                                onCheckedChange={(v) => setPicked(v === true ? new Set([...picked, ...guestRows.map((g) => g.id)]) : new Set([...picked].filter((id) => !guestRows.some((g) => g.id === id))))} />
                                        </th>
                                        <th className="px-2 py-2">Guest Name</th>
                                        <th className="px-2 py-2">Type</th>
                                        <th className="px-2 py-2">Contact</th>
                                        <th className="px-2 py-2">Group</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {guestRows.length === 0 ? (
                                        <tr><td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">No guests match.</td></tr>
                                    ) : guestRows.map((g) => (
                                        <tr key={g.id} className={cn("border-t border-border", !reachableFor(g) && "opacity-60")} data-guest={g.name}>
                                            <td className="px-3 py-2"><Checkbox aria-label={`Select ${g.name}`} checked={picked.has(g.id) || (!!g.group && groups.has(g.group.id))} disabled={!!g.group && groups.has(g.group.id)}
                                                onCheckedChange={(v) => setPicked(toggleSet(picked, g.id, v === true))} /></td>
                                            <td className="px-2 py-2">
                                                <span className="flex items-center gap-2 font-semibold text-foreground">
                                                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-[10.5px] font-bold text-primary">{initials(g.name)}</span>
                                                    <span className="truncate">{g.name}</span>
                                                </span>
                                            </td>
                                            <td className="px-2 py-2">
                                                {g.registered
                                                    ? <span className="whitespace-nowrap rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">Participant</span>
                                                    : <span className="whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">Guest</span>}
                                            </td>
                                            <td className="px-2 py-2 text-muted-foreground">
                                                <span className="flex flex-col gap-0.5">
                                                    {!picks.length && <span>—</span>}
                                                    {picks.map((ch) => ch === "in_app" ? (
                                                        <span key={ch} className="flex items-center gap-1.5"><Smartphone className="size-3.5" />{g.registered ? "App account" : "Not registered"}</span>
                                                    ) : ch === "email" ? (
                                                        <span key={ch} className="flex items-center gap-1.5"><Mail className="size-3.5" />{g.email || "No email"}</span>
                                                    ) : (
                                                        <span key={ch} className="flex items-center gap-1.5"><FontAwesomeIcon icon={faWhatsapp} className="!size-3.5 text-emerald-500" />{[g.dial_code, g.whatsapp || g.mobile].filter(Boolean).join(" ") || "No number"}</span>
                                                    ))}
                                                </span>
                                            </td>
                                            <td className="px-2 py-2">
                                                {g.group ? <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ backgroundColor: `${g.group.color || "#2457D6"}1A`, color: g.group.color || "#2457D6" }}>{g.group.name}</span> : <span className="text-muted-foreground">—</span>}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
                {picks.length > 0 && selectedIds.size > 0 && willReach < selectedIds.size && (
                    <p className="text-[11.5px] text-amber-600" data-skip-note>
                        {[
                            outOfAudience ? `${outOfAudience} selected ${outOfAudience === 1 ? "is" : "are"} not ${who === "participant" ? "registered in the app" : "a new guest"}` : "",
                            noContact ? `${noContact} can't be reached on ${picks.length === 1 ? "this channel" : "any chosen channel"} (no ${picks.map((ch) => (ch === "email" ? "email address" : ch === "in_app" ? "app account" : "mobile number")).join(" / ")})` : "",
                        ].filter(Boolean).join("; ")} — {selectedIds.size - willReach === 1 ? "this guest" : "these guests"} will be skipped.
                    </p>
                )}
            </section>

            {/* ── Channels + messages (left) ───────────────────────────── */}
            <section className="order-1 flex min-w-0 flex-col gap-4 rounded-xl border border-border bg-card p-5">
                <div>
                    <p className="mb-2 text-[15px] font-bold text-foreground">Select Sharing Channels <span className="text-destructive">*</span> <span className="text-[12px] font-normal text-muted-foreground">— pick one or more</span></p>
                    <div className={cn("grid gap-3", channels.length >= 2 && "sm:grid-cols-2")} role="group" aria-label="Sharing channels">
                        {([
                            { v: "whatsapp", title: "WhatsApp", text: "Send instantly via WhatsApp", icon: <FontAwesomeIcon icon={faWhatsapp} className="!size-6 text-emerald-500" />, tint: "bg-emerald-50 dark:bg-emerald-500/10" },
                            { v: "email", title: "Email", text: "Send a formatted invitation via email", icon: <Mail className="size-6 text-sky-600" />, tint: "bg-sky-50 dark:bg-sky-500/10" },
                            { v: "in_app", title: "In App", text: "To their EventInvit app, with a push", icon: <Smartphone className="size-6 text-violet-600" />, tint: "bg-violet-50 dark:bg-violet-500/10" },
                        ] as const).filter((c) => channels.includes(c.v)).sort((a, b) => channels.indexOf(a.v) - channels.indexOf(b.v)).map((c) => (
                            <button key={c.v} type="button" role="checkbox" aria-checked={chosen.includes(c.v)} data-channel={c.v} onClick={() => toggleChannel(c.v)}
                                className={cn("relative flex items-center gap-3 rounded-xl border p-3 text-left transition",
                                    chosen.includes(c.v) ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50")}>
                                <span className={cn("grid size-11 shrink-0 place-items-center rounded-lg", c.tint)}>{c.icon}</span>
                                <span className="min-w-0">
                                    <span className="block text-[14px] font-bold text-foreground">{c.title}</span>
                                    <span className="block text-[11.5px] text-muted-foreground">{c.text}</span>
                                </span>
                                <span className={cn("absolute right-3 top-3 grid size-5 place-items-center rounded-md border-2", chosen.includes(c.v) ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40")}>
                                    {chosen.includes(c.v) && <Check className="size-3" />}
                                </span>
                            </button>
                        ))}
                    </div>
                </div>

                {/* ── One editor per chosen channel, as tabs (Jamal, 2026-12-15) ── */}
                <div>
                    <p className="mb-1.5 text-[14px] font-bold text-foreground">Invitation Message <span className="text-destructive">*</span></p>
                    {!openTab ? (
                        <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-[12.5px] text-muted-foreground">Pick a channel above to write its message.</p>
                    ) : (
                        <>
                            <div className="mb-3 flex gap-1 border-b border-border" role="tablist" aria-label="Message per channel">
                                {picks.map((ch) => (
                                    <button key={ch} type="button" role="tab" aria-selected={openTab === ch} data-message-tab={ch} onClick={() => setTab(ch)}
                                        className={cn("-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-[13px] font-semibold transition",
                                            openTab === ch ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>
                                        {ch === "email" ? <Mail className="size-4" /> : <Smartphone className="size-4" />}{CHANNEL_NAME[ch]}
                                    </button>
                                ))}
                            </div>

                            {openTab === "email" ? (
                                <div className="flex flex-col gap-3" data-editor="email">
                                    <div>
                                        <p className="mb-1.5 text-[13px] font-semibold text-foreground">Email Subject <span className="text-destructive">*</span></p>
                                        <Input value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} className="h-10 text-[13px]" aria-label="Email subject" />
                                    </div>
                                    <div>
                                        <p className="mb-1.5 text-[13px] font-semibold text-foreground">Email Message <span className="text-[11.5px] font-normal text-muted-foreground">— use HTML to see or edit the code</span></p>
                                        <RichTextEditor ref={emailEditor} value={emailMessage} onChange={setEmailMessage} variant="compact" minHeight={220}
                                            customButtons={<PlaceholderMenu onPick={(tok) => emailEditor.current?.insertTextAtCursor(tok)} />} />
                                    </div>
                                </div>
                            ) : (
                                <div className="overflow-hidden rounded-xl border border-primary/40" data-editor="in_app">
                                    <div className="flex flex-wrap items-center gap-0.5 border-b border-border bg-muted/30 px-2 py-1.5">
                                        <Tool label="Undo" onClick={() => history("undo")}><Undo2 className="size-4" /></Tool>
                                        <Tool label="Redo" onClick={() => history("redo")}><Redo2 className="size-4" /></Tool>
                                        <span className="mx-1 h-5 w-px bg-border" />
                                        <Tool label="Bulleted list" onClick={() => linePrefix(false)}><List className="size-4" /></Tool>
                                        <Tool label="Numbered list" onClick={() => linePrefix(true)}><ListOrdered className="size-4" /></Tool>
                                        <Tool label="Insert invitation link" onClick={() => insert("{invitation_link}")}><Link2 className="size-4" /></Tool>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <button type="button" aria-label="Emoji" className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"><Smile className="size-4" /></button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent className="grid w-48 grid-cols-6 gap-1 p-2">
                                                {EMOJI.map((e) => (
                                                    <button key={e} type="button" className="grid size-7 place-items-center rounded hover:bg-muted" onClick={() => insert(e)}>{e}</button>
                                                ))}
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                        <span className="mx-1 h-5 w-px bg-border" />
                                        <PlaceholderMenu onPick={(tok) => insert(tok)} />
                                    </div>
                                    <textarea ref={box} value={message} maxLength={MAX_CHARS} onChange={(e) => setMessage(e.target.value)} rows={7}
                                        aria-label="In App message" className="block w-full resize-y bg-transparent px-4 py-3 text-[13.5px] leading-relaxed outline-none" />
                                    <div className="flex justify-between border-t border-border bg-muted/20 px-4 py-1.5 text-[11.5px] text-muted-foreground">
                                        <span>Title in the app: You&apos;re invited — {event.name}</span>
                                        <span>Characters: {message.length} / {MAX_CHARS}</span>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <label className="flex h-10 items-center gap-2.5 rounded-lg border border-border px-3 text-[13px] font-semibold">
                        <CalendarDays className="size-4 text-primary" />Schedule for Later
                        <Switch checked={schedule} onCheckedChange={setSchedule} aria-label="Schedule for later" />
                    </label>
                    <label className={cn("flex h-10 items-center gap-2 rounded-lg border border-border px-3", !schedule && "opacity-50")}>
                        <CalendarDays className="size-4 text-muted-foreground" />
                        <input type="date" value={date} min={todayISO()} disabled={!schedule} onChange={(e) => setDate(e.target.value)} className="bg-transparent text-[13px] outline-none" aria-label="Schedule date" />
                    </label>
                    <label className={cn("flex h-10 items-center gap-2 rounded-lg border border-border px-3", !schedule && "opacity-50")}>
                        <Clock className="size-4 text-muted-foreground" />
                        <input type="time" value={time} disabled={!schedule} onChange={(e) => setTime(e.target.value)} className="bg-transparent text-[13px] outline-none" aria-label="Schedule time" />
                    </label>
                </div>

                {hasEmail && (
                    <p className="rounded-lg bg-emerald-50 px-3 py-2 text-[11.5px] text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                        Each guest gets this email with their own name and your event details filled in{schedule ? " at the time you choose" : ""}.
                    </p>
                )}
                {picks.includes("in_app") && (
                    <p className="rounded-lg bg-violet-50 px-3 py-2 text-[11.5px] text-violet-800 dark:bg-violet-500/10 dark:text-violet-300">
                        Goes to each registered guest&apos;s EventInvit app (Notifications) with a push to their phone{schedule ? " at the time you choose" : ""}. Tapping it opens the invitation. Guests without the app are skipped.
                    </p>
                )}

                <div className="mt-auto flex flex-wrap gap-2.5 border-t border-border pt-4">
                    <Button variant="outline" className="h-10 text-[13px]" disabled={!picks.length} onClick={() => setPreview(true)}>
                        <Eye className="size-4" />{picks.length === 1 && hasEmail ? "Preview Email" : "Preview Message"}
                    </Button>
                    <Button variant="outline" className="h-10 text-[13px]" onClick={saveDraft}><Download className="size-4" />Save Draft</Button>
                    <Button className="ml-auto h-10 px-5 text-[13px] font-semibold" disabled={send.isPending || !selectedIds.size || !picks.length} onClick={submit}>
                        {send.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                        {send.isPending ? "Sending..." : schedule ? "Schedule Invitation" : "Send Invitation"}
                    </Button>
                </div>
            </section>
            </div>
            )}

            <Dialog open={!!emptyWho} onOpenChange={(o) => { if (!o) setEmptyWho(null); }}>
                <DialogContent className="sm:max-w-sm" data-empty-audience>
                    <div className="flex flex-col items-center gap-3 text-center">
                        <span className="grid size-14 place-items-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-500/10"><Users className="size-7" /></span>
                        <DialogTitle className="text-[16px]">
                            {emptyWho === "participant" ? "No participants" : "No guests"}
                        </DialogTitle>
                        <DialogDescription className="text-[13px]">
                            {emptyWho === "participant"
                                ? "There are no registered participants in your guest list for this event."
                                : emptyWho === "guest"
                                    ? "There are no guests (not registered) in your guest list for this event."
                                    : "There are no guests in your guest list for this event."}
                        </DialogDescription>
                        <Button className="mt-1 h-10 w-full text-[13px] font-semibold" onClick={() => setEmptyWho(null)}>Okay</Button>
                    </div>
                </DialogContent>
            </Dialog>

            <Dialog open={preview} onOpenChange={setPreview}>
                <DialogContent className="sm:max-w-md">
                    <DialogTitle className="text-[15px]">Message preview</DialogTitle>
                    <DialogDescription className="text-[12px]">As {sample} would read it on {picks.map((ch) => CHANNEL_NAME[ch]).join(", ")}.</DialogDescription>
                    <div className="flex max-h-[65vh] flex-col gap-4 overflow-y-auto">
                        {picks.map((ch) => (
                            <div key={ch} className="flex flex-col gap-1.5">
                                <p className="text-[12px] font-bold uppercase tracking-wide text-muted-foreground">{CHANNEL_NAME[ch]}</p>
                                {ch === "email" && <p className="text-[13px]"><span className="text-muted-foreground">Subject: </span><span className="font-semibold">{subject}</span></p>}
                                {ch === "in_app" && <p className="text-[13px] font-semibold">You&apos;re invited — {event.name}</p>}
                                {ch === "email" ? (
                                    <div className="email-preview rounded-xl border border-border bg-muted/30 p-3 text-[13px] leading-relaxed [overflow-wrap:anywhere] [&_a]:text-primary [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:min-h-[1em] [&_ul]:list-disc [&_ul]:pl-5"
                                        dangerouslySetInnerHTML={{ __html: renderInviteHtml(emailMessage, event, sample, link, code) }} />
                                ) : (
                                    <div className={cn("whitespace-pre-wrap [overflow-wrap:anywhere] rounded-xl p-3 text-[13px] leading-relaxed", ch === "whatsapp" ? "bg-[#DCF8C6] text-neutral-900" : "border border-border bg-muted/30")}>
                                        {renderInvite(message, event, sample, link, code)}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

/** The Placeholders dropdown: click to insert at the cursor, or copy. Used by both editors. */
function PlaceholderMenu({ onPick }: { onPick: (token: string) => void }) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button type="button" className="flex h-8 items-center gap-1 rounded-md px-2 text-[12px] font-semibold text-foreground hover:bg-muted">
                    <Braces className="size-4" />Placeholders<ChevronDown className="size-3.5" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-80 w-80 overflow-y-auto">
                <p className="px-2 pb-1 pt-1.5 text-[11px] text-muted-foreground">Click to insert, or copy</p>
                {PLACEHOLDERS.map((p) => (
                    <DropdownMenuItem key={p.token} onClick={() => onPick(p.token)} className="gap-2 text-[12.5px]" data-placeholder={p.token}>
                        <span className="min-w-0 flex-1">
                            <span className="block font-mono text-primary">{p.token}</span>
                            <span className="block text-[11.5px] text-muted-foreground">{p.label}</span>
                        </span>
                        <button
                            type="button"
                            aria-label={`Copy ${p.token}`}
                            title="Copy"
                            className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-background hover:text-primary"
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                navigator.clipboard?.writeText(p.token).then(
                                    () => toast.success(`${p.token} copied`),
                                    () => toast.error("Could not copy"),
                                );
                            }}
                        >
                            <Copy className="size-3.5" />
                        </button>
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function Tool({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
    return (
        <button type="button" aria-label={label} title={label} onClick={onClick}
            className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
            {children}
        </button>
    );
}

/** After Send (design 04_0): what was saved, and where to go next. */
export function SentScreen({
    result, onAnother, onView,
}: { result: SendInvitationResult; onAnother: () => void; onView: () => void }) {
    // The server always returns one of the two (sent_at now, or scheduled_at).
    const when = new Date(result.scheduled_at ?? result.sent_at ?? "");
    const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const h = when.getHours();
    const scheduled = result.status === "scheduled";
    const sentChannels = result.channels?.length ? result.channels : [result.channel];
    // Email and In App are delivered for real; WhatsApp is only saved for now.
    const real = sentChannels.filter((c) => c !== "whatsapp");
    const isEmail = real.length > 0;
    const hasWhatsapp = sentChannels.includes("whatsapp");
    const realWord = real.map((c) => (c === "in_app" ? "sent to their app" : "emailed")).join(" and ");
    const failed = result.failed ?? 0;
    return (
        <section className="flex flex-col items-center gap-5 rounded-xl border border-border bg-gradient-to-b from-card to-primary/5 px-5 py-10 text-center">
            <div className="relative">
                <span className="grid size-28 place-items-center rounded-3xl bg-primary text-primary-foreground shadow-lg"><Mail className="size-14" /></span>
                <span className="absolute -right-3 -top-3 grid size-11 place-items-center rounded-full bg-emerald-500 text-white shadow"><Check className="size-6" /></span>
            </div>
            <div>
                <h2 className="text-[26px] font-bold text-foreground">{scheduled ? "Invitation Scheduled!" : "Invitation Sent Successfully!"}</h2>
                <p className="mt-1 text-[14px] text-muted-foreground">
                    {scheduled
                        ? `Your invitation is scheduled for the selected guests${isEmail ? ` and is ${realWord} at that time` : ""}.`
                        : isEmail
                            ? `Your invitation reached ${result.recipients} guest${result.recipients === 1 ? "" : "s"}: ${real.map((c) => `${result.by_channel?.[c]?.delivered ?? 0} by ${CHANNEL_NAME[c]}`).join(", ")}.`
                            : "Your event invitation has been saved for the selected guests."}
                </p>
                {isEmail && !scheduled && failed > 0 && (
                    <p className="mx-auto mt-2 max-w-lg text-[12px] text-destructive">
                        {failed} invitation{failed === 1 ? "" : "s"} could not be sent. You can resend {failed === 1 ? "it" : "them"} from the invitation list.
                    </p>
                )}
                {hasWhatsapp && (
                    <p className="mx-auto mt-2 max-w-lg text-[12px] text-amber-700 dark:text-amber-300">
                        WhatsApp is not connected yet — it reaches the guests once it is.
                    </p>
                )}
            </div>
            <div className="grid w-full max-w-3xl grid-cols-2 gap-4 rounded-xl border border-primary/20 bg-card p-4 text-left md:grid-cols-4">
                <Stat icon={<Users className="size-6" />} label="Recipients" value={`${result.recipients} Guest${result.recipients === 1 ? "" : "s"}`} />
                <Stat icon={<Send className="size-6" />} label="Delivery Channel" value={sentChannels.map((c) => CHANNEL_NAME[c] ?? c).join(", ")} />
                <Stat icon={<CalendarDays className="size-6" />} label={scheduled ? "Scheduled For" : "Sent On"} value={`${when.getDate()} ${MONTHS[when.getMonth()]} ${when.getFullYear()}`} />
                <Stat icon={<Clock className="size-6" />} label={scheduled ? "At" : "Sent At"} value={`${String(h % 12 || 12).padStart(2, "0")}:${String(when.getMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`} />
            </div>
            <div className="flex flex-wrap justify-center gap-3">
                {/* Jamal: "Return to Dashboard" = the invitation list page (Track step). */}
                <Button variant="outline" className="h-11 px-5 text-[13.5px]" onClick={onView}><Home className="size-4" />Return to Dashboard</Button>
                <Button variant="outline" className="h-11 px-5 text-[13.5px]" onClick={onAnother}><Plus className="size-4" />Send Another Invitation</Button>
                <Button className="h-11 px-6 text-[13.5px] font-semibold" onClick={onView}><FileText className="size-4" />View Invitations</Button>
            </div>
        </section>
    );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
    return (
        <div className="flex items-center gap-3">
            <span className="text-primary">{icon}</span>
            <span>
                <span className="block text-[12px] text-muted-foreground">{label}</span>
                <span className="block text-[16px] font-bold text-foreground">{value}</span>
            </span>
        </div>
    );
}
