"use client";

import { Fragment, memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BadgeCheck, CircleCheck, Eye, Filter, Info, Mail, MoreHorizontal, Pencil, Search, Trash2, Upload, UserCheck, Users, ArrowRightLeft, BarChart3 } from "lucide-react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { DeletePopup } from "@/components/module-kit/sheets";
import { cn } from "@/lib/utils";
import { useAllGuestGroups, useDeleteGuest, useGuest, useUpdateGuest, type Guest } from "@/hooks/use-guests";
import { useInvitationAudience, type AudienceGuest, type InviteAudience } from "@/hooks/use-invitation-sends";
import { GuestActionSheet } from "../../../../guests/_components/guest-actions";
import { GuestSheet } from "../../../../guests/_components/guest-sheet";
import { CHANNEL_SHORT, type FlowChannel } from "./compose";
import { APP_NAME } from "@/lib/brand";

/**
 * Step 4 — Select Guests (designs 04_1, 04_2). Send To on top (Jamal,
 * 2026-12-15: "select guest page top show dropdown, that value based show
 * that list"): Guests (not registered) / Participants (registered) / Both.
 * In-App and Push reach registered guests only. Choosing Send To shows its
 * guests with NOBODY ticked — the client ticks who gets it, or uses the
 * select-all box (live run 2026-12-16, #15: everyone was pre-ticked). Row menu per Jamal's marks on 04_2: View Guest
 * Details, Edit Guest, Change Group / Category, Remove from List.
 */

export const AUDIENCE_OPTIONS: { value: InviteAudience; label: string; hint: string }[] = [
    { value: "guest", label: "Guests (Not registered)", hint: `New to the ${APP_NAME} app` },
    { value: "participant", label: "Participants (Registered)", hint: `Have an ${APP_NAME} app account` },
    { value: "both", label: "Both", hint: "Guests and participants" },
];

/** In this Send To? */
export const inAudience = (g: AudienceGuest, who: InviteAudience | null) => !!who && (who === "both" || (who === "participant" ? !!g.registered : !g.registered));
/** A number WhatsApp can use: the server's check. */
const hasWhatsapp = (g: AudienceGuest) => g.whatsapp_ok ?? !!(g.whatsapp || g.mobile);
/** Reachable on this channel? */
export const eligible = (g: AudienceGuest, channel: FlowChannel) => (channel === "email" ? !!g.email : channel === "whatsapp" ? hasWhatsapp(g) : !!g.registered);
export const missingLabel = (channel: FlowChannel) => (channel === "email" ? "Email Not Available" : channel === "whatsapp" ? "No Valid WhatsApp Number" : "No App Account");

type RowMenu = { action: "view" | "edit" | "group" | "remove"; guest: AudienceGuest };
/** Rows drawn at first and added each time the end comes into view. */
const ROWS_STEP = 60;

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

