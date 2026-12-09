"use client";

import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
    ArrowLeft, Bell, CalendarClock, CalendarDays, CircleX, CloudUpload, Eye, FileText, Folder, Image as ImageIcon, Info, Layers, Loader2,
    MessageSquareText, Pencil, Plus, RotateCcw, Send, Smartphone, Trash2, TriangleAlert, Users, XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
    CountTabs, DatePickerField, DeletePopup, FormField, Pager, RowActions, SearchBox, StatusPill, type RowAction,
} from "@/components/module-kit";
import { mediaUrl } from "@/lib/media-url";
import { cn } from "@/lib/utils";
import type { ClientEvent } from "@/hooks/use-client-events";
import {
    uploadPushImage, useCancelPushSchedule, useDeletePush, usePushAudiences, usePushNotification, usePushNotifications,
    useReschedulePush, useRetryPush, useSavePushNotification, useSendPushTest, useTestDevices,
    type PushNotification, type PushNotificationInput, type PushStatus,
} from "@/hooks/use-push-notifications";
import { Empty, PanelLoading } from "../module-ui";
import {
    AudiencePill, ConfirmPopup, PhonePreview, nextSlot, PinkSection, PushHeader, STATUS_PILL, ZONES, dayWords, instantWords,
    scheduleWords, todayKey, usePushNav, zoneShort,
} from "./push-ui";

/**
 * Push Notifications — client portal → event (Jamal's mockup, 2026-12-04). List with status tabs
 * and filters, Create / Edit, View Details, Send Test, Reschedule, Cancel Schedule, Retry, Delete.
 * Sending goes through the backend's event notification engine and the admin portal's Firebase
 * (FCM) config. Decisions: no Duplicate; image = normal upload; Groups = the saved Audiences.
 */

const TITLE_MAX = 50;
const MESSAGE_MAX = 150;
const PAGE_SIZE = 10;

type Tab = "all" | "draft" | "scheduled" | "sent" | "failed";
const tabOf = (s: PushStatus): Tab => (s === "sending" ? "sent" : s);

const audienceLabel = (n: PushNotification) => {
    if (n.audience === "audience") return n.audience_name ?? "Audience";
    if (n.audience === "specific") return "Selected Guests";
    if (n.audience === "groups") return "Guest Groups";
    return "All Guests";
};

const whenOf = (n: PushNotification) => {
    if (n.status === "scheduled") return { icon: CalendarDays, text: scheduleWords(n.scheduled_date, n.scheduled_time, n.timezone).replace(/ [A-Z]{2,4}$/, "") };
    if (n.status === "sent" || n.status === "sending") return { icon: Send, text: instantWords(n.sent_at) };
    if (n.status === "failed") return { icon: CircleX, text: instantWords(n.sent_at ?? n.created_at) };
    return { icon: FileText, text: "—" };
};

export function PushNotificationsPanel({ event }: { event: ClientEvent }) {
    const nav = usePushNav();
    if (nav.view === "create") return <PushForm event={event} id={null} />;
    if (nav.view === "edit" && nav.id) return <PushForm event={event} id={nav.id} />;
    if (nav.view === "detail" && nav.id) return <PushDetail event={event} id={nav.id} />;
    return <PushList event={event} />;
}

/* ── List ───────────────────────────────────────────────────────────────── */

