import type { ClientEvent } from "@/hooks/use-client-events";
import type { InAppPayload, InvitationCampaignDetail, InviteAudience, InviteDestination, PushPayload } from "@/hooks/use-invitation-sends";
import { hostsOf, prettyDate, prettyTime } from "./shared";

/**
 * Send Invitation (Jamal's mockups, 2026-12-15): ONE channel per send —
 * 1 Channel → 2 Template → 3 Customize → 4 Guests → 5 Review & Send.
 * This file is the send's state ("compose") and the text helpers every step
 * shares: placeholders, the per-channel defaults, time zones.
 */

/** The channels that send. WhatsApp only when the server has it switched on (else "Coming soon"); its wording is fixed by Meta. */
export type FlowChannel = "email" | "whatsapp" | "in_app" | "push";
export const CHANNEL_LABEL: Record<FlowChannel, string> = { email: "Email", whatsapp: "WhatsApp", in_app: "In-App Notification", push: "Push Notification" };
export const CHANNEL_SHORT: Record<FlowChannel, string> = { email: "Email", whatsapp: "WhatsApp", in_app: "In-App", push: "Push" };

/* ── Placeholders ─────────────────────────────────────────────────────── */

interface Ctx { event: ClientEvent; guestName: string; link: string; code: string }
const t = (v?: string | null) => (v ?? "").trim();
/** Every value a message can use (the backend fills the same ones per guest). */
export const PLACEHOLDERS: { token: string; label: string; value: (c: Ctx) => string }[] = [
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
/** The chips under each editor (the rest are in the Insert Variable list). */
export const QUICK_TOKENS = ["{guest_name}", "{event_name}", "{event_date}", "{event_time}", "{venue_name}"];

const valuesFor = (event: ClientEvent, guestName: string, link: string, code: string) =>
    new Map(PLACEHOLDERS.map((p) => [p.token, p.value({ event, guestName, link, code })]));

/** A message as one guest reads it: a line whose placeholders are all empty is left out (same as the server). */
export const renderInvite = (text: string, event: ClientEvent, guestName: string, link: string, code = "") => {
    const values = valuesFor(event, guestName, link, code);
    const hosts = values.get("{couple_names}");
    return text.split("\n").flatMap((raw) => {
        const line = hosts ? raw : raw.replace(/\s+of\s+\{couple_names\}/g, "");
        const used = line.match(/\{[a-z_]+\}/g)?.filter((tok) => values.has(tok)) ?? [];
        if (used.length && used.every((tok) => !values.get(tok))) return [];
        return [line.replace(/\{[a-z_]+\}/g, (tok) => (values.has(tok) ? values.get(tok)! : tok))];
    }).join("\n");
};
/** One line (title / short message): placeholders filled, spaces folded. */
export const renderLine = (text: string, event: ClientEvent, guestName: string, link: string, code = "") =>
    renderInvite(text, event, guestName, link, code).replace(/\s+/g, " ").trim();

/** The editor writes every space as &nbsp; (lines would not wrap in a mail client); cleaned on preview and send. */
export const cleanSpaces = (html: string) => html.replace(/&nbsp;/g, " ");
export const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** renderInvite for the email HTML (same rules as the server), for the preview. Show it with SafeHtml / cleanHtml only. */
export const renderInviteHtml = (html: string, event: ClientEvent, guestName: string, link: string, code = "") => {
    const values = valuesFor(event, guestName, link, code);
    const hosts = values.get("{couple_names}");
    return cleanSpaces(html).split(/(?<=<\/p>|<\/li>|<br\s*\/?>)/i).map((raw) => {
        const chunk = hosts ? raw : raw.replace(/\s+of\s+\{couple_names\}/g, "");
        const used = chunk.match(/\{[a-z_]+\}/g)?.filter((tok) => values.has(tok)) ?? [];
        if (used.length && used.every((tok) => !values.get(tok))) return "";
        return chunk.replace(/\{[a-z_]+\}/g, (tok) => (values.has(tok) ? escHtml(values.get(tok)!) : tok));
    }).join("");
};

/* ── The send's state ─────────────────────────────────────────────────── */

export const GREETINGS = ["Dear {guest_name},", "Hello {guest_name},", "Hi {guest_name},", "Dear Guest,"] as const;
export const NO_GREETING = "none";

export interface EmailCompose { subject: string; greeting: string; body: string }
export interface InAppCompose extends InAppPayload { message: string }
export interface PushCompose extends PushPayload { message: string }

export interface Compose {
    channel: FlowChannel | null;
    email: EmailCompose;
    in_app: InAppCompose;
    push: PushCompose;
    /** Step 4: Send To, and the guests ticked. */
    who: InviteAudience | null;
    guests: number[];
    /** Step 5: the name shown in Invitation History ('' = the automatic "Email Invitation – 15 Dec 2026"). */
    campaign_name: string;
}

export const EVENT_DETAILS_HTML = "<p><strong>Date:</strong> {event_date}</p><p><strong>Time:</strong> {event_time}</p><p><strong>Venue:</strong> {venue_name}</p><p>{venue_address}</p>";

export const defaultCompose = (event: ClientEvent): Compose => ({
    channel: null,
    email: {
        subject: "You're Invited – {event_name} on {event_date}",
        greeting: GREETINGS[0],
        body: [
            "<p>We are delighted to invite you to the <strong>{event_name}</strong> of <strong>{couple_names}</strong>. Your presence will make our special day even more memorable.</p>",
            EVENT_DETAILS_HTML,
            "<p>We look forward to celebrating this joyous occasion with you.</p>",
            "<p>Warm regards,</p><p>{couple_names}</p>",
        ].join(""),
    },
    in_app: {
        title: "You're Invited to {event_name}",
        short_message: "Join us for our special day!",
        message: "Dear {guest_name},\nWe are delighted to invite you to the {event_name} of {couple_names}.\nPlease join us on {event_date} at {event_time} at {venue_name}.\nWe look forward to celebrating this joyous occasion with you.",
        image: "card",
        button_label: "View Invitation",
        destination: "invitation",
    },
    push: {
        title: event.name ? "{event_name}" : "You're invited",
        message: "Dear {guest_name}, we are delighted to invite you to the {event_name}. Join us on {event_date} at {venue_name}.",
        image: "card",
        destination: "event_details",
        sound: true,
        badge: true,
    },
    who: null,
    guests: [],
    campaign_name: "",
});

/** The name a send gets when the host leaves Campaign Name as it is. */
export const autoCampaignName = (channel: FlowChannel, when = new Date()) =>
    `${CHANNEL_SHORT[channel]} Invitation – ${when.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`;

/**
 * Edit & Send Again (Invitation History): the wizard filled from a past send —
 * same channel, message, fields, guests and name; the host edits, then it goes
 * as a NEW send. An email's greeting line is split back off its message.
 */
export const composeFromCampaign = (event: ClientEvent, d: InvitationCampaignDetail): Compose => {
    const base = defaultCompose(event);
    const channel = d.channel;
    const p = d.payload ?? {};
    const c: Compose = { ...base, channel, who: channel === "email" || channel === "whatsapp" ? "both" : "participant", guests: d.guest_ids, campaign_name: d.name };
    if (channel === "email") {
        const m = /^<p>([^<]*)<\/p>/.exec(d.message);
        const g = m ? m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'") : "";
        const known = (GREETINGS as readonly string[]).includes(g);
        c.email = { subject: d.subject ?? base.email.subject, greeting: known ? g : NO_GREETING, body: known && m ? d.message.slice(m[0].length) : d.message };
    } else if (channel === "in_app") {
        c.in_app = {
            title: p.title ?? base.in_app.title, short_message: p.short_message ?? "", message: d.message,
            image: p.image ?? "", button_label: p.button_label ?? "", destination: (p.destination as InviteDestination) ?? base.in_app.destination,
        };
    } else if (channel === "push") {
        c.push = {
            title: p.title ?? base.push.title, message: d.message, image: p.image ?? "",
            destination: (p.destination as InviteDestination) ?? base.push.destination, sound: p.sound !== false, badge: p.badge !== false,
        };
    }
    return c;
};

/** The email as sent: the greeting line, then the message. */
export const emailHtml = (e: EmailCompose) =>
    `${e.greeting && e.greeting !== NO_GREETING ? `<p>${escHtml(e.greeting)}</p>` : ""}${cleanSpaces(e.body)}`;

/** Has the message been changed from the defaults? (Review: "Customized" or "Default".) */
export const isCustomized = (c: Compose, event: ClientEvent) => {
    if (!c.channel || c.channel === "whatsapp") return false;
    const d = defaultCompose(event);
    return JSON.stringify(c[c.channel]) !== JSON.stringify(d[c.channel]);
};

const storeKey = (eventId: number) => `invite-compose:${eventId}`;
/** Kept for this browser tab, so a reload on step 3 keeps the message. */
export const loadCompose = (event: ClientEvent): Compose => {
    const base = defaultCompose(event);
    try {
        const raw = window.sessionStorage.getItem(storeKey(event.id));
        if (!raw) return base;
        const saved = JSON.parse(raw) as Partial<Compose>;
        return {
            ...base, ...saved,
            email: { ...base.email, ...saved.email },
            in_app: { ...base.in_app, ...saved.in_app },
            push: { ...base.push, ...saved.push },
        };
    } catch {
        return base;
    }
};
export const saveCompose = (eventId: number, c: Compose) => {
    try { window.sessionStorage.setItem(storeKey(eventId), JSON.stringify(c)); } catch { /* storage full or off */ }
};
export const clearCompose = (eventId: number) => {
    try { window.sessionStorage.removeItem(storeKey(eventId)); } catch { /* ignore */ }
};

/* ── One key per send (no invitation goes out twice) ──────────────────── */

const sendKeyStore = (eventId: number) => `${storeKey(eventId)}:send-key`;
const newKey = () => (typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join(""));

/**
 * The key sent with an invitation: the same one as long as the content is the
 * same, so a double click, a retry after a lost connection or a reload cannot
 * send twice. Anything changed = another content = another key.
 */
export const sendKeyFor = (eventId: number, content: string): string => {
    try {
        const kept = JSON.parse(window.sessionStorage.getItem(sendKeyStore(eventId)) ?? "null") as { key: string; content: string } | null;
        if (kept?.content === content) return kept.key;
    } catch { /* storage off: a new key */ }
    const key = newKey();
    try { window.sessionStorage.setItem(sendKeyStore(eventId), JSON.stringify({ key, content })); } catch { /* ignore */ }
    return key;
};
/** After a finished or a failed send: the next press is a send of its own. */
export const dropSendKey = (eventId: number) => {
    try { window.sessionStorage.removeItem(sendKeyStore(eventId)); } catch { /* ignore */ }
};

/* ── Time zones (Review & Send → Schedule for Later) ──────────────────── */

const ZONES: { tz: string; abbr: string }[] = [
    { tz: "Asia/Kolkata", abbr: "IST" },
    { tz: "Asia/Dubai", abbr: "GST" },
    { tz: "Asia/Riyadh", abbr: "AST" },
    { tz: "Asia/Jakarta", abbr: "WIB" },
    { tz: "Asia/Kuala_Lumpur", abbr: "MYT" },
    { tz: "Asia/Singapore", abbr: "SGT" },
    { tz: "Europe/London", abbr: "UK" },
    { tz: "America/New_York", abbr: "ET" },
    { tz: "America/Los_Angeles", abbr: "PT" },
    { tz: "Australia/Sydney", abbr: "AET" },
    { tz: "UTC", abbr: "UTC" },
];

/** Minutes the zone is ahead of UTC at that moment. */
export const zoneOffset = (ms: number, tz: string) => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
        timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
    const asUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
    return Math.round((asUtc - ms) / 60000);
};
const offsetText = (min: number) => `UTC${min < 0 ? "-" : "+"}${String(Math.floor(Math.abs(min) / 60)).padStart(2, "0")}:${String(Math.abs(min) % 60).padStart(2, "0")}`;