export function SelectGuests({
    eventId, channel, who, picked, onWho, onPicked, onPrevious, onNext,
}: {
    eventId: number; channel: FlowChannel; who: InviteAudience | null; picked: number[];
    onWho: (w: InviteAudience, members: number[]) => void; onPicked: (ids: number[]) => void;
    onPrevious: () => void; onNext: () => void;
}) {
    const audience = useInvitationAudience(eventId);
    const guests = useMemo(() => audience.data?.guests ?? [], [audience.data]);
    const [search, setSearch] = useState("");
    // Typing stays fast: the list follows a moment later, and the rows on screen stay until then.
    const query = useDeferredValue(search.trim().toLowerCase());
    const [group, setGroup] = useState("all");
    const [elig, setElig] = useState("all");
    const [status, setStatus] = useState("all");
    const [onlyEligible, setOnlyEligible] = useState(true);
    const [menu, setMenu] = useState<RowMenu | null>(null);
    const [emptyWho, setEmptyWho] = useState<InviteAudience | null>(null);

    const appOnly = channel === "in_app" || channel === "push";
    const options = appOnly ? AUDIENCE_OPTIONS.filter((o) => o.value === "participant") : AUDIENCE_OPTIONS;
    const pickedSet = useMemo(() => new Set(picked), [picked]);

    const counts = {
        total: guests.length,
        email: guests.filter((g) => !!g.email).length,
        whatsapp: guests.filter(hasWhatsapp).length,
        registered: guests.filter((g) => g.registered).length,
    };
    const members = guests.filter((g) => inAudience(g, who));
    const eligibleMembers = members.filter((g) => eligible(g, channel));
    const selectedEligible = eligibleMembers.filter((g) => pickedSet.has(g.id));

    const rows = useMemo(() => guests.filter((g) => {
        if (!inAudience(g, who)) return false;
        if (query && !`${g.name} ${g.email ?? ""} ${g.mobile ?? ""}`.toLowerCase().includes(query)) return false;
        if (group !== "all" && (group === "none" ? !!g.group : String(g.group?.id) !== group)) return false;
        if (onlyEligible && !eligible(g, channel)) return false;
        if (elig === "email" && !g.email) return false;
        if (elig === "whatsapp" && !hasWhatsapp(g)) return false;
        if (elig === "registered" && !g.registered) return false;
        if (status === "ready" && !eligible(g, channel)) return false;
        if (status === "missing" && eligible(g, channel)) return false;
        if (status === "invited" && !g.invited_at) return false;
        return true;
    }), [guests, who, query, group, onlyEligible, channel, elig, status]);
    // Drawn in parts; ticking all, the counts and the send always work on the whole list.
    const listKey = [who, query, group, onlyEligible, channel, elig, status].join("|");
    const [more, setMore] = useState({ key: listKey, count: ROWS_STEP });
    const drawn = rows.slice(0, more.key === listKey ? more.count : ROWS_STEP);
    const moreRef = useCallback((el: HTMLTableRowElement | null) => {
        if (!el) return;
        const seen = new IntersectionObserver((entries) => {
            if (entries.some((e) => e.isIntersecting)) setMore((m) => ({ key: listKey, count: (m.key === listKey ? m.count : ROWS_STEP) + ROWS_STEP }));
        });
        seen.observe(el);
        return () => seen.disconnect();
    }, [listKey]);
    const tickable = rows.filter((g) => eligible(g, channel));
    const tickableIds = new Set(tickable.map((g) => g.id));

    const chooseWho = (w: InviteAudience) => {
        const inIt = guests.filter((g) => inAudience(g, w));
        if (!inIt.length) { setEmptyWho(w); return; }
        onWho(w, []);
    };
    // In-App / Push: Send To can only be Participants — chosen for the user once the list is in.
    const autoChosen = useRef(false);
    useEffect(() => {
        if (!appOnly || who === "participant" || autoChosen.current || audience.isLoading || !audience.data) return;
        autoChosen.current = true;
        chooseWho("participant");
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [appOnly, who, audience.isLoading, audience.data]);

    // One stable function for every row (see GuestRow); it reads the latest choices.
    const latest = useRef({ picked, onPicked });
    useEffect(() => { latest.current = { picked, onPicked }; });
    const toggle = useCallback((id: number, on: boolean) => {
        const now = latest.current;
        now.onPicked(on ? [...new Set([...now.picked, id])] : now.picked.filter((x) => x !== id));
    }, []);

    const channelWord = channel === "email" ? "Email" : channel === "whatsapp" ? "WhatsApp number" : "App account";

    return (
        <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
                <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Users className="size-6" /></span>
                <div>
                    <h2 className="text-[22px] font-bold text-foreground">Select Guests</h2>
                    <p className="text-[13.5px] text-muted-foreground">Choose the guests who should receive the invitation via {CHANNEL_SHORT[channel]}.</p>
                </div>
            </div>

            {/* Send To — on top; the list follows it. */}
            <section className="rounded-xl border border-border bg-card p-4">
                <p className="mb-2 text-[14px] font-bold text-foreground">Send To <span className="text-destructive">*</span></p>
                <Select value={who ?? ""} onValueChange={(v) => chooseWho(v as InviteAudience)}>
                    <SelectTrigger className="h-11 w-full text-[13px] md:max-w-md" aria-label="Send to"><SelectValue placeholder="Choose who gets this invitation" /></SelectTrigger>
                    <SelectContent>
                        {options.map((o) => (
                            <SelectItem key={o.value} value={o.value} className="text-[13px]">
                                <span className="font-semibold">{o.label}</span><span className="ml-1.5 text-[11.5px] text-muted-foreground">— {o.hint}</span>
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                {appOnly && <p className="mt-2 text-[12px] text-muted-foreground">{CHANNEL_SHORT[channel]} reaches only guests registered in the {APP_NAME} app.</p>}
                {!who && !appOnly && <p className="mt-2 text-[12px] text-muted-foreground">Choose who to send to. Then tick the guests who should get the {channel === "email" ? "email" : "message"}, or use the box at the top of the list to tick all of them.</p>}
            </section>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-guest-stats>
                <Stat tint="bg-primary/5" icon={<Users className="size-6 text-primary" />} label="Total Guests" value={counts.total} />
                <Stat tint="bg-sky-50 dark:bg-sky-500/10" icon={<Mail className="size-6 text-sky-600" />} label="Guests with Email" value={counts.email} pct={pct(counts.email, counts.total)} pctTint="bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300" />
                <Stat tint="bg-emerald-50 dark:bg-emerald-500/10" icon={<FontAwesomeIcon icon={faWhatsapp} className="!size-6 text-emerald-500" />} label="Guests with WhatsApp Number" value={counts.whatsapp} pct={pct(counts.whatsapp, counts.total)} pctTint="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300" />
                <Stat tint="bg-violet-50 dark:bg-violet-500/10" icon={<UserCheck className="size-6 text-violet-600" />} label="Registered Guests" value={counts.registered} pct={pct(counts.registered, counts.total)} pctTint="bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300" />
            </div>

            {who && (
                <>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-border bg-card px-4 py-3 text-[13.5px]" data-selection-bar>
                        <span className="font-semibold">Selected Guests: <span className="text-[18px] font-bold text-primary" data-selected-count>{selectedEligible.length}</span></span>
                        <span className="h-5 w-px bg-border" />
                        <span>Eligible by {CHANNEL_SHORT[channel]}: <strong>{eligibleMembers.length}</strong></span>
                        <span className="h-5 w-px bg-border" />
                        <span>Not Selected: <strong>{members.length - selectedEligible.length}</strong></span>
                        <label className="ml-auto flex items-center gap-2.5 font-medium">
                            <Switch checked={onlyEligible} onCheckedChange={setOnlyEligible} aria-label="Show only eligible guests" />
                            Show only guests with {channelWord} ({eligibleMembers.length})
                        </label>
                        <Button asChild variant="outline" size="sm" className="h-9 text-[12.5px]">
                            <Link href={`/dashboard/events/${eventId}?tab=guests`}><Upload className="size-4" />Import Guests</Link>
                        </Button>
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                        <div className="relative min-w-[240px] flex-1">
                            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, email or mobile..." className="h-10 pl-9 text-[13px]" />
                        </div>
                        <Select value={group} onValueChange={setGroup}>
                            <SelectTrigger className="h-10 w-[170px] text-[13px]" aria-label="Group"><Users className="size-4" /><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Groups</SelectItem>
                                {(audience.data?.groups ?? []).map((g) => <SelectItem key={g.id} value={String(g.id)}>{g.name}</SelectItem>)}
                                <SelectItem value="none">No group</SelectItem>
                            </SelectContent>
                        </Select>
                        <Select value={elig} onValueChange={setElig}>
                            <SelectTrigger className="h-10 w-[170px] text-[13px]" aria-label="Eligibility"><CircleCheck className="size-4" /><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Eligibility</SelectItem>
                                <SelectItem value="email">Has Email</SelectItem>
                                <SelectItem value="whatsapp">Has WhatsApp</SelectItem>
                                <SelectItem value="registered">Registered</SelectItem>
                            </SelectContent>
                        </Select>
                        <Select value={status} onValueChange={setStatus}>
                            <SelectTrigger className="h-10 w-[170px] text-[13px]" aria-label="Status"><BarChart3 className="size-4" /><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Status</SelectItem>
                                <SelectItem value="ready">Invite Ready</SelectItem>
                                <SelectItem value="missing">{missingLabel(channel)}</SelectItem>
                                <SelectItem value="invited">Already Invited</SelectItem>
                            </SelectContent>
                        </Select>
                        {(search || group !== "all" || elig !== "all" || status !== "all") && (
                            <Button variant="outline" className="h-10 text-[13px]" onClick={() => { setSearch(""); setGroup("all"); setElig("all"); setStatus("all"); }}><Filter className="size-4" />Clear</Button>
                        )}
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-border bg-card">
                        {audience.isLoading ? (
                            <div className="flex flex-col gap-2 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
                        ) : (
                            <table className="w-full min-w-[980px] text-[13px]">
                                <thead className="bg-muted/40 text-left text-[12.5px] font-semibold text-foreground">
                                    <tr>
                                        <th className="w-12 px-4 py-3">
                                            <Checkbox aria-label="Select all guests" checked={tickable.length > 0 && tickable.every((g) => pickedSet.has(g.id))}
                                                onCheckedChange={(v) => onPicked(v === true ? [...new Set([...picked, ...tickable.map((g) => g.id)])] : picked.filter((id) => !tickableIds.has(id)))} />
                                        </th>
                                        <th className="w-10 px-2 py-3">#</th>
                                        <th className="px-2 py-3">Guest Name</th>
                                        <th className="px-2 py-3">Email</th>
                                        <th className="px-2 py-3">Mobile Number</th>
                                        <th className="px-2 py-3">Eligibility</th>
                                        <th className="px-2 py-3">Registration</th>
                                        <th className="px-2 py-3">Group / Category</th>
                                        <th className="px-2 py-3">Status</th>
                                        <th className="px-4 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.length === 0 ? (
                                        <tr><td colSpan={10} className="px-4 py-10 text-center text-muted-foreground">
                                            {guests.length ? "No guests match." : "No guests on this event yet. Add or import guests, then come back."}
                                        </td></tr>
                                    ) : drawn.map((g, i) => (
                                        <Fragment key={g.id}>
                                            {/* Coming into view it draws the next rows, before the end is reached (the last line does the same after a jump). */}
                                            {drawn.length < rows.length && i === drawn.length - 15 && <tr key={drawn.length} ref={moreRef} aria-hidden />}
                                            <GuestRow guest={g} no={i + 1} channel={channel} checked={pickedSet.has(g.id)} onToggle={toggle} onMenu={setMenu} />
                                        </Fragment>
                                    ))}
                                    {drawn.length < rows.length && (
                                        <tr key={`end-${drawn.length}`} ref={moreRef}><td colSpan={10} className="px-4 py-4 text-center text-[12.5px] text-muted-foreground">Showing {drawn.length} of {rows.length} guests</td></tr>
                                    )}
                                </tbody>
                            </table>
                        )}
                    </div>
                </>
            )}

            <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
                <Button variant="outline" className="h-11 px-6 text-[14px]" onClick={onPrevious}><ArrowLeft className="size-4" />Previous</Button>
                <Button className="h-11 px-7 text-[14px] font-semibold" disabled={!who || !selectedEligible.length} onClick={onNext}>Next<ArrowRight className="size-4" /></Button>
            </div>

            <RowAction menu={menu} eventId={eventId} onClose={() => setMenu(null)} onRemoved={(id) => onPicked(picked.filter((x) => x !== id))} />

            <Dialog open={!!emptyWho} onOpenChange={(o) => { if (!o) setEmptyWho(null); }}>
                <DialogContent className="sm:max-w-sm" data-empty-audience>
                    <div className="flex flex-col items-center gap-3 text-center">
                        <span className="grid size-14 place-items-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-500/10"><Users className="size-7" /></span>
                        <DialogTitle className="text-[16px]">{emptyWho === "participant" ? "No participants" : "No guests"}</DialogTitle>
                        <DialogDescription className="text-[13px]">
                            {emptyWho === "participant" ? "There are no registered participants in your guest list for this event."
                                : emptyWho === "guest" ? "There are no guests (not registered) in your guest list for this event."
                                    : "There are no guests in your guest list for this event."}
                        </DialogDescription>
                        <Button className="mt-1 h-10 w-full text-[13px] font-semibold" onClick={() => setEmptyWho(null)}>Okay</Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

/** One guest. Memoised: with 1,000 guests a tick or a letter in the search redraws only the rows that changed. */
const GuestRow = memo(function GuestRow({ guest: g, no, channel, checked, onToggle, onMenu }: {
    guest: AudienceGuest; no: number; channel: FlowChannel; checked: boolean;
    onToggle: (id: number, on: boolean) => void; onMenu: (m: RowMenu) => void;
}) {
    const ok = eligible(g, channel);
    return (
        <tr className="border-t border-border" data-guest={g.name}>
            <td className="px-4 py-2.5">
                <Checkbox aria-label={`Select ${g.name}`} disabled={!ok} checked={ok && checked} onCheckedChange={(v) => onToggle(g.id, v === true)} />
            </td>
            <td className="px-2 py-2.5 text-muted-foreground">{no}</td>
            <td className="px-2 py-2.5 font-semibold text-foreground">{g.name}</td>
            <td className="px-2 py-2.5">{g.email || "—"}</td>
            <td className="px-2 py-2.5 whitespace-nowrap">{channel === "whatsapp" && g.whatsapp ? g.whatsapp : g.mobile ? [g.dial_code, g.mobile].filter(Boolean).join(" ") : "—"}</td>
            <td className="px-2 py-2.5">
                <span className="flex flex-wrap gap-1">
                    {g.email && <Chip className="bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300"><Mail className="size-3.5" />Email</Chip>}
                    {hasWhatsapp(g) && <Chip className="bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"><FontAwesomeIcon icon={faWhatsapp} className="!size-3.5" />WhatsApp</Chip>}
                    {!g.email && !hasWhatsapp(g) && <span className="text-muted-foreground">—</span>}
                </span>
            </td>
            <td className="px-2 py-2.5">
                {g.registered
                    ? <Chip className="bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300"><BadgeCheck className="size-3.5" />Registered</Chip>
                    : <Chip className="bg-muted text-muted-foreground">Not Registered</Chip>}
            </td>
            <td className="px-2 py-2.5">{g.group?.name ?? <span className="text-muted-foreground">—</span>}</td>
            <td className="px-2 py-2.5">
                {ok
                    ? <Chip className="bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"><CircleCheck className="size-3.5" />Invite Ready</Chip>
                    : <Chip className="bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300" title={channel === "email" ? "Add an email address to this guest to invite them by email." : channel === "whatsapp" ? "Add a valid mobile or WhatsApp number, with its country code, to this guest." : `This guest has no ${APP_NAME} app account on their mobile number.`}><Info className="size-3.5" />{missingLabel(channel)}</Chip>}
            </td>
            <td className="px-4 py-2.5 text-right">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="outline" size="icon" className="size-8" aria-label={`Actions for ${g.name}`}><MoreHorizontal className="size-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52">
                        <DropdownMenuItem onClick={() => onMenu({ action: "view", guest: g })}><Eye className="size-4" />View Guest Details</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onMenu({ action: "edit", guest: g })}><Pencil className="size-4" />Edit Guest</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onMenu({ action: "group", guest: g })}><ArrowRightLeft className="size-4" />Change Group / Category</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => onMenu({ action: "remove", guest: g })}><Trash2 className="size-4" />Remove from List</DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </td>
        </tr>
    );
});

function Stat({ icon, label, value, pct, tint, pctTint }: { icon: React.ReactNode; label: string; value: number; pct?: number; tint: string; pctTint?: string }) {
    return (
        <div className={cn("flex items-center gap-4 rounded-xl px-4 py-3.5", tint)}>
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-card">{icon}</span>
            <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-foreground">{label}</p>
                <p className="text-[26px] font-bold leading-tight text-foreground">{value}</p>
            </div>
            {pct !== undefined && <span className={cn("rounded-full px-2.5 py-1 text-[12px] font-bold", pctTint)}>{pct}%</span>}
        </div>
    );
}

function Chip({ children, className, title }: { children: React.ReactNode; className?: string; title?: string }) {
    return <span title={title} className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11.5px] font-semibold", className)}>{children}</span>;
}