function PushList({ event }: { event: ClientEvent }) {
    const nav = usePushNav();
    const query = usePushNotifications(event.id);
    const audiences = usePushAudiences(event.id).data?.audiences ?? [];
    const [tab, setTab] = useState<Tab>("all");
    const [search, setSearch] = useState("");
    const [aud, setAud] = useState("any");
    const [status, setStatus] = useState<"any" | Tab>("any");
    const [range, setRange] = useState("any");
    const [page, setPage] = useState(1);
    const [picked, setPicked] = useState<number[]>([]);
    const [testing, setTesting] = useState<PushNotification | null>(null);
    const [moving, setMoving] = useState<PushNotification | null>(null);
    const [cancelling, setCancelling] = useState<PushNotification | null>(null);
    const [deleting, setDeleting] = useState<PushNotification | null>(null);
    const cancel = useCancelPushSchedule(event.id, () => setCancelling(null));
    const retry = useRetryPush(event.id);
    const remove = useDeletePush(event.id, () => setDeleting(null));

    const rows = useMemo(() => query.data?.notifications ?? [], [query.data]);
    const [now] = useState(() => Date.now());
    const counts = useMemo(() => {
        const c: Record<Tab, number> = { all: rows.length, draft: 0, scheduled: 0, sent: 0, failed: 0 };
        for (const r of rows) c[tabOf(r.status)] += 1;
        return c;
    }, [rows]);

    const shown = useMemo(() => {
        const q = search.trim().toLowerCase();
        const day = 86_400_000;
        return rows.filter((r) => {
            if (tab !== "all" && tabOf(r.status) !== tab) return false;
            if (status !== "any" && tabOf(r.status) !== status) return false;
            if (aud !== "any" && (aud === "all" ? r.audience !== "all" : String(r.audience_id) !== aud)) return false;
            if (q && !`${r.title} ${r.message}`.toLowerCase().includes(q)) return false;
            if (range !== "any") {
                const at = new Date(r.scheduled_at ?? r.sent_at ?? r.created_at).getTime();
                if (range === "upcoming" && !(at >= now && at <= now + 7 * day)) return false;
                if (range === "past7" && !(at <= now && at >= now - 7 * day)) return false;
                if (range === "past30" && !(at <= now && at >= now - 30 * day)) return false;
            }
            return true;
        });
    }, [rows, tab, status, aud, search, range, now]);

    if (query.isLoading) return <PanelLoading />;
    if (query.isError) return <Empty title="Could not load the notifications">Please try again in a moment.</Empty>;

    const pageRows = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const allPicked = pageRows.length > 0 && pageRows.every((r) => picked.includes(r.id));

    const menu = (n: PushNotification): RowAction[] => {
        const view = { label: "View Details", icon: Eye, onClick: () => nav.go({ view: "detail", id: n.id }) };
        const edit = { label: "Edit Notification", icon: Pencil, onClick: () => nav.go({ view: "edit", id: n.id }) };
        const test = { label: "Send Test Notification", icon: Send, onClick: () => setTesting(n) };
        if (n.status === "scheduled") {
            return [view, edit, test,
                { label: "Reschedule", icon: CalendarClock, onClick: () => setMoving(n) },
                { label: "Cancel Schedule", icon: XCircle, onClick: () => setCancelling(n), danger: true }];
        }
        if (n.status === "draft") return [view, edit, test, { label: "Delete", icon: Trash2, onClick: () => setDeleting(n), danger: true }];
        if (n.status === "failed") return [view, edit, { label: "Retry", icon: RotateCcw, onClick: () => retry.mutate(n.id) }];
        return [view];
    };
    const editable = (n: PushNotification) => ["draft", "scheduled", "failed"].includes(n.status);

    const TABS: { value: Tab; label: string; icon: typeof Bell }[] = [
        { value: "all", label: "All", icon: Layers },
        { value: "draft", label: "Drafts", icon: FileText },
        { value: "scheduled", label: "Scheduled", icon: CalendarDays },
        { value: "sent", label: "Sent", icon: Send },
        { value: "failed", label: "Failed", icon: CircleX },
    ];

    return (
        <div className="flex flex-col gap-4">
            <PushHeader icon={Bell} title="Push Notifications" subtitle="Create, schedule and manage push notifications for your event." />

            <CountTabs stretch={false} value={tab} onChange={(v) => { setTab(v); setPage(1); }}
                tabs={TABS.map((t) => ({ value: t.value, label: t.label, icon: t.icon, count: counts[t.value] }))} />

            <div className="flex flex-wrap items-end gap-3">
                <SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search notifications..." className="max-w-md" />
                <Filter label="Audience" value={aud} onChange={(v) => { setAud(v); setPage(1); }}
                    options={[{ value: "any", label: "All Audiences" }, { value: "all", label: "All Guests" },
                        ...audiences.filter((a) => !a.is_default).map((a) => ({ value: String(a.id), label: a.name }))]} />
                <Filter label="Status" value={status} onChange={(v) => { setStatus(v as "any" | Tab); setPage(1); }}
                    options={[{ value: "any", label: "All Status" }, { value: "draft", label: "Draft" }, { value: "scheduled", label: "Scheduled" },
                        { value: "sent", label: "Sent" }, { value: "failed", label: "Failed" }]} />
                <Filter label="Date Range" value={range} onChange={(v) => { setRange(v); setPage(1); }}
                    options={[{ value: "any", label: "All Dates" }, { value: "upcoming", label: "Next 7 days" },
                        { value: "past7", label: "Last 7 days" }, { value: "past30", label: "Last 30 days" }]} />
                <Button className="ml-auto" onClick={() => nav.go({ view: "create", id: null })}><Plus className="size-4" /> Create Notification</Button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-border bg-card">
                <table className="w-full min-w-[860px] text-[13px]">
                    <thead>
                        <tr className="bg-primary/8 text-left text-[13.5px] font-bold">
                            <th className="w-10 px-3 py-3"><Checkbox checked={allPicked} aria-label="Select all"
                                onCheckedChange={(v) => setPicked(v ? [...new Set([...picked, ...pageRows.map((r) => r.id)])] : picked.filter((id) => !pageRows.some((r) => r.id === id)))} /></th>
                            <th className="px-3 py-3">Notification</th>
                            <th className="px-3 py-3 text-center">Audience</th>
                            <th className="px-3 py-3">Scheduled / Sent</th>
                            <th className="px-3 py-3">Status</th>
                            <th className="px-3 py-3 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {pageRows.map((n) => {
                            const w = whenOf(n);
                            const st = STATUS_PILL[n.status];
                            return (
                                <tr key={n.id} className="border-t border-border hover:bg-primary/[0.03]">
                                    <td className="px-3 py-2.5"><Checkbox checked={picked.includes(n.id)} aria-label={`Select ${n.title}`}
                                        onCheckedChange={(v) => setPicked(v ? [...picked, n.id] : picked.filter((x) => x !== n.id))} /></td>
                                    <td className="px-3 py-2.5">
                                        <button type="button" onClick={() => nav.go({ view: "detail", id: n.id })} className="flex items-center gap-3 text-left font-semibold hover:text-primary">
                                            <Bell className="size-5 shrink-0 text-violet-600" /> {n.title}
                                        </button>
                                    </td>
                                    <td className="px-3 py-2.5 text-center">
                                        <AudiencePill tone={n.audience === "all" ? "info" : "violet"}>{audienceLabel(n)}</AudiencePill>
                                    </td>
                                    <td className="px-3 py-2.5"><span className="flex items-center gap-2"><w.icon className="size-4 text-muted-foreground" /> {w.text}</span></td>
                                    <td className="px-3 py-2.5"><StatusPill tone={st.tone}>{st.label}</StatusPill></td>
                                    <td className="px-3 py-2.5">
                                        <div className="flex items-center justify-end gap-2">
                                            {editable(n) && (
                                                <Button size="icon" variant="ghost" className="size-8" aria-label={`Edit ${n.title}`} onClick={() => nav.go({ view: "edit", id: n.id })}>
                                                    <Pencil className="size-4" />
                                                </Button>
                                            )}
                                            <RowActions items={menu(n)} label={`Actions for ${n.title}`} />
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                        {!pageRows.length && (
                            <tr><td colSpan={6} className="px-3 py-12 text-center text-muted-foreground">
                                {rows.length ? "No notifications match these filters." : "No push notifications yet. Click Create Notification to write the first one."}
                            </td></tr>
                        )}
                    </tbody>
                </table>
            </div>
            <Pager page={page} pageSize={PAGE_SIZE} total={shown.length} onPage={setPage} noun="notifications" />

            {testing && <TestDialog event={event} title={testing.title} message={testing.message} image={testing.image_url} onClose={() => setTesting(null)} />}
            {moving && <RescheduleDialog event={event} n={moving} onClose={() => setMoving(null)} />}
            <ConfirmPopup
                open={!!cancelling} onClose={() => setCancelling(null)} icon={TriangleAlert} tone="danger" title="Cancel Schedule?"
                summary={cancelling && (<><span className="flex items-center gap-2"><Bell className="size-4 text-violet-600" /> {cancelling.title}</span>
                    <span className="h-5 w-px bg-border" />
                    <span className="flex items-center gap-2 font-medium"><CalendarDays className="size-4" /> {scheduleWords(cancelling.scheduled_date, cancelling.scheduled_time, cancelling.timezone)}</span></>)}
                text="This notification will return to Drafts and will not be sent at the scheduled time."
                cancelLabel="Keep Schedule" confirmLabel="Cancel Schedule" busy={cancel.isPending}
                onConfirm={() => cancelling && cancel.mutate(cancelling.id)}
            />
            <DeletePopup open={!!deleting} onClose={() => setDeleting(null)} title="Delete Notification?" busy={remove.isPending}
                description={<>“{deleting?.title}” will be deleted. This cannot be undone.</>} confirmLabel="Delete"
                onConfirm={() => deleting && remove.mutate(deleting.id)} />
        </div>
    );
}

function Filter({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
    return (
        <div className="flex flex-col gap-1">
            <span className="text-[12px] font-semibold">{label}</span>
            <Select value={value} onValueChange={onChange}>
                <SelectTrigger className="!h-9 w-[180px] text-[13px]" aria-label={label}><SelectValue /></SelectTrigger>
                <SelectContent>{options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
            </Select>
        </div>
    );
}

/* ── Create / Edit ──────────────────────────────────────────────────────── */

function PushForm({ event, id }: { event: ClientEvent; id: number | null }) {
    const existing = usePushNotification(id);
    if (id && existing.isLoading) return <PanelLoading />;
    if (id && !existing.data) return <Empty title="Notification not found">It may have been deleted.</Empty>;
    return <PushFormBody key={id ?? "new"} event={event} n={existing.data?.notification ?? null} />;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDay = (v?: string | null) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || ""); return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : ""; };
const fmtClock = (v?: string | null) => { const m = /^(\d{2}):(\d{2})/.exec(v || ""); if (!m) return ""; const h = Number(m[1]); return `${String(h % 12 || 12).padStart(2, "0")}:${m[2]} ${h >= 12 ? "PM" : "AM"}`; };

/**
 * What each variable will say for THIS event (Jamal, 2026-12-09: the preview showed "Arjun & Priya" while
 * the phone got a blank, because the event has no hosts). Guest + organizer ones differ per guest, so they
 * keep the example. Same rules as the backend renderer.
 */
const eventValues = (e: ClientEvent): Record<string, string> => ({
    event_name: e.name || "",
    hosts: [e.host_one, e.host_two].map((h) => (h || "").trim()).filter(Boolean).join(" & "),
    event_date: fmtDay(e.start_date),
    event_time: fmtClock(e.start_time),
    end_date: fmtDay(e.end_date || e.start_date),
    end_time: fmtClock(e.end_time),
    venue_name: e.venue_name || "",
    venue_address: e.venue_address || "",
    city: e.venue_landmark || "",
    map_link: e.venue_map_link || "",
    contact_number: e.contact_phone || "",
});
const TOKEN = /\{\{?\s*([a-z_]+)\s*\}?\}/gi;

/** Preview: this event's real values; guest / organizer ones show the example. Unknown ones stay as typed (as on send). */
const fillPreview = (text: string, fields: { token: string; example: string }[], values: Record<string, string>) =>
    text.replace(TOKEN, (whole, t: string) => {
        const key = t.toLowerCase();
        if (key in values) return values[key];
        return fields.find((f) => f.token === key)?.example ?? whole;
    });

/** Variables used in [text] that come out EMPTY for this event — warned under the message. */
const emptyUsed = (text: string, fields: { token: string; label: string }[], values: Record<string, string>) => {
    const used = new Set([...text.matchAll(TOKEN)].map((m) => m[1].toLowerCase()));
    return fields.filter((f) => used.has(f.token) && f.token in values && !values[f.token]).map((f) => f.label);
};

function PushFormBody({ event, n }: { event: ClientEvent; n: PushNotification | null }) {
    const nav = usePushNav();
    const editing = !!n;
    const audienceQuery = usePushAudiences(event.id).data;
    const audiences = (audienceQuery?.audiences ?? []).filter((a) => !a.is_default);
    // Variables (Jamal, 2026-12-09): listed under Message, filled per guest on send; the preview shows the examples.
    const fields = audienceQuery?.merge_fields ?? [];
    const messageRef = useRef<HTMLTextAreaElement>(null);
    const values = useMemo(() => eventValues(event), [event]);
    const [title, setTitle] = useState(n?.title ?? "");
    const [message, setMessage] = useState(n?.message ?? "");
    const [image, setImage] = useState<string | null>(n?.image_url ?? null);
    const [uploadOpen, setUploadOpen] = useState(false);
    const [audience, setAudience] = useState<"all" | "audience">(n?.audience === "audience" ? "audience" : "all");
    const [audienceId, setAudienceId] = useState<number | null>(n?.audience_id ?? null);
    const [delivery, setDelivery] = useState<"now" | "later">(n?.status === "scheduled" || !n ? "later" : "now");
    const [slot] = useState(nextSlot);
    const [day, setDay] = useState(n?.scheduled_date ?? slot.day);
    const [time, setTime] = useState(n?.scheduled_time ?? slot.time);
    const [zone, setZone] = useState<string>(n?.timezone && ZONES.some((z) => z.value === n.timezone) ? n.timezone : ZONES[0].value);
    const [testing, setTesting] = useState(false);
    const [tried, setTried] = useState(false);
    const save = useSavePushNotification(event.id, () => nav.go({ view: null, id: null }));

    const activeAudiences = audiences.filter((a) => a.status === "active" || a.id === audienceId);
    const chosen = activeAudiences.find((a) => a.id === audienceId);

    const submit = (action: PushNotificationInput["action"]) => {
        setTried(true);
        if (!title.trim()) return toast.error("Please enter a title.");
        if (action !== "draft" && !message.trim()) return toast.error("Please write a message.");
        if (action !== "draft" && audience === "audience" && !audienceId) return toast.error("Please choose an audience group.");
        const data: PushNotificationInput = {
            action, title: title.trim(), message: message.trim(), image_url: image, channels: ["push"],
            audience, audience_id: audience === "audience" ? audienceId : null,
        };
        if (action === "schedule") Object.assign(data, { scheduled_date: day, scheduled_time: time, timezone: zone });
        save.mutate({ id: n?.id ?? null, data });
    };
    const mainAction: PushNotificationInput["action"] = delivery === "later" ? "schedule" : "send";
    const busy = save.isPending;
    const crumbs = [
        { label: "Push Notifications", onClick: () => nav.go({ view: null, id: null }) },
        { label: editing ? "Edit Notification" : "Create Notification" },
    ];

    return (
        <div className="flex flex-col gap-4">
            <PushHeader icon={Bell} crumbs={crumbs}
                title={editing ? "Edit Push Notification" : "Create Push Notification"}
                subtitle={editing ? "Update the notification details, audience and schedule for your event." : "Create and schedule a push notification for your event."} />

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
                <div className="flex min-w-0 flex-col gap-4">
                    <PinkSection title="Notification Content">
                        <FormField label="Title" required>
                            <Input value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} aria-invalid={tried && !title.trim()} placeholder="e.g. Wedding Day Reminder" />
                            <Limit text={`Maximum ${TITLE_MAX} characters (form limit)`} count={title.length} max={TITLE_MAX} />
                        </FormField>
                        <FormField label="Message" required>
                            <Textarea ref={messageRef} value={message} maxLength={MESSAGE_MAX} rows={3} onChange={(e) => setMessage(e.target.value)} placeholder="e.g. The wedding starts at 10:00 AM. Please arrive 15 minutes early." />
                            <Limit text={`Maximum ${MESSAGE_MAX} characters (form limit)`} count={message.length} max={MESSAGE_MAX} />
                            {(() => {
                                const empty = emptyUsed(`${title} ${message}`, fields, values);
                                return empty.length > 0 && (
                                    <p className="mt-1 rounded-md bg-amber-50 px-2.5 py-1.5 text-[12px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                                        {empty.join(", ")} {empty.length > 1 ? "are" : "is"} not filled in for this event, so guests would see a blank there.
                                        Fill {empty.length > 1 ? "them" : "it"} in under Event Info, or remove {empty.length > 1 ? "those variables" : "that variable"}.
                                    </p>
                                );
                            })()}
                            {fields.length > 0 && (
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                    <span className="text-[12px] text-muted-foreground">Insert variable:</span>
                                    {fields.map((f) => (
                                        <button key={f.token} type="button" title={`{{${f.token}}} — e.g. ${f.example}`}
                                            onClick={() => {
                                                const tag = `{{${f.token}}}`;
                                                const el = messageRef.current;
                                                const at = el ? el.selectionStart : message.length;
                                                const end = el ? el.selectionEnd : message.length;
                                                const next = (message.slice(0, at) + tag + message.slice(end)).slice(0, MESSAGE_MAX);
                                                setMessage(next);
                                                requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + tag.length, at + tag.length); });
                                            }}
                                            className="rounded-full border border-primary/30 bg-primary/5 px-2.5 py-0.5 text-[12px] font-medium text-primary hover:bg-primary/10">
                                            {f.label}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </FormField>
                        <FormField label="Notification Image" hint=" (Optional)">
                            <div className="flex flex-wrap items-center gap-3">
                                {image && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={mediaUrl(image)} alt="" className="h-14 w-20 rounded-md border border-border object-cover" />
                                )}
                                <Button type="button" variant="outline" onClick={() => setUploadOpen(true)}><ImageIcon className="size-4" /> {image ? "Change Image" : "Upload Image"}</Button>
                                {image && <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setImage(null)}><Trash2 className="size-4" /> Remove</Button>}
                            </div>
                        </FormField>
                    </PinkSection>

                    <PinkSection title="Audience">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <RadioCard checked={audience === "all"} onClick={() => setAudience("all")} icon={Users} title="All Guests" text="Send to all invited guests of this event" />
                            <RadioCard checked={audience === "audience"} onClick={() => setAudience("audience")} icon={Users} title="Groups" text="Send to one of your audience groups" />
                        </div>
                        {audience === "audience" && (
                            <FormField label="Audience Group" required>
                                <Select value={audienceId ? String(audienceId) : ""} onValueChange={(v) => setAudienceId(Number(v))}>
                                    <SelectTrigger className="!h-9" aria-invalid={tried && !audienceId}><SelectValue placeholder="Choose an audience" /></SelectTrigger>
                                    <SelectContent>
                                        {activeAudiences.map((a) => (
                                            <SelectItem key={a.id} value={String(a.id)}>{a.name} ({a.members_count} members){a.status !== "active" ? " — inactive" : ""}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {!activeAudiences.length && <p className="text-[12px] text-muted-foreground">No audience groups yet. Create one under Push Notifications → Audience.</p>}
                                {chosen && chosen.status !== "active" && <p className="text-[12px] text-destructive">This audience is inactive. Activate it or choose another one.</p>}
                            </FormField>
                        )}
                    </PinkSection>

                    <PinkSection title={editing ? "Schedule" : "Delivery"}>
                        <div className="flex flex-wrap gap-8 text-[13.5px]">
                            {(["now", "later"] as const).map((v) => (
                                <label key={v} className="flex cursor-pointer items-center gap-2 font-medium">
                                    <input type="radio" name="delivery" checked={delivery === v} onChange={() => setDelivery(v)} className="size-4 accent-[var(--primary)]" />
                                    {v === "now" ? "Send Now" : "Schedule for Later"}
                                </label>
                            ))}
                        </div>
                        {delivery === "later" && <ScheduleFields day={day} setDay={setDay} time={time} setTime={setTime} zone={zone} setZone={setZone} />}
                    </PinkSection>
                </div>

                <div className="h-fit rounded-xl border border-border bg-card p-4 lg:sticky lg:top-4">
                    <p className="mb-1 flex items-center gap-2 text-[14.5px] font-bold"><Eye className="size-4" /> Notification Preview</p>
                    <p className="mb-3 text-[12px] text-muted-foreground">See how your notification will appear on your guests&apos; phones.</p>
                    <PhonePreview title={fillPreview(title, fields, values)} message={fillPreview(message, fields, values)} image={image} day={delivery === "later" ? day : null} time={delivery === "later" ? time : null} />
                </div>
            </div>

            <div className="flex flex-wrap justify-center gap-3 border-t border-border pt-4">
                <Button variant="outline" size="lg" className="min-w-32" disabled={busy} onClick={() => nav.go({ view: null, id: null })}>Cancel</Button>
                {(!editing || n?.status === "draft") && <Button variant="outline" size="lg" className="min-w-32" disabled={busy} onClick={() => submit("draft")}>Save Draft</Button>}
                <Button variant="outline" size="lg" className="min-w-32" disabled={busy} onClick={() => {
                    if (!title.trim()) { setTried(true); toast.error("Please enter a title first."); return; }
                    setTesting(true);
                }}>Send Test</Button>
                <Button size="lg" className="min-w-52" disabled={busy} onClick={() => submit(mainAction)}>
                    {busy && <Loader2 className="size-4 animate-spin" />}
                    {editing ? "Save Changes" : mainAction === "schedule" ? "Schedule Notification" : "Send Notification"}
                </Button>
            </div>

            {uploadOpen && <UploadDialog eventId={event.id} current={image} onClose={() => setUploadOpen(false)} onUse={(url) => { setImage(url); setUploadOpen(false); }} />}
            {testing && <TestDialog event={event} title={title} message={message} image={image} onClose={() => setTesting(false)} />}
        </div>
    );
}

function Limit({ text, count, max }: { text: string; count: number; max: number }) {
    return (
        <div className="flex justify-between text-[11.5px] text-muted-foreground">
            <span>{text}</span><span className={cn(count >= max && "text-destructive")}>{count} / {max}</span>
        </div>
    );
}

function RadioCard({ checked, onClick, icon: Icon, title, text }: { checked: boolean; onClick: () => void; icon: typeof Users; title: string; text: string }) {
    return (
        <button type="button" role="radio" aria-checked={checked} onClick={onClick}
            className={cn("flex items-center gap-3 rounded-xl border px-3 py-3 text-left transition", checked ? "border-primary/50 bg-primary/5" : "border-border hover:bg-muted/50")}>
            <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border-2", checked ? "border-primary" : "border-muted-foreground/40")}>
                {checked && <span className="size-2.5 rounded-full bg-primary" />}
            </span>
            <Icon className="size-5 shrink-0 text-violet-600" />
            <span className="min-w-0">
                <span className="block text-[13.5px] font-semibold">{title}</span>
                <span className="block text-[12px] text-muted-foreground">{text}</span>
            </span>
        </button>
    );
}

function ScheduleFields({ day, setDay, time, setTime, zone, setZone, labels }: {
    day: string; setDay: (d: string) => void; time: string; setTime: (t: string) => void; zone: string; setZone: (z: string) => void; labels?: boolean;
}) {
    const fields = [
        <DatePickerField key="d" value={day} onChange={setDay} label={dayWords} />,
        // Any minute (Jamal, 2026-12-09: "11:06 / 11:07", not 15-minute steps).
        <Input key="t" type="time" step={60} value={time.slice(0, 5)} aria-label="Time" className="!h-9"
            onChange={(e) => { if (e.target.value) setTime(e.target.value); }} />,
        <Select key="z" value={zone} onValueChange={setZone}>
            <SelectTrigger className="!h-9" aria-label="Time zone"><SelectValue>{zoneShort(zone)}</SelectValue></SelectTrigger>
            <SelectContent>{ZONES.map((z) => <SelectItem key={z.value} value={z.value}>{z.short} — {z.value}</SelectItem>)}</SelectContent>
        </Select>,
    ];
    const names = ["New Date", "New Time", "Time Zone"];
    return (
        <div className="grid gap-3 sm:grid-cols-3">
            {fields.map((f, i) => labels ? <FormField key={names[i]} label={names[i]}>{f}</FormField> : f)}
        </div>
    );
}

/* ── Upload Notification Image ──────────────────────────────────────────── */

function UploadDialog({ eventId, current, onClose, onUse }: { eventId: number; current: string | null; onClose: () => void; onUse: (url: string) => void }) {
    const input = useRef<HTMLInputElement>(null);
    const [file, setFile] = useState<{ name: string; url: string } | null>(current ? { name: current.split("/").pop() ?? "image", url: current } : null);
    const [busy, setBusy] = useState(false);
    const [over, setOver] = useState(false);
    const take = async (f: File | undefined) => {
        if (!f) return;
        if (!["image/jpeg", "image/png"].includes(f.type)) return toast.error("Please choose a JPG or PNG image.");
        if (f.size > 5 * 1024 * 1024) return toast.error("That image is larger than 5MB.");
        setBusy(true);
        try {
            const r = await uploadPushImage(eventId, f);
            setFile({ name: f.name, url: r.url });
        } catch (e) {
            toast.error(e instanceof Error ? e.message : "Could not upload that image.");
        } finally { setBusy(false); }
    };
    return (
        <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
            <DialogContent className="max-w-xl">
                <DialogTitle className="text-[20px] font-bold">Upload Notification Image</DialogTitle>
                <div
                    onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
                    onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files?.[0]); }}
                    className={cn("flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-4 py-8 text-center", over ? "border-primary bg-primary/5" : "border-border")}>
                    {busy ? <Loader2 className="size-10 animate-spin text-primary" /> : <CloudUpload className="size-12 text-violet-600" />}
                    <p className="text-[15px] font-semibold">Drag and drop an image here</p>
                    <Button type="button" variant="outline" disabled={busy} onClick={() => input.current?.click()}><Folder className="size-4" /> Browse Files</Button>
                    <p className="text-[12.5px] text-muted-foreground">JPG or PNG</p>
                    <input ref={input} type="file" accept="image/jpeg,image/png" hidden onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
                </div>
                {file && (
                    <div className="flex items-center gap-3 rounded-xl border border-border p-2.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={mediaUrl(file.url)} alt="" className="h-14 w-20 rounded-md object-cover" />
                        <span className="min-w-0 flex-1 truncate font-semibold">{file.name}</span>
                        <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setFile(null)}><Trash2 className="size-4" /> Remove</Button>
                    </div>
                )}
                <div className="grid grid-cols-2 gap-3 border-t border-border pt-4">
                    <Button variant="outline" size="lg" disabled={busy} onClick={onClose}>Cancel</Button>
                    <Button size="lg" disabled={busy || !file} onClick={() => file && onUse(file.url)}>Use Image</Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}

/* ── Send Test ──────────────────────────────────────────────────────────── */

function TestDialog({ event, title, message, image, onClose }: { event: ClientEvent; title: string; message: string; image: string | null; onClose: () => void }) {
    /*
      Who can get a test (Jamal, 2026-12-09): the app is for GUESTS, so an organizer on the web usually
      has no device of their own. Pick one of this event's guests who joined the app (yourself added as
      a guest, family …) — the test is filled with that guest's details — or your own app devices.
    */
    const q = useTestDevices(event.id, true);
    const guests = q.data?.guests ?? [];
    const mine = q.data?.devices ?? [];
    const first = guests.find((g) => g.is_me) ?? guests[0];
    const [pick, setPick] = useState<string>("");
    const chosen = pick || (first ? `g${first.participant_id}` : mine.length ? "me" : "");
    const send = useSendPushTest(event.id, onClose);
    const none = !q.isLoading && !guests.length && !mine.length;
    return (
        <Dialog open onOpenChange={(o) => !o && !send.isPending && onClose()}>
            <DialogContent className="max-w-lg">
                <DialogTitle className="flex items-center gap-3 text-[20px] font-bold">
                    <span className="grid size-10 place-items-center rounded-lg bg-primary/10 text-violet-600"><Send className="size-5" /></span> Send Test Notification
                </DialogTitle>
                <FormField label="Notification Name">
                    <Input value={title} readOnly className="bg-muted/40" />
                </FormField>
                <FormField label="Send the test to">
                    <Select value={chosen} onValueChange={setPick} disabled={none || q.isLoading}>
                        <SelectTrigger className="!h-10" aria-label="Test recipient">
                            <span className="flex items-center gap-2"><Smartphone className="size-4" />
                                <SelectValue placeholder={q.isLoading ? "Loading…" : "Nobody has the app yet"} /></span>
                        </SelectTrigger>
                        <SelectContent>
                            {guests.map((g) => (
                                <SelectItem key={g.participant_id} value={`g${g.participant_id}`}>
                                    {g.name}{g.is_me ? " (you)" : g.relationship ? ` · ${g.relationship}` : ""}
                                </SelectItem>
                            ))}
                            {mine.length > 0 && !guests.some((g) => g.is_me) && <SelectItem value="me">My own app ({mine.length} device{mine.length > 1 ? "s" : ""})</SelectItem>}
                        </SelectContent>
                    </Select>
                </FormField>
                <div className="flex gap-2 rounded-lg bg-primary/8 px-3 py-2.5 text-[12.5px]"><Info className="mt-0.5 size-4 shrink-0 text-violet-600" />
                    {none ? (
                        <span>Nobody on this event has the EventInvit app yet, so a test cannot be delivered. To try it on your own phone:
                            add yourself under <b>Guests</b>, install the EventInvit app, and join this event (scan the event QR). Then send the test to yourself.</span>
                    ) : (
                        <span>Only the person you choose gets this test — nothing is saved and no other guest is notified. Variables are filled with that guest&apos;s details.
                            Only guests who have joined the app are listed.</span>
                    )}
                </div>
                <div className="flex justify-end gap-3">
                    <Button variant="outline" disabled={send.isPending} onClick={onClose}>Cancel</Button>
                    <Button disabled={send.isPending || !chosen} onClick={() => send.mutate({
                        title, message, image_url: image, device_id: null,
                        participant_id: chosen.startsWith("g") ? Number(chosen.slice(1)) : null,
                    })}>
                        {send.isPending && <Loader2 className="size-4 animate-spin" />} Send Test
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}

/* ── Reschedule ─────────────────────────────────────────────────────────── */

function RescheduleDialog({ event, n, onClose }: { event: ClientEvent; n: PushNotification; onClose: () => void }) {
    const [day, setDay] = useState(n.scheduled_date ?? todayKey());
    const [time, setTime] = useState(n.scheduled_time ?? "09:00");
    const [zone, setZone] = useState<string>(n.timezone && ZONES.some((z) => z.value === n.timezone) ? n.timezone : ZONES[0].value);
    const move = useReschedulePush(event.id, onClose);
    return (
        <Dialog open onOpenChange={(o) => !o && !move.isPending && onClose()}>
            <DialogContent className="max-w-2xl">
                <div>
                    <DialogTitle className="text-[21px] font-bold">Reschedule Notification</DialogTitle>
                    <p className="text-[13px] text-muted-foreground">Update the scheduled date and time for this push notification.</p>
                </div>
                <div className="flex items-center gap-4 rounded-xl bg-primary/8 px-4 py-3">
                    <span className="grid size-12 place-items-center rounded-xl bg-primary/10 text-violet-600"><Bell className="size-6" /></span>
                    <div>
                        <p className="text-[15px] font-bold">{n.title}</p>
                        <p className="text-[13px] text-muted-foreground">Current Schedule: {scheduleWords(n.scheduled_date, n.scheduled_time, n.timezone)}</p>
                    </div>
                </div>
                <ScheduleFields labels day={day} setDay={setDay} time={time} setTime={setTime} zone={zone} setZone={setZone} />
                <div className="flex justify-end gap-3 border-t border-border pt-4">
                    <Button variant="outline" disabled={move.isPending} onClick={onClose}>Cancel</Button>
                    <Button disabled={move.isPending} onClick={() => move.mutate({ id: n.id, scheduled_date: day, scheduled_time: time, timezone: zone })}>
                        {move.isPending && <Loader2 className="size-4 animate-spin" />} Confirm Reschedule
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}

/* ── View Details ───────────────────────────────────────────────────────── */

function PushDetail({ event, id }: { event: ClientEvent; id: number }) {
    const nav = usePushNav();
    const query = usePushNotification(id);
    const retry = useRetryPush(event.id);
    if (query.isLoading) return <PanelLoading />;
    const n = query.data?.notification;
    if (!n) return <Empty title="Notification not found">It may have been deleted.</Empty>;
    const st = STATUS_PILL[n.status];
    const done = n.status === "sent" || n.status === "failed" || n.status === "sending";
    const rows: { icon: typeof Bell; label: string; value: React.ReactNode; tint?: boolean }[] = [
        { icon: FileText, label: "Title", value: n.title },
        { icon: MessageSquareText, label: "Message", value: n.message || "—" },
        { icon: Users, label: "Audience", value: <AudiencePill tone={n.audience === "all" ? "info" : "violet"}>{audienceLabel(n)}</AudiencePill>, tint: true },
        n.status === "scheduled"
            ? { icon: CalendarDays, label: "Scheduled Time", value: scheduleWords(n.scheduled_date, n.scheduled_time, n.timezone) }
            : { icon: Send, label: "Sent on", value: done ? instantWords(n.sent_at) : "Not sent yet" },
        ...(done ? [
            { icon: Users, label: "Total guests", value: n.recipients_count.toLocaleString() },
            { icon: Send, label: "Delivered", value: <span className="font-semibold text-success">{n.delivered_count.toLocaleString()}</span> },
            { icon: CircleX, label: "Failed", value: <span className="font-semibold text-destructive">{n.failed_count.toLocaleString()}</span> },
            ...(n.failed_reason ? [{ icon: Info, label: "Reason", value: n.failed_reason }] : []),
        ] : []),
        {
            icon: ImageIcon, label: "Optional Image",
            // eslint-disable-next-line @next/next/no-img-element
            value: n.image_url ? <img src={mediaUrl(n.image_url)} alt="" className="h-20 w-32 rounded-md border border-border object-cover" /> : <span className="text-muted-foreground italic">None</span>,
        },
    ];
    return (
        <div className="flex flex-col gap-4">
            <PushHeader icon={Bell} title="Push Notification Details" subtitle="View the complete details of this push notification."
                crumbs={[{ label: "Push Notifications", onClick: () => nav.go({ view: null, id: null }) }, { label: "View Details" }]} />
            <div className="flex items-center gap-4 rounded-xl bg-primary/8 px-5 py-4">
                <Bell className="size-7 text-violet-600" />
                <p className="text-[20px] font-bold">{n.title}</p>
                <StatusPill tone={st.tone} className="px-3 text-[13px]">{st.label}</StatusPill>
            </div>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
                <div className="overflow-hidden rounded-xl border border-border bg-card">
                    <p className="bg-primary/8 px-5 py-3 text-[15px] font-bold">Notification Details</p>
                    <div className="px-5 py-2">
                        {rows.map((r) => (
                            <div key={r.label} className={cn("grid grid-cols-[28px_150px_minmax(0,1fr)] items-center gap-3 border-b border-border py-3.5 last:border-0", r.tint && "-mx-2 rounded-lg bg-primary/8 px-2")}>
                                <r.icon className="size-5 text-foreground/70" />
                                <span className="text-[14px] font-semibold">{r.label}</span>
                                <span className="min-w-0 text-[14px] break-words">{r.value}</span>
                            </div>
                        ))}
                    </div>
                </div>
                <div className="overflow-hidden rounded-xl border border-border bg-card">
                    <p className="bg-primary/8 px-5 py-3 text-[15px] font-bold">Phone Lock-Screen Preview</p>
                    <div className="p-4"><PhonePreview title={n.title} message={n.message} image={n.image_url} day={n.scheduled_date} time={n.scheduled_time} /></div>
                </div>
            </div>
            <div className="flex flex-wrap justify-between gap-3 border-t border-border pt-4">
                <Button variant="outline" size="lg" onClick={() => nav.go({ view: null, id: null })}><ArrowLeft className="size-4" /> Back to List</Button>
                <div className="flex gap-3">
                    {n.status === "failed" && (
                        <Button variant="outline" size="lg" disabled={retry.isPending} onClick={() => retry.mutate(n.id)}>
                            {retry.isPending ? <Loader2 className="size-4 animate-spin" /> : <RotateCcw className="size-4" />} Retry
                        </Button>
                    )}
                    {["draft", "scheduled", "failed"].includes(n.status) && (
                        <Button size="lg" onClick={() => nav.go({ view: "edit", id: n.id })}><Pencil className="size-4" /> Edit Notification</Button>
                    )}
                </div>
            </div>
        </div>
    );
}