/** Old names some browsers still report. */
const ALIASES: Record<string, string> = { "Asia/Calcutta": "Asia/Kolkata", "Asia/Katmandu": "Asia/Kathmandu", "Asia/Saigon": "Asia/Ho_Chi_Minh", "Asia/Rangoon": "Asia/Yangon" };
/** The browser's own zone, by its current name. */
export const defaultTimeZone = () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    return ALIASES[tz] ?? tz;
};

/** The picker's list: the browser's own zone first, then the common ones. */
export const timeZoneOptions = () => {
    const own = defaultTimeZone();
    const list = ZONES.some((z) => z.tz === own) ? ZONES : [{ tz: own, abbr: own.split("/").pop()!.replace(/_/g, " ") }, ...ZONES];
    const now = Date.now();
    return list.map((z) => ({ value: z.tz, abbr: z.abbr, label: `${z.abbr} (${offsetText(zoneOffset(now, z.tz))})` }));
};
export const zoneAbbr = (tz: string) => ZONES.find((z) => z.tz === tz)?.abbr ?? tz.split("/").pop()!.replace(/_/g, " ");

/** "2026-12-16" + "10:00" in that zone → the instant. */
export const zonedToUtc = (date: string, time: string, tz: string) => {
    const [y, mo, d] = date.split("-").map(Number);
    const [h, mi] = time.split(":").map(Number);
    const guess = Date.UTC(y, mo - 1, d, h, mi);
    let ms = guess - zoneOffset(guess, tz) * 60000;
    ms = guess - zoneOffset(ms, tz) * 60000; // once more, across a DST change
    return new Date(ms);
};

/** Today in that zone (the date picker's minimum). */
export const todayIn = (tz: string) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" })
        .formatToParts(new Date()).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}`;
};
