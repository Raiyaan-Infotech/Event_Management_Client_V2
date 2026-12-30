"use client";

import { useEffect, useMemo, useState } from "react";
import {
    BarChart3, Bell, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Clock, Download,
    Eye, Layers, Loader2, Mail, MoreHorizontal, MousePointerClick, Pencil, Plus, RefreshCw, RotateCcw, Search, Send,
    Smartphone, Tag, Trash2, Users, XCircle,
} from "lucide-react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ActionSheet, DeletePopup } from "@/components/module-kit/sheets";
import { cn } from "@/lib/utils";
import type { ClientEvent } from "@/hooks/use-client-events";
import { layoutLocal, useDateLayout, type DateLayout } from "@/hooks/use-client-settings";
import type { TemplateOption } from "@/hooks/use-client-portal";
import type { InvitationData } from "@/components/common/invitation-card";
import { TemplateArtwork } from "@/components/common/template-artwork";
import {
    fetchCampaign, fetchCampaignRows, useDeleteCampaign, useInvitationCampaigns, useInvitationSends, useRemoveInvitationRecipient,
    useResendCampaign, useResendInvitation,
    type CampaignStatus, type InvitationCampaign, type InvitationCampaignDetail, type InvitationSendRow, type InviteChannel, type InviteStatus,
} from "@/hooks/use-invitation-sends";
import { downloadCsv } from "@/lib/csv";

/**
 * Invitation History (design 00, Jamal 2026-12-15) — the Invitation page's
 * landing: one row per send ("campaign" = one batch on one channel), with
 * Delivered / Opened / Clicked / RSVP. Row menu (Jamal): View Details,
 * Resend Invitation, Edit & Send Again, Export Report, Delete — no View
 * Metrics, no Duplicate.
 *
 * Opened / Clicked: Email = open picture + link click; In-App = read + button;
 * Push = tapped (clicked = opened). WhatsApp = View Invitation tapped (clicked = opened);
 * nothing tells us yet whether the phone got it or the guest only read it, so it never reads
 * Delivered or "not opened". RSVP = recipients who replied after it went out.
 * Percentages are of the sent count; Delivered's is of the recipients whose delivery can be known.
 */