/** The row menu's actions. After each, the guest list here is fetched again. */
function RowAction({ menu, eventId, onClose, onRemoved }: {
    menu: RowMenu | null; eventId: number; onClose: () => void; onRemoved: (id: number) => void;
}) {
    const qc = useQueryClient();
    const refresh = () => qc.invalidateQueries({ queryKey: ["invitation-sends", "audience"], refetchType: "all" });
    const close = () => { refresh(); onClose(); };
    if (!menu) return null;
    const g = menu.guest;
    if (menu.action === "view") {
        return <ViewOrEdit guestId={g.id} eventId={eventId} startEdit={false} onClose={close} />;
    }
    if (menu.action === "edit") return <ViewOrEdit guestId={g.id} eventId={eventId} startEdit onClose={close} />;
    if (menu.action === "group") return <ChangeGroup guest={g} onClose={close} />;
    return <RemoveGuest guest={g} onClose={close} onRemoved={onRemoved} />;
}

/** View Guest Details / Edit Guest: the Guests page's own panels, with the full guest record. */
function ViewOrEdit({ guestId, eventId, startEdit, onClose }: { guestId: number; eventId: number; startEdit: boolean; onClose: () => void }) {
    const full = useGuest(guestId);
    const [action, setAction] = useState<"view" | "edit">(startEdit ? "edit" : "view");
    if (!full.data) return null;
    if (action === "edit") return <GuestSheet eventId={eventId} guest={full.data as Guest} onClose={onClose} />;
    return <GuestActionSheet action="view" guest={full.data as Guest} eventId={eventId} onClose={onClose} onSwitch={(a) => { if (a === "edit") setAction("edit"); }} />;
}