const CHANNEL_META: Record<InviteChannel, { label: string; tab: string; cls: string; icon: React.ReactNode }> = {
    email: { label: "Email", tab: "Email", cls: "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/30", icon: <Mail className="size-3.5" /> },
    whatsapp: { label: "WhatsApp", tab: "WhatsApp", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30", icon: <FontAwesomeIcon icon={faWhatsapp} className="size-3.5" /> },
    in_app: { label: "In-App", tab: "In-App", cls: "bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/30", icon: <Smartphone className="size-3.5" /> },
    push: { label: "Push", tab: "Push Notification", cls: "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30", icon: <Bell className="size-3.5" /> },
};
const TAB_ORDER: InviteChannel[] = ["email", "whatsapp", "in_app", "push"];

const STATUS_META: Record<CampaignStatus, { label: string; cls: string; icon: React.ReactNode }> = {
    completed: { label: "Completed", cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300", icon: <CheckCircle2 className="size-3.5" /> },
    scheduled: { label: "Scheduled", cls: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300", icon: <Clock className="size-3.5" /> },
    sending: { label: "Sending", cls: "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300", icon: <Loader2 className="size-3.5 animate-spin" /> },
    failed: { label: "Failed", cls: "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300", icon: <XCircle className="size-3.5" /> },
    recorded: { label: "Recorded", cls: "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300", icon: <CheckCircle2 className="size-3.5" /> },
};

const ROW_STATUS: Record<InviteStatus, { label: string; cls: string }> = {
    recorded: { label: "Sending", cls: "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300" },
    scheduled: { label: "Scheduled", cls: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
    sent: { label: "Delivered", cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
    delivered: { label: "Delivered", cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
    failed: { label: "Failed", cls: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300" },
};

/** One guest's status. WhatsApp: "Sent", never "Delivered"; an old saved row is "Recorded". */
const rowStatus = (c: InvitationCampaign, s: InviteStatus) => (c.channel === "whatsapp" && s === "sent" ? { ...ROW_STATUS.sent, label: "Sent" }
    : c.status === "recorded" && s === "recorded" ? { ...ROW_STATUS.recorded, label: "Recorded" } : ROW_STATUS[s]);
const sentOf = (c: InvitationCampaign) => c.sent ?? c.delivered;
/** WhatsApp again: only while it is switched on. */
const canSend = (c: InvitationCampaign, whatsappOn: boolean) => c.channel !== "whatsapp" || whatsappOn;

const RANGES = [
    { v: "today", label: "Today" },
    { v: "7d", label: "Last 7 days" },
    { v: "30d", label: "Last 30 days" },
    { v: "90d", label: "Last 90 days" },
];
const STATUSES: CampaignStatus[] = ["completed", "scheduled", "sending", "failed"];
const ALL = "all";

/** "10/11/2026, 11:30 AM" — the local day in the client's Date Format, then the time. */
const stampWith = (layout: DateLayout) => (iso?: string | null) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    const h = d.getHours();
    return `${layoutLocal(layout, d)}, ${String(h % 12 || 12).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};
type Stamp = ReturnType<typeof stampWith>;
function useFullStamp() {
    const layout = useDateLayout();
    return useMemo(() => stampWith(layout), [layout]);
}
const pct = (n: number, of: number) => (of > 0 ? `${((n / of) * 100).toFixed(1).replace(/\.0$/, "")}%` : "0%");
const num = (n: number) => n.toLocaleString("en-IN");

function ChannelPill({ channel }: { channel: InviteChannel }) {
    const m = CHANNEL_META[channel];
    return <span className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] font-semibold ring-1", m.cls)}>{m.icon}{m.label}</span>;
}

function StatusPill({ status }: { status: CampaignStatus }) {
    const m = STATUS_META[status];
    return <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold", m.cls)}>{m.icon}{m.label}</span>;
}

/** The template's small picture (the design's 40px thumbnail). */
function Thumb({ template, data }: { template: TemplateOption | null; data: InvitationData }) {
    return (
        <span className="relative block h-11 w-9 shrink-0 overflow-hidden rounded-md border border-border bg-muted">
            {template ? <TemplateArtwork template={template} data={data} className="inset-0" cardClassName="rounded-none" /> : <Layers className="m-auto mt-3 size-4 text-muted-foreground" />}
        </span>
    );
}

export function InvitationHistory({
    event, templates, data, whatsappOn, onNew, onEditAgain,
}: {
    event: ClientEvent;
    templates: TemplateOption[];
    data: InvitationData;
    whatsappOn: boolean;
    onNew: () => void;
    onEditAgain: (c: InvitationCampaignDetail) => void;
}) {
    const fullStamp = useFullStamp();
    const [channel, setChannel] = useState<string>(ALL);
    const [searchText, setSearchText] = useState("");
    const [search, setSearch] = useState("");
    const [range, setRange] = useState<string>(ALL);
    const [template, setTemplate] = useState<string>(ALL);
    const [status, setStatus] = useState<string>(ALL);
    const [page, setPage] = useState(1);
    useEffect(() => {
        const t = window.setTimeout(() => { setSearch(searchText.trim()); setPage(1); }, 350);
        return () => window.clearTimeout(t);
    }, [searchText]);

    const list = useInvitationCampaigns({
        eventId: event.id,
        channel: channel === ALL ? undefined : channel,
        status: status === ALL ? undefined : status,
        template: template === ALL ? undefined : template,
        range: range === ALL ? undefined : range,
        search: search || undefined,
        page,
        limit: 10,
    });
    const rows = list.data?.rows ?? [];
    const stats = list.data?.stats;
    const pg = list.data?.pagination;
    // A photo template is drawn with the event's own picture (its chosen card image, else the event
    // photo) — the bare template showed the admin's sample photo (Jamal, 2026-12-16).
    const byCode = useMemo(() => {
        const photo = event.custom_image || event.cover_image || null;
        return new Map(templates.map((t) => [t.code, t.background_type === "custom" && photo ? { ...t, background_image: photo } : t]));
    }, [templates, event.custom_image, event.cover_image]);
    const templateName = (code: string | null) => (code ? byCode.get(code)?.name ?? code : "—");
    const filtered = channel !== ALL || status !== ALL || template !== ALL || range !== ALL || !!search;

    const reset = () => { setChannel(ALL); setStatus(ALL); setTemplate(ALL); setRange(ALL); setSearchText(""); setSearch(""); setPage(1); };
    const pick = (fn: (v: string) => void) => (v: string) => { fn(v); setPage(1); };

    /* ── row actions ── */
    const [details, setDetails] = useState<InvitationCampaign | null>(null);
    const [deleting, setDeleting] = useState<InvitationCampaign | null>(null);
    const [resending, setResending] = useState<InvitationCampaign | null>(null);
    const [busyKey, setBusyKey] = useState<string | null>(null);
    const del = useDeleteCampaign();
    const resend = useResendCampaign();

    const editAgain = async (c: InvitationCampaign) => {
        setBusyKey(c.key);
        try { onEditAgain(await fetchCampaign(c.key)); } catch { toast.error("Could not open this invitation."); } finally { setBusyKey(null); }
    };
    const exportReport = async (c: InvitationCampaign) => {
        setBusyKey(c.key);
        try {
            const res = await fetchCampaignRows(event.id, c.key);
            saveReport(c, res.rows, templateName(c.template_code), fullStamp);
        } catch {
            toast.error("Could not export the report.");
        } finally {
            setBusyKey(null);
        }
    };

    const cards = [
        { label: "Total Invitations", value: stats?.campaigns ?? 0, icon: Send, tint: "bg-primary/10 text-primary", box: "border-primary/15 bg-primary/[0.04]" },
        { label: "Delivered", value: stats?.delivered ?? 0, rate: stats ? pct(stats.delivered, stats.trackable ?? stats.recipients) : null, icon: CheckCircle2, tint: "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15", box: "border-emerald-200/70 bg-emerald-50/50 dark:border-emerald-500/20 dark:bg-emerald-500/5", chip: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
        { label: "Opened / Read", value: stats?.opened ?? 0, rate: stats ? pct(stats.opened, stats.sent ?? stats.delivered) : null, icon: Mail, tint: "bg-sky-100 text-sky-600 dark:bg-sky-500/15", box: "border-sky-200/70 bg-sky-50/50 dark:border-sky-500/20 dark:bg-sky-500/5", chip: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300" },
        { label: "Clicked", value: stats?.clicked ?? 0, rate: stats ? pct(stats.clicked, stats.sent ?? stats.delivered) : null, icon: MousePointerClick, tint: "bg-violet-100 text-violet-600 dark:bg-violet-500/15", box: "border-violet-200/70 bg-violet-50/50 dark:border-violet-500/20 dark:bg-violet-500/5", chip: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300" },
        { label: "RSVP / Responses", value: stats?.rsvp ?? 0, rate: stats ? pct(stats.rsvp, stats.sent ?? stats.delivered) : null, icon: Users, tint: "bg-amber-100 text-amber-600 dark:bg-amber-500/15", box: "border-amber-200/70 bg-amber-50/50 dark:border-amber-500/20 dark:bg-amber-500/5", chip: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
    ];
    const total = stats ? TAB_ORDER.reduce((n, c) => n + (stats.by_channel[c] ?? 0), 0) : 0;
    const from = pg && pg.totalItems ? (pg.page - 1) * pg.limit + 1 : 0;
    const to = pg ? Math.min(pg.page * pg.limit, pg.totalItems) : 0;

    return (
        <div className="flex flex-col gap-5" data-invitation-history>
            {/* ── cards ── */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5" data-history-cards>
                {cards.map((c) => (
                    <div key={c.label} className={cn("flex items-center gap-3 rounded-xl border p-4", c.box)} data-card={c.label}>
                        <span className={cn("grid size-12 shrink-0 place-items-center rounded-full", c.tint)}><c.icon className="size-6" /></span>
                        <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-foreground">{c.label}</p>
                            <div className="flex flex-wrap items-center gap-2">
                                {list.isLoading ? <Skeleton className="h-7 w-16" /> : <span className="text-[24px] leading-tight font-bold text-foreground">{num(c.value)}</span>}
                                {c.rate && !list.isLoading && <span className={cn("rounded-md px-1.5 py-0.5 text-[12px] font-bold", c.chip)}>{c.rate}</span>}
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* ── channel tabs + Send New Invitation ── */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2" role="tablist" aria-label="Channel">
                    {[{ v: ALL, label: "All Invitations", n: total }, ...TAB_ORDER.map((c) => ({ v: c, label: CHANNEL_META[c].tab, n: stats?.by_channel[c] ?? 0 }))].map((t) => (
                        <button key={t.v} type="button" role="tab" aria-selected={channel === t.v} data-history-tab={t.v} onClick={() => pick(setChannel)(t.v)}
                            className={cn("h-10 rounded-full border px-4 text-[13.5px] font-semibold transition",
                                channel === t.v ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-foreground hover:bg-muted")}>
                            {t.label} ({t.n})
                        </button>
                    ))}
                </div>
                <Button className="h-10 px-5 text-[14px] font-semibold" onClick={onNew} data-send-new><Plus className="size-4" />Send New Invitation</Button>
            </div>

            {/* ── filters ── */}
            <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))_auto]">
                <label className="flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-3">
                    <Search className="size-4 text-muted-foreground" />
                    <Input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Search by campaign name or template..." aria-label="Search invitations"
                        className="h-8 border-0 bg-transparent p-0 text-[13px] shadow-none focus-visible:ring-0" />
                </label>
                <Select value={range} onValueChange={pick(setRange)}>
                    <SelectTrigger className="h-10 w-full text-[13px]" aria-label="Date"><CalendarDays className="size-4 text-muted-foreground" /><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value={ALL}>All Dates</SelectItem>{RANGES.map((r) => <SelectItem key={r.v} value={r.v}>{r.label}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={channel} onValueChange={pick(setChannel)}>
                    <SelectTrigger className="h-10 w-full text-[13px]" aria-label="Channel filter"><Layers className="size-4 text-muted-foreground" /><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value={ALL}>All Channels</SelectItem>{TAB_ORDER.map((c) => <SelectItem key={c} value={c}>{CHANNEL_META[c].tab}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={template} onValueChange={pick(setTemplate)}>
                    <SelectTrigger className="h-10 w-full text-[13px]" aria-label="Template filter"><Tag className="size-4 text-muted-foreground" /><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value={ALL}>All Templates</SelectItem>{(list.data?.templates ?? []).map((t) => <SelectItem key={t} value={t}>{templateName(t)}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={status} onValueChange={pick(setStatus)}>
                    <SelectTrigger className="h-10 w-full text-[13px]" aria-label="Status filter"><BarChart3 className="size-4 text-muted-foreground" /><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value={ALL}>All Status</SelectItem>{STATUSES.map((s) => <SelectItem key={s} value={s}>{STATUS_META[s].label}</SelectItem>)}</SelectContent>
                </Select>
                <Button variant="outline" className="h-10 px-4 text-[13px]" onClick={reset} disabled={!filtered}><RotateCcw className="size-4" />Reset</Button>
            </div>

            {/* ── table ── */}
            <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[1180px] text-[13px]" data-history-table>
                    <thead className="bg-muted/40 text-left text-[12.5px] font-semibold text-foreground">
                        <tr className="[&>th]:px-3 [&>th]:py-3">
                            <th className="w-10">#</th><th>Invitation Campaign</th><th>Channel</th><th>Template</th><th>Sent On</th>
                            <th className="text-right">Recipients</th><th>Delivered</th><th>Opened</th><th>Clicked</th><th>RSVP</th><th>Status</th><th className="text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                        {list.isLoading && Array.from({ length: 4 }).map((_, i) => (
                            <tr key={i}><td colSpan={12} className="px-3 py-3"><Skeleton className="h-9 w-full" /></td></tr>
                        ))}
                        {!list.isLoading && !rows.length && (
                            <tr><td colSpan={12} className="px-3 py-14 text-center" data-history-empty>
                                <Send className="mx-auto size-9 text-muted-foreground/50" />
                                <p className="mt-2 text-[15px] font-semibold text-foreground">{filtered ? "No invitations match these filters." : "No invitations sent yet."}</p>
                                <p className="text-[13px] text-muted-foreground">{filtered ? "Change or reset the filters." : "Send your first invitation by email, in-app or push notification."}</p>
                                {filtered
                                    ? <Button variant="outline" className="mt-4" onClick={reset}><RotateCcw className="size-4" />Reset Filters</Button>
                                    : <Button className="mt-4" onClick={onNew}><Plus className="size-4" />Send New Invitation</Button>}
                            </td></tr>
                        )}
                        {rows.map((c, i) => {
                            const t = c.template_code ? byCode.get(c.template_code) ?? null : null;
                            const out = c.status === "scheduled";
                            const noTrack = out || c.status === "recorded";
                            return (
                                <tr key={c.key} className="[&>td]:px-3 [&>td]:py-2.5 hover:bg-muted/30" data-campaign={c.key} data-campaign-name={c.name}>
                                    <td className="text-muted-foreground">{from + i}</td>
                                    <td>
                                        <button type="button" className="flex items-center gap-3 text-left" onClick={() => setDetails(c)}>
                                            <Thumb template={t} data={data} />
                                            <span className="max-w-[220px] font-semibold text-foreground hover:text-primary">{c.name}</span>
                                        </button>
                                    </td>
                                    <td><ChannelPill channel={c.channel} /></td>
                                    <td className="text-foreground">{templateName(c.template_code)}</td>
                                    <td className="whitespace-nowrap text-foreground">{fullStamp(c.sent_on)}</td>
                                    <td className="text-right font-semibold">{num(c.recipients)}</td>
                                    <td>{c.channel === "whatsapp"
                                        ? <Metric n={sentOf(c)} rate="Sent" hidden={out || c.status === "recorded"} />
                                        : <Metric n={c.delivered} rate={pct(c.delivered, c.recipients)} hidden={out} />}</td>
                                    <td><Metric n={c.opened} rate={pct(c.opened, sentOf(c))} hidden={noTrack} /></td>
                                    <td><Metric n={c.clicked} rate={pct(c.clicked, sentOf(c))} hidden={noTrack} /></td>
                                    <td><Metric n={c.rsvp} rate={pct(c.rsvp, sentOf(c))} hidden={out} /></td>
                                    <td><StatusPill status={c.status} /></td>
                                    <td className="text-right">
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="outline" size="icon" className="size-8" aria-label={`Actions for ${c.name}`} disabled={busyKey === c.key}>
                                                    {busyKey === c.key ? <Loader2 className="size-4 animate-spin" /> : <MoreHorizontal className="size-4" />}
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end" className="w-52">
                                                <DropdownMenuItem onClick={() => setDetails(c)}><Eye className="size-4" />View Details</DropdownMenuItem>
                                                <DropdownMenuItem disabled={out || c.status === "recorded" || !canSend(c, whatsappOn)} onClick={() => setResending(c)}><RefreshCw className="size-4" />Resend Invitation</DropdownMenuItem>
                                                <DropdownMenuItem disabled={!canSend(c, whatsappOn)} onClick={() => void editAgain(c)}><Pencil className="size-4" />Edit &amp; Send Again</DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => void exportReport(c)}><Download className="size-4" />Export Report</DropdownMenuItem>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem variant="destructive" onClick={() => setDeleting(c)}><Trash2 className="size-4" />Delete</DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {/* ── pagination ── */}
            {pg && pg.totalItems > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-muted-foreground" data-history-pagination>
                    <span>Showing {from} – {to} of {pg.totalItems} invitation{pg.totalItems === 1 ? "" : "s"}</span>
                    <Pager page={pg.page} pages={pg.totalPages} onPage={setPage} />
                </div>
            )}

            {details && (
                <CampaignDetails
                    eventId={event.id} campaign={details} whatsappOn={whatsappOn} templateLabel={templateName(details.template_code)}
                    onClose={() => setDetails(null)}
                    onExport={() => void exportReport(details)}
                />
            )}
            <DeletePopup
                open={!!deleting} onClose={() => setDeleting(null)} busy={del.isPending}
                title="Delete invitation?"
                description={deleting?.status === "scheduled"
                    ? <>&ldquo;{deleting.name}&rdquo; is scheduled and will <strong>not be sent</strong>. Your guests stay on the guest list.</>
                    : <>&ldquo;{deleting?.name}&rdquo; and its delivery history will be removed from Invitation History. Guests who already got it keep it, and your guests stay on the guest list.</>}
                onConfirm={() => deleting && del.mutate(deleting.key, { onSuccess: () => { setDeleting(null); if (details?.key === deleting.key) setDetails(null); } })}
            />
            <Dialog open={!!resending} onOpenChange={(o) => !o && !resend.isPending && setResending(null)}>
                <DialogContent data-resend-confirm>
                    <DialogHeader>
                        <DialogTitle>Resend this invitation?</DialogTitle>
                        <DialogDescription>
                            {resending?.channel === "whatsapp" ? <>&ldquo;{resending.name}&rdquo; goes again, now, to the {num(Math.max(0, resending.recipients - resending.opened))} of {num(resending.recipients)} guests who have not tapped View Invitation, failed ones included. Guests who only read the message get it a second time.</> : <>
                            &ldquo;{resending?.name}&rdquo; goes again, now, to every guest who has not opened it yet
                            {resending ? ` (${num(Math.max(0, resending.recipients - resending.opened))} of ${num(resending.recipients)})` : ""} — failed ones included. Guests who opened it are not sent it twice.</>}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" disabled={resend.isPending} onClick={() => setResending(null)}>Cancel</Button>
                        <Button disabled={resend.isPending} onClick={() => resending && resend.mutate(resending.key, { onSettled: () => setResending(null) })}>
                            {resend.isPending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}Resend
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function Metric({ n, rate, hidden }: { n: number; rate: string; hidden?: boolean }) {
    if (hidden) return <span className="text-muted-foreground">—</span>;
    return (
        <span className="block leading-tight">
            <span className="block font-semibold text-foreground">{num(n)}</span>
            <span className="block text-[11.5px] text-muted-foreground">{rate}</span>
        </span>
    );
}

function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
    const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((p) => p === 1 || p === pages || Math.abs(p - page) <= 1);
    return (
        <div className="flex items-center gap-1.5">
            <Button variant="outline" size="icon" className="size-9" disabled={page <= 1} onClick={() => onPage(1)} aria-label="First page"><ChevronsLeft className="size-4" /></Button>
            <Button variant="outline" size="icon" className="size-9" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft className="size-4" /></Button>
            {nums.map((p, i) => (
                <span key={p} className="flex items-center gap-1.5">
                    {i > 0 && p - nums[i - 1] > 1 && <span className="px-1">…</span>}
                    <Button variant={p === page ? "default" : "outline"} size="icon" className="size-9" onClick={() => onPage(p)} aria-current={p === page ? "page" : undefined}>{p}</Button>
                </span>
            ))}
            <Button variant="outline" size="icon" className="size-9" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight className="size-4" /></Button>
            <Button variant="outline" size="icon" className="size-9" disabled={page >= pages} onClick={() => onPage(pages)} aria-label="Last page"><ChevronsRight className="size-4" /></Button>
        </div>
    );
}

/* ── View Details: who got it, and what each guest did ─────────────────── */

const SHOW = [
    { v: ALL, label: "All Guests" },
    { v: "opened", label: "Opened" },
    { v: "not_opened", label: "Not Opened" },
    { v: "failed", label: "Failed" },
];

function CampaignDetails({
    eventId, campaign: c, templateLabel, whatsappOn, onClose, onExport,
}: {
    eventId: number;
    campaign: InvitationCampaign;
    templateLabel: string;
    whatsappOn: boolean;
    onClose: () => void;
    onExport: () => void;
}) {
    const fullStamp = useFullStamp();
    const [page, setPage] = useState(1);
    const [show, setShow] = useState(ALL);
    const [removing, setRemoving] = useState<InvitationSendRow | null>(null);
    const rowsQ = useInvitationSends({
        eventId, campaign: c.key, page, limit: 10,
        status: show === "failed" ? "failed" : undefined,
        opened: show === "opened" ? "yes" : show === "not_opened" ? "no" : undefined,
    });
    const resend = useResendInvitation();
    const remove = useRemoveInvitationRecipient();
    const shown = rowsQ.data?.rows ?? [];
    const pages = rowsQ.data?.pagination.totalPages ?? 1;
    const noTrack = c.status === "scheduled" || c.status === "recorded";
    const contact = (r: InvitationSendRow) => (c.channel === "email" ? r.guest?.email : [r.guest?.dial_code, r.guest?.mobile].filter(Boolean).join(" ")) || "—";

    return (
        <ActionSheet open onClose={onClose} icon={Eye} title={c.name} subtitle={`${CHANNEL_META[c.channel].tab} · ${templateLabel} · ${fullStamp(c.sent_on)}`} width={820}
            footer={<>
                <Button variant="outline" onClick={onClose}>Close</Button>
                <Button onClick={onExport}><Download className="size-4" />Export Report</Button>
            </>}>
            <div className="flex flex-wrap items-center gap-2" data-details-head>
                <ChannelPill channel={c.channel} /><StatusPill status={c.status} />
                {c.subject && <span className="truncate text-[12px] text-muted-foreground">Subject: {c.subject}</span>}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" data-details-stats>
                {[
                    ["Recipients", num(c.recipients), ""],
                    c.channel === "whatsapp" ? ["Sent", num(sentOf(c)), pct(sentOf(c), c.recipients)] : ["Delivered", num(c.delivered), pct(c.delivered, c.recipients)],
                    ["Opened", noTrack ? "—" : num(c.opened), noTrack ? "" : pct(c.opened, sentOf(c))],
                    ["Clicked", noTrack ? "—" : num(c.clicked), noTrack ? "" : pct(c.clicked, sentOf(c))],
                    ["RSVP", num(c.rsvp), pct(c.rsvp, sentOf(c))],
                ].map(([label, value, rate]) => (
                    <div key={label} className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                        <p className="text-[11.5px] text-muted-foreground">{label}</p>
                        <p className="text-[17px] font-bold text-foreground">{value} {rate && <span className="text-[11.5px] font-semibold text-muted-foreground">{rate}</span>}</p>
                    </div>
                ))}
            </div>
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Show">
                {SHOW.filter((s) => c.channel !== "whatsapp" || s.v !== "not_opened").map((s) => (
                    <button key={s.v} type="button" role="tab" aria-selected={show === s.v} onClick={() => { setShow(s.v); setPage(1); }}
                        className={cn("h-8 rounded-full border px-3 text-[12px] font-semibold", show === s.v ? "border-primary bg-primary/10 text-primary" : "border-border text-foreground hover:bg-muted")}>
                        {s.label}
                    </button>
                ))}
            </div>
            <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full min-w-[640px] text-[12.5px]" data-details-table>
                    <thead className="bg-muted/40 text-left font-semibold">
                        <tr className="[&>th]:px-3 [&>th]:py-2"><th>Guest</th><th>Status</th><th>Opened</th><th>Clicked</th><th className="text-right">Actions</th></tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                        {rowsQ.isLoading && <tr><td colSpan={5} className="p-3"><Skeleton className="h-8 w-full" /></td></tr>}
                        {!rowsQ.isLoading && !shown.length && <tr><td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">No guests here.</td></tr>}
                        {shown.map((r) => (
                            <tr key={r.id} className="[&>td]:px-3 [&>td]:py-2" data-detail-row={r.guest?.name ?? r.id}>
                                <td>
                                    <p className="font-semibold text-foreground">{r.guest?.name ?? "Removed guest"}</p>
                                    <p className="text-[11.5px] text-muted-foreground">{contact(r)}</p>
                                </td>
                                <td>
                                    <span className={cn("rounded-full px-2 py-0.5 text-[11.5px] font-semibold", rowStatus(c, r.status).cls)}>{rowStatus(c, r.status).label}</span>
                                    {r.failed_reason && <p className="mt-0.5 max-w-[220px] text-[11px] text-destructive">{r.failed_reason}</p>}
                                </td>
                                <td className="whitespace-nowrap">{noTrack ? "—" : r.opened_at ? fullStamp(r.opened_at) : <span className="text-muted-foreground">{c.channel === "whatsapp" ? "—" : "Not yet"}</span>}</td>
                                <td className="whitespace-nowrap">{noTrack ? "—" : r.clicked_at ? fullStamp(r.clicked_at) : <span className="text-muted-foreground">—</span>}</td>
                                <td className="text-right">
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="ghost" size="icon" className="size-7" aria-label={`Actions for ${r.guest?.name ?? "guest"}`}><MoreHorizontal className="size-4" /></Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                            <DropdownMenuItem disabled={!r.guest || r.status === "scheduled" || c.status === "recorded" || !canSend(c, whatsappOn) || resend.isPending} onClick={() => resend.mutate(r.id)}><RefreshCw className="size-4" />Resend to this Guest</DropdownMenuItem>
                                            <DropdownMenuItem variant="destructive" onClick={() => setRemoving(r)}><Trash2 className="size-4" />Remove from this Invitation</DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {pages > 1 && <div className="flex justify-end"><Pager page={page} pages={pages} onPage={setPage} /></div>}
            <DeletePopup
                open={!!removing} onClose={() => setRemoving(null)} busy={remove.isPending} confirmLabel="Remove"
                title="Remove guest from invitation?"
                description={<>{removing?.guest?.name ?? "This guest"} leaves this invitation&apos;s list and counts. The guest stays on your guest list.</>}
                onConfirm={() => removing && remove.mutate(removing.id, { onSuccess: () => setRemoving(null) })}
            />
        </ActionSheet>
    );
}

/* ── Export Report: one CSV row per guest ───────────────────────────────── */

function saveReport(c: InvitationCampaign, rows: InvitationSendRow[], templateLabel: string, fullStamp: Stamp) {
    const head = ["Campaign", "Channel", "Template", "Guest", "Email", "Mobile", "Group", "Status", "Sent At", "Opened At", "Clicked At", "Failed Reason"];
    const lines = rows.map((r) => [
        c.name, CHANNEL_META[c.channel].tab, templateLabel, r.guest?.name ?? "Removed guest", r.guest?.email ?? "",
        [r.guest?.dial_code, r.guest?.mobile].filter(Boolean).join(" "), r.guest?.group?.name ?? "", rowStatus(c, r.status).label,
        r.status === "scheduled" ? fullStamp(r.scheduled_at) : fullStamp(r.sent_at), r.opened_at ? fullStamp(r.opened_at) : "", r.clicked_at ? fullStamp(r.clicked_at) : "",
        r.failed_reason ?? "",
    ]);
    downloadCsv(`${c.name || "invitation"}-report`, [head, ...lines]);
    toast.success(`Report exported (${rows.length} guest${rows.length === 1 ? "" : "s"}).`);
}