function ChangeGroup({ guest, onClose }: { guest: AudienceGuest; onClose: () => void }) {
    const groups = useAllGuestGroups();
    const update = useUpdateGuest(() => onClose());
    const [value, setValue] = useState(guest.group ? String(guest.group.id) : "none");
    const list = (groups.data ?? []) as { id: number; name: string }[];
    return (
        <Dialog open onOpenChange={(o) => { if (!o && !update.isPending) onClose(); }}>
            <DialogContent className="sm:max-w-sm" data-change-group>
                <DialogHeader>
                    <DialogTitle>Change Group / Category</DialogTitle>
                    <DialogDescription>Move {guest.name} to another group.</DialogDescription>
                </DialogHeader>
                <Select value={value} onValueChange={setValue}>
                    <SelectTrigger className="h-10 text-[13px]" aria-label="Group"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="none">No group</SelectItem>
                        {list.map((x) => <SelectItem key={x.id} value={String(x.id)}>{x.name}</SelectItem>)}
                    </SelectContent>
                </Select>
                <DialogFooter>
                    <Button variant="outline" disabled={update.isPending} onClick={onClose}>Cancel</Button>
                    <Button disabled={update.isPending} onClick={() => update.mutate({ id: guest.id, data: { group_id: value === "none" ? null : Number(value) } as never })}>Save</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function RemoveGuest({ guest, onClose, onRemoved }: { guest: AudienceGuest; onClose: () => void; onRemoved: (id: number) => void }) {
    const remove = useDeleteGuest();
    return (
        <DeletePopup
            open onClose={onClose} busy={remove.isPending} confirmLabel="Remove"
            title="Remove from list?"
            description={<>{guest.name} will be removed from this event&apos;s guest list. An RSVP they already gave and the audit history are kept.</>}
            onConfirm={() => remove.mutate(guest.id, { onSuccess: () => { onRemoved(guest.id); onClose(); } })}
        />
    );
}
