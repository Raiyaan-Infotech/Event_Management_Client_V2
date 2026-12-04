"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
    ArrowLeft, ArrowRight, CalendarDays, Check, CircleCheck, Eye, Info, Loader2, Lock, Pause, Pencil, Play, Plus, Trash2, UserPlus, Users, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField, Pager, RowActions, SearchBox, StatusPill, type RowAction } from "@/components/module-kit";
import { cn } from "@/lib/utils";
import type { ClientEvent } from "@/hooks/use-client-events";
import {
    RSVP_LABEL, useAudienceGuests, useCreateAudience, useDeleteAudience, usePushAudience, usePushAudiences, useSetAudienceMembers,
    useSetAudienceStatus, useUpdateAudience, type AudienceGuest, type PushAudience, type RsvpAnswer,
} from "@/hooks/use-push-notifications";
import { Empty, PanelLoading } from "../module-ui";
import { ConfirmPopup, PinkSection, PushHeader, RsvpPill, instantWords, usePushNav } from "./push-ui";

/**
 * Push Notifications → Audience (Jamal's mockup, 2026-12-04): guest groups for push notifications.
 * All Guests (Default) + RSVP-based groups (follow the RSVP) + Custom groups (picked by hand).
 * Decisions: no Duplicate; an inactive audience shows Activate; Add Guests = the Create picker.
 */

const ANSWERS: RsvpAnswer[] = ["yes", "no", "maybe", "none"];
const TYPE_LABEL = { default: "Default", rsvp: "RSVP-based", custom: "Custom" } as const;

function TypePill({ type }: { type: PushAudience["type"] }) {
    return <StatusPill tone={type === "default" ? "muted" : "violet"} className="px-3">{TYPE_LABEL[type]}</StatusPill>;
}
function ActivePill({ status }: { status: PushAudience["status"] }) {
    return status === "active"
        ? <StatusPill tone="success" icon={CircleCheck}>Active</StatusPill>
        : <StatusPill tone="muted" icon={Pause}>Inactive</StatusPill>;
}

export function PushAudiencePanel({ event }: { event: ClientEvent }) {
    const nav = usePushNav();
    if (nav.view === "create") return <AudienceCreate event={event} />;
    if (nav.view === "detail" && nav.id !== null) return <AudienceDetail event={event} id={nav.id} />;
    if (nav.view === "edit" && nav.id) return <AudienceEdit event={event} id={nav.id} />;
    if (nav.view === "members" && nav.id) return <AudienceMembers event={event} id={nav.id} />;
    return <AudienceList event={event} />;
}

const toList = (nav: ReturnType<typeof usePushNav>) => () => nav.go({ view: null, id: null });

/* ── List ───────────────────────────────────────────────────────────────── */

function AudienceList({ event }: { event: ClientEvent }) {
    const nav = usePushNav();
    const query = usePushAudiences(event.id);
    const [search, setSearch] = useState("");
    const [type, setType] = useState("any");
    const [status, setStatus] = useState("any");
    const [page, setPage] = useState(1);
    const [picked, setPicked] = useState<number[]>([]);
    const [pausing, setPausing] = useState<PushAudience | null>(null);
    const [deleting, setDeleting] = useState<PushAudience | null>(null);
    const setActive = useSetAudienceStatus(event.id, () => setPausing(null));
    const remove = useDeleteAudience(event.id, () => setDeleting(null));

    const rows = useMemo(() => query.data?.audiences ?? [], [query.data]);
    const shown = useMemo(() => {
        const q = search.trim().toLowerCase();
        return rows.filter((a) => (type === "any" || a.type === type) && (status === "any" || a.status === status)
            && (!q || `${a.name} ${a.description}`.toLowerCase().includes(q)));
    }, [rows, search, type, status]);
    if (query.isLoading) return <PanelLoading />;
    if (query.isError) return <Empty title="Could not load the audiences">Please try again in a moment.</Empty>;
    const pageRows = shown.slice((page - 1) * 10, page * 10);

    const menu = (a: PushAudience): RowAction[] => {
        const view = { label: "View Details", icon: Eye, onClick: () => nav.go({ view: "detail", id: a.id }) };
        if (a.is_default) return [view];
        return [
            view,
            { label: "Edit Audience", icon: Pencil, onClick: () => nav.go({ view: "edit", id: a.id }) },
            { label: "Manage Members", icon: Users, onClick: () => nav.go({ view: "members", id: a.id }), hidden: a.type !== "custom" },
            a.status === "active"
                ? { label: "Deactivate Audience", icon: Pause, onClick: () => setPausing(a) }
                : { label: "Activate Audience", icon: Play, onClick: () => setActive.mutate({ id: a.id, status: "active" }) },
            { label: "Delete Audience", icon: Trash2, onClick: () => setDeleting(a), danger: true },
        ];
    };

    return (
        <div className="flex flex-col gap-4">
            <PushHeader icon={Users} title="Audience List" subtitle="Manage guest groups for push notifications." />
            <div className="flex flex-wrap items-end gap-3">
                <SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search audiences..." className="max-w-md" />
                <LabeledSelect label="Type" value={type} onChange={(v) => { setType(v); setPage(1); }}
                    options={[{ value: "any", label: "All Types" }, { value: "default", label: "Default" }, { value: "rsvp", label: "RSVP-based" }, { value: "custom", label: "Custom" }]} />
                <LabeledSelect label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }}
                    options={[{ value: "any", label: "All Status" }, { value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]} />
                <Button className="ml-auto" onClick={() => nav.go({ view: "create", id: null })}><Plus className="size-4" /> Create Audience</Button>
            </div>
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
                <table className="w-full min-w-[820px] text-[13px]">
                    <thead>
                        <tr className="bg-primary/8 text-left text-[13.5px] font-bold">
                            <th className="w-10 px-3 py-3"><Checkbox aria-label="Select all" checked={pageRows.length > 0 && pageRows.every((a) => picked.includes(a.id))}
                                onCheckedChange={(v) => setPicked(v ? pageRows.map((a) => a.id) : [])} /></th>
                            <th className="px-3 py-3">Audience Name</th>
                            <th className="px-3 py-3 text-center">Type</th>
                            <th className="px-3 py-3 text-center">Members</th>
                            <th className="px-3 py-3">Last Updated</th>
                            <th className="px-3 py-3">Status</th>
                            <th className="px-3 py-3 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {pageRows.map((a) => (
                            <tr key={a.id} className="border-t border-border hover:bg-primary/[0.03]">
                                <td className="px-3 py-2.5"><Checkbox aria-label={`Select ${a.name}`} checked={picked.includes(a.id)}
                                    onCheckedChange={(v) => setPicked(v ? [...picked, a.id] : picked.filter((x) => x !== a.id))} /></td>
                                <td className="px-3 py-2.5">
                                    <button type="button" onClick={() => nav.go({ view: "detail", id: a.id })} className="flex items-center gap-3 font-semibold hover:text-primary">
                                        <Users className="size-5 text-violet-600" /> {a.name}
                                    </button>
                                </td>
                                <td className="px-3 py-2.5 text-center"><TypePill type={a.type} /></td>
                                <td className="px-3 py-2.5 text-center font-medium tabular-nums">{a.members_count.toLocaleString()}</td>
                                <td className="px-3 py-2.5"><span className="flex items-center gap-2"><CalendarDays className="size-4 text-muted-foreground" /> {a.is_default ? "Always up to date" : instantWords(a.updated_at)}</span></td>
                                <td className="px-3 py-2.5"><ActivePill status={a.status} /></td>
                                <td className="px-3 py-2.5">
                                    <div className="flex items-center justify-end gap-2">
                                        {!a.is_default && (
                                            <Button size="icon" variant="ghost" className="size-8" aria-label={`Edit ${a.name}`} onClick={() => nav.go({ view: "edit", id: a.id })}><Pencil className="size-4" /></Button>
                                        )}
                                        <RowActions items={menu(a)} label={`Actions for ${a.name}`} />
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {!pageRows.length && <tr><td colSpan={7} className="px-3 py-12 text-center text-muted-foreground">No audiences match these filters.</td></tr>}
                    </tbody>
                </table>
            </div>
            <Pager page={page} pageSize={10} total={shown.length} onPage={setPage} noun="audiences" />

            <ConfirmPopup open={!!pausing} onClose={() => setPausing(null)} icon={Pause} tone="amber" title="Deactivate Audience?"
                summary={pausing && <><span className="flex items-center gap-2"><Users className="size-4 text-violet-600" /> {pausing.name}</span><span className="h-5 w-px bg-border" /><span className="font-medium">{pausing.members_count} members</span></>}
                text="This audience will be unavailable for new push notifications until you reactivate it."
                cancelLabel="Keep Active" confirmLabel="Deactivate Audience" busy={setActive.isPending}
                onConfirm={() => pausing && setActive.mutate({ id: pausing.id, status: "inactive" })} />
            <ConfirmPopup open={!!deleting} onClose={() => setDeleting(null)} icon={Trash2} tone="danger" title="Delete Audience?"
                summary={deleting && <><span className="flex items-center gap-2"><Users className="size-4 text-violet-600" /> {deleting.name}</span><span className="h-5 w-px bg-border" /><span className="font-medium">{deleting.members_count} members</span></>}
                text={<>This permanently deletes the audience group.<br />Its members will remain in your event guest list.</>}
                cancelLabel="Cancel" confirmLabel="Delete Audience" busy={remove.isPending}
                onConfirm={() => deleting && remove.mutate(deleting.id)} />
        </div>
    );
}

function LabeledSelect({ label, value, onChange, options, className }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; className?: string }) {
    return (
        <div className="flex flex-col gap-1">
            <span className="text-[12px] font-semibold">{label}</span>
            <Select value={value} onValueChange={onChange}>
                <SelectTrigger className={cn("!h-9 w-[200px] text-[13px]", className)} aria-label={label}><SelectValue /></SelectTrigger>
                <SelectContent>{options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
            </Select>
        </div>
    );
}

const RSVP_FILTER = [{ value: "any", label: "All RSVP statuses" }, ...ANSWERS.map((a) => ({ value: a, label: RSVP_LABEL[a] }))];

/** Guest table with checkboxes (Create Audience → Select Guests, Add Guests). */
function GuestPicker({ guests, selected, onChange }: { guests: AudienceGuest[]; selected: number[]; onChange: (ids: number[]) => void }) {
    const [search, setSearch] = useState("");
    const [rsvp, setRsvp] = useState("any");
    const shown = guests.filter((g) => (rsvp === "any" || g.rsvp === rsvp) && (!search.trim() || g.name.toLowerCase().includes(search.trim().toLowerCase())));
    const all = shown.length > 0 && shown.every((g) => selected.includes(g.id));
    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
                <SearchBox value={search} onChange={setSearch} placeholder="Search guests by name..." />
                <span className="text-[12.5px] font-semibold">RSVP</span>
                <Select value={rsvp} onValueChange={setRsvp}>
                    <SelectTrigger className="!h-9 w-[200px] text-[13px]" aria-label="RSVP filter"><SelectValue /></SelectTrigger>
                    <SelectContent>{RSVP_FILTER.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
            </div>
            <div className="max-h-[360px] overflow-y-auto rounded-lg border border-border">
                <table className="w-full text-[13px]">
                    <thead className="sticky top-0 bg-primary/8 text-left">
                        <tr>
                            <th className="w-10 px-3 py-2"><Checkbox aria-label="Select all guests" checked={all}
                                onCheckedChange={(v) => onChange(v ? [...new Set([...selected, ...shown.map((g) => g.id)])] : selected.filter((id) => !shown.some((g) => g.id === id)))} /></th>
                            <th className="px-3 py-2 font-bold">Guest Name</th>
                            <th className="px-3 py-2 font-bold">RSVP Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        {shown.map((g) => (
                            <tr key={g.id} className="border-t border-border">
                                <td className="px-3 py-2"><Checkbox aria-label={`Select ${g.name}`} checked={selected.includes(g.id)}
                                    onCheckedChange={(v) => onChange(v ? [...selected, g.id] : selected.filter((x) => x !== g.id))} /></td>
                                <td className="px-3 py-2"><span className="flex items-center gap-3 font-semibold"><Users className="size-4 text-violet-600" /> {g.name}</span></td>
                                <td className="px-3 py-2"><RsvpPill value={g.rsvp} /></td>
                            </tr>
                        ))}
                        {!shown.length && <tr><td colSpan={3} className="px-3 py-8 text-center text-muted-foreground">{guests.length ? "No guests match." : "This event has no guests yet."}</td></tr>}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

/* ── Create ─────────────────────────────────────────────────────────────── */

function AudienceCreate({ event }: { event: ClientEvent }) {
    const nav = usePushNav();
    const guests = useAudienceGuests(event.id).data?.participants ?? [];
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [type, setType] = useState<"custom" | "rsvp">("custom");
    const [selected, setSelected] = useState<number[]>([]);
    const [answers, setAnswers] = useState<RsvpAnswer[]>(["yes"]);
    const [tried, setTried] = useState(false);
    const create = useCreateAudience(event.id, toList(nav));
    const matching = guests.filter((g) => answers.includes(g.rsvp));
    const chosen = guests.filter((g) => selected.includes(g.id));

    const submit = () => {
        setTried(true);
        if (!name.trim()) return toast.error("Please enter an audience name.");
        if (type === "custom" && !selected.length) return toast.error("Please select at least one guest.");
        if (type === "rsvp" && !answers.length) return toast.error("Please tick at least one RSVP status.");
        create.mutate({ name: name.trim(), description: description.trim(), type, rsvp_responses: answers, participant_ids: selected });
    };

    return (
        <div className="flex flex-col gap-4">
            <PushHeader icon={Users} title="Create Audience" subtitle="Create a new guest group for push notifications."
                crumbs={[{ label: "Audience List", onClick: toList(nav) }, { label: "Create Audience" }]} />
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
                <div className="flex min-w-0 flex-col gap-4">
                    <PinkSection title="Audience Details">
                        <Row label="Audience Name" required>
                            <Input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !name.trim()} placeholder="e.g. Reception Guests" />
                        </Row>
                        <Row label="Description">
                            <Textarea value={description} maxLength={500} rows={2} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Guests invited to the wedding reception." />
                        </Row>
                        <Row label="Audience Type" required>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <TypeCard checked={type === "custom"} onClick={() => setType("custom")} title="Custom" text="Manually select guests for this audience." />
                                <TypeCard checked={type === "rsvp"} onClick={() => setType("rsvp")} title="RSVP-based" text="Automatically include guests based on their RSVP status." />
                            </div>
                        </Row>
                    </PinkSection>

                    {type === "custom" ? (
                        <PinkSection title="Select Guests"><GuestPicker guests={guests} selected={selected} onChange={setSelected} /></PinkSection>
                    ) : (
                        <>
                            <PinkSection title="RSVP Rules">
                                <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
                                    <span className="text-[13.5px] font-semibold">Include guests with these RSVP statuses <span className="text-destructive">*</span></span>
                                    {ANSWERS.map((a) => (
                                        <label key={a} className="flex cursor-pointer items-center gap-2 text-[13.5px]">
                                            <Checkbox checked={answers.includes(a)} onCheckedChange={(v) => setAnswers(v ? [...answers, a] : answers.filter((x) => x !== a))} /> {RSVP_LABEL[a]}
                                        </label>
                                    ))}
                                </div>
                                <p className="flex items-center gap-2 rounded-lg bg-primary/8 px-3 py-2 text-[12.5px] italic"><Info className="size-4 not-italic" /> Membership updates automatically when guests change their RSVP.</p>
                            </PinkSection>
                            <PinkSection title="Matching Guests">
                                <MemberTable members={matching} empty="No guests match these RSVP statuses yet." />
                            </PinkSection>
                        </>
                    )}
                </div>

                <div className="h-fit overflow-hidden rounded-xl border border-border bg-card lg:sticky lg:top-4">
                    <p className="bg-primary/8 px-4 py-3 text-[15px] font-bold">Audience Summary</p>
                    <div className="flex flex-col gap-3 p-4 text-[13.5px]">
                        <SumRow label="Type"><TypePill type={type} /></SumRow>
                        <SumRow label="Status"><ActivePill status="active" /></SumRow>
                        <SumRow label={type === "custom" ? "Members" : "Matching Guests"}><span className="font-bold">{type === "custom" ? chosen.length : matching.length}</span></SumRow>
                        <div className="border-t border-border pt-3">
                            {type === "custom" ? (
                                <>
                                    <p className="mb-2 text-[14px] font-bold">Selected Guests</p>
                                    <div className="flex max-h-72 flex-col gap-2 overflow-y-auto">
                                        {chosen.map((g) => (
                                            <div key={g.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                                                <span className="flex items-center gap-2 font-semibold"><Users className="size-4 text-violet-600" /> {g.name}</span>
                                                <button type="button" aria-label={`Remove ${g.name}`} onClick={() => setSelected(selected.filter((x) => x !== g.id))}><X className="size-4" /></button>
                                            </div>
                                        ))}
                                        {!chosen.length && <p className="text-[12.5px] text-muted-foreground">No guests selected yet.</p>}
                                    </div>
                                </>
                            ) : (
                                <SumRow label="RSVP Status"><span className="flex flex-wrap justify-end gap-1">{answers.map((a) => <RsvpPill key={a} value={a} />)}</span></SumRow>
                            )}
                        </div>
                    </div>
                </div>
            </div>
            <div className="flex justify-end gap-3 border-t border-border pt-4">
                <Button variant="outline" size="lg" className="min-w-32" disabled={create.isPending} onClick={toList(nav)}>Cancel</Button>
                <Button size="lg" className="min-w-44" disabled={create.isPending} onClick={submit}>{create.isPending && <Loader2 className="size-4 animate-spin" />} Create Audience</Button>
            </div>
        </div>
    );
}

function Row({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
    return (
        <div className="grid items-start gap-2 sm:grid-cols-[180px_minmax(0,1fr)]">
            <span className="pt-2 text-[13.5px] font-semibold">{label}{required && <span className="text-destructive"> *</span>}</span>
            {children}
        </div>
    );
}
function SumRow({ label, children }: { label: string; children: React.ReactNode }) {
    return <div className="flex items-center justify-between gap-3"><span>{label}</span>{children}</div>;
}
function TypeCard({ checked, onClick, title, text }: { checked: boolean; onClick: () => void; title: string; text: string }) {
    return (
        <button type="button" role="radio" aria-checked={checked} onClick={onClick}
            className={cn("flex items-start gap-3 rounded-xl border px-3 py-3 text-left transition", checked ? "border-primary/60 bg-primary/5 ring-1 ring-primary/30" : "border-border hover:bg-muted/50")}>
            <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2", checked ? "border-primary" : "border-muted-foreground/40")}>
                {checked && <span className="size-2.5 rounded-full bg-primary" />}
            </span>
            <span><span className="block text-[14px] font-semibold">{title}</span><span className="block text-[12px] text-muted-foreground">{text}</span></span>
        </button>
    );
}

function MemberTable({ members, empty, numbered }: { members: AudienceGuest[]; empty: string; numbered?: boolean }) {
    return (
        <div className="overflow-hidden rounded-lg border border-border">
            <table className="w-full text-[13px]">
                <thead className="bg-primary/8 text-left"><tr>
                    {numbered && <th className="w-12 px-3 py-2 font-bold">#</th>}
                    <th className="px-3 py-2 font-bold">Guest Name</th><th className="px-3 py-2 font-bold">RSVP Status</th>
                </tr></thead>
                <tbody>
                    {members.map((g, i) => (
                        <tr key={g.id} className="border-t border-border">
                            {numbered && <td className="px-3 py-2">{i + 1}</td>}
                            <td className="px-3 py-2">{numbered ? <span className="font-semibold">{g.name}</span> : <span className="flex items-center gap-3 font-semibold"><Users className="size-4 text-violet-600" /> {g.name}</span>}</td>
                            <td className="px-3 py-2"><RsvpPill value={g.rsvp} /></td>
                        </tr>
                    ))}
                    {!members.length && <tr><td colSpan={numbered ? 3 : 2} className="px-3 py-8 text-center text-muted-foreground">{empty}</td></tr>}
                </tbody>
            </table>
        </div>
    );
}

/* ── Details ────────────────────────────────────────────────────────────── */

function AudienceDetail({ event, id }: { event: ClientEvent; id: number }) {
    const nav = usePushNav();
    const query = usePushAudience(event.id, id);
    const [page, setPage] = useState(1);
    if (query.isLoading) return <PanelLoading />;
    if (!query.data) return <Empty title="Audience not found">It may have been deleted.</Empty>;
    const { audience: a, members } = query.data;
    const SIZE = 8;
    const pageRows = members.slice((page - 1) * SIZE, page * SIZE);
    return (
        <div className="flex flex-col gap-4">
            <PushHeader icon={Users} title="Audience Details" subtitle="View audience information and member preview."
                crumbs={[{ label: "Audience List", onClick: toList(nav) }, { label: "View Details" }]} />
            <div className="grid gap-4 rounded-xl border border-primary/15 bg-primary/5 p-4 md:grid-cols-[auto_minmax(0,1.6fr)_repeat(4,minmax(0,1fr))] md:items-center">
                <span className="grid size-16 place-items-center rounded-xl bg-primary/10 text-violet-600"><Users className="size-8" /></span>
                <div className="min-w-0"><p className="text-[12.5px] text-muted-foreground">Group Name</p><p className="text-[19px] font-bold">{a.name}</p><p className="text-[13px] text-muted-foreground">{a.description}</p></div>
                <Fact label="Type"><TypePill type={a.type} /></Fact>
                <Fact label="Status"><ActivePill status={a.status} /></Fact>
                <Fact label="Members"><span className="text-[20px] font-bold">{a.members_count}</span></Fact>
                <Fact label="Last Updated"><span className="flex items-center gap-1.5 text-[13.5px]"><CalendarDays className="size-4" /> {a.is_default ? "Always up to date" : instantWords(a.updated_at)}</span></Fact>
            </div>
            <div className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <p className="flex items-center gap-2 text-[15px] font-bold"><Users className="size-5 text-violet-600" /> Member Preview ({members.length} Members)</p>
                    <span className="flex items-center gap-1.5 rounded-lg bg-primary/10 px-3 py-1 text-[12.5px] text-primary"><Lock className="size-3.5" /> Read-Only Preview</span>
                </div>
                <div className="px-4 pb-3"><MemberTable members={pageRows} numbered empty="This audience has no members yet." /></div>
                <div className="px-4 pb-4"><Pager page={page} pageSize={SIZE} total={members.length} onPage={setPage} noun="members" /></div>
            </div>
            <div className="flex justify-between gap-3 border-t border-border pt-4">
                <Button variant="outline" size="lg" onClick={toList(nav)}><ArrowLeft className="size-4" /> Back to Audience List</Button>
                {!a.is_default && <Button size="lg" onClick={() => nav.go({ view: "edit", id: a.id })}><Pencil className="size-4" /> Edit Audience</Button>}
            </div>
        </div>
    );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
    return <div className="flex flex-col items-start gap-1 md:border-l md:border-border md:pl-4"><span className="text-[12.5px] text-muted-foreground">{label}</span>{children}</div>;
}

/* ── Edit ───────────────────────────────────────────────────────────────── */

function AudienceEdit({ event, id }: { event: ClientEvent; id: number }) {
    const query = usePushAudience(event.id, id);
    if (query.isLoading) return <PanelLoading />;
    if (!query.data) return <Empty title="Audience not found">It may have been deleted.</Empty>;
    return <AudienceEditForm key={query.data.audience.id} event={event} a={query.data.audience} />;
}

function AudienceEditForm({ event, a }: { event: ClientEvent; a: PushAudience }) {
    const nav = usePushNav();
    const [name, setName] = useState(a.name);
    const [description, setDescription] = useState(a.description);
    const update = useUpdateAudience(event.id, toList(nav));
    const save = () => {
        if (!name.trim()) return toast.error("Please enter an audience name.");
        if (!description.trim()) return toast.error("Please enter a description.");
        update.mutate({ id: a.id, name: name.trim(), description: description.trim() });
    };
    return (
        <div className="flex flex-col gap-4">
            <PushHeader icon={Users} title="Edit Audience" subtitle="Update audience details and manage its settings."
                crumbs={[{ label: "Audience List", onClick: toList(nav) }, { label: "Edit Audience" }]} />
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
                <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
                    <p className="rounded-lg bg-primary/8 px-3 py-2 text-[15px] font-bold">Audience Details</p>
                    <FormField label="Audience Name" required><Input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></FormField>
                    <FormField label="Description" required><Textarea value={description} maxLength={500} rows={3} onChange={(e) => setDescription(e.target.value)} /></FormField>
                    <p className="rounded-lg bg-primary/8 px-3 py-2 text-[15px] font-bold">Audience Settings</p>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <FormField label="Audience Type" note="Audience type is read-only and cannot be changed.">
                            <div className="flex h-10 items-center gap-2 rounded-md border border-input bg-muted/50 px-3 text-[13.5px] text-muted-foreground"><Lock className="size-4" /> {TYPE_LABEL[a.type]}</div>
                        </FormField>
                        <FormField label="Status" note="Change it with Deactivate / Activate in the list.">
                            <div className="flex h-10 items-center gap-2 rounded-md border border-input bg-muted/50 px-3 text-[13.5px] text-muted-foreground"><Lock className="size-4" /> {a.status === "active" ? "Active" : "Inactive"}</div>
                        </FormField>
                    </div>
                </div>
                <div className="h-fit overflow-hidden rounded-xl border border-border bg-card">
                    <div className="flex items-center gap-3 bg-primary/8 p-4">
                        <span className="grid size-14 place-items-center rounded-xl bg-primary/10 text-violet-600"><Users className="size-7" /></span>
                        <div><p className="text-[19px] font-bold">{a.name}</p><div className="mt-1 flex gap-2"><TypePill type={a.type} /><ActivePill status={a.status} /></div></div>
                    </div>
                    <div className="flex flex-col p-4 text-[13.5px]">
                        <SideRow icon={Users} label="Members" value={<span className="font-bold">{a.members_count}</span>} />
                        <SideRow icon={CalendarDays} label="Audience Created" value={instantWords(a.created_at)} />
                        <SideRow icon={CalendarDays} label="Last Updated" value={instantWords(a.updated_at)} />
                        {a.type === "custom" && (
                            <button type="button" onClick={() => nav.go({ view: "members", id: a.id })}
                                className="mt-3 flex items-center justify-between rounded-lg bg-primary/8 px-4 py-3 font-semibold text-primary hover:bg-primary/12">
                                <span className="flex items-center gap-2"><Users className="size-5" /> Manage Members</span><ArrowRight className="size-5" />
                            </button>
                        )}
                    </div>
                </div>
            </div>
            <div className="flex justify-end gap-3 border-t border-border pt-4">
                <Button variant="outline" size="lg" className="min-w-32" disabled={update.isPending} onClick={toList(nav)}>Cancel</Button>
                <Button size="lg" className="min-w-40" disabled={update.isPending} onClick={save}>{update.isPending && <Loader2 className="size-4 animate-spin" />} Save Changes</Button>
            </div>
        </div>
    );
}

function SideRow({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: React.ReactNode }) {
    return (
        <div className="flex items-center justify-between gap-3 border-b border-border py-3">
            <span className="flex items-center gap-3"><Icon className="size-5 text-foreground/70" /> {label}</span><span>{value}</span>
        </div>
    );
}

/* ── Manage Members ─────────────────────────────────────────────────────── */

function AudienceMembers({ event, id }: { event: ClientEvent; id: number }) {
    const query = usePushAudience(event.id, id);
    if (query.isLoading) return <PanelLoading />;
    if (!query.data) return <Empty title="Audience not found">It may have been deleted.</Empty>;
    return <MembersBody key={query.data.audience.id} event={event} a={query.data.audience} initial={query.data.members} />;
}

function MembersBody({ event, a, initial }: { event: ClientEvent; a: PushAudience; initial: AudienceGuest[] }) {
    const nav = usePushNav();
    const guests = useAudienceGuests(event.id).data?.participants ?? [];
    const [ids, setIds] = useState<number[]>(() => initial.map((m) => m.id));
    const [search, setSearch] = useState("");
    const [rsvp, setRsvp] = useState("any");
    const [picked, setPicked] = useState<number[]>([]);
    const [adding, setAdding] = useState(false);
    const [toAdd, setToAdd] = useState<number[]>([]);
    const save = useSetAudienceMembers(event.id, toList(nav));
    const byId = new Map(guests.map((g) => [g.id, g]));
    for (const m of initial) if (!byId.has(m.id)) byId.set(m.id, m);
    const members = ids.map((x) => byId.get(x)).filter((g): g is AudienceGuest => !!g);
    const shown = members.filter((g) => (rsvp === "any" || g.rsvp === rsvp) && (!search.trim() || g.name.toLowerCase().includes(search.trim().toLowerCase())));
    const others = guests.filter((g) => !ids.includes(g.id));

    return (
        <div className="flex flex-col gap-4">
            <PushHeader icon={Users} title="Manage Members" subtitle=""
                crumbs={[{ label: "Audience List", onClick: toList(nav) }, { label: "Manage Members" }]} />
            <div className="-mt-3 flex flex-wrap items-center gap-3 pl-[60px] text-[14px]">
                <span className="text-[18px] font-bold text-primary">{a.name}</span><TypePill type={a.type} /><span className="text-border">|</span>
                <ActivePill status={a.status} /><span className="text-border">|</span><span className="font-medium">{members.length} members</span>
            </div>
            <div className="flex flex-wrap items-end gap-3">
                <SearchBox value={search} onChange={setSearch} placeholder="Search members..." className="max-w-xl" />
                <LabeledSelect label="RSVP Status" value={rsvp} onChange={setRsvp} options={RSVP_FILTER.map((o) => o.value === "any" ? { ...o, label: "All RSVP Statuses" } : o)} />
                <Button className="ml-auto" onClick={() => { setToAdd([]); setAdding(true); }}><UserPlus className="size-4" /> Add Guests</Button>
            </div>
            <div className="overflow-hidden rounded-xl border border-border bg-card">
                <table className="w-full text-[13.5px]">
                    <thead className="bg-primary/8 text-left"><tr>
                        <th className="w-12 px-4 py-3"><Checkbox aria-label="Select all members" checked={shown.length > 0 && shown.every((g) => picked.includes(g.id))}
                            onCheckedChange={(v) => setPicked(v ? shown.map((g) => g.id) : [])} /></th>
                        <th className="px-3 py-3 font-bold">Guest Name</th><th className="px-3 py-3 text-center font-bold">RSVP Status</th><th className="px-4 py-3 text-right font-bold">Remove</th>
                    </tr></thead>
                    <tbody>
                        {shown.map((g) => (
                            <tr key={g.id} className="border-t border-border">
                                <td className="px-4 py-2.5"><Checkbox aria-label={`Select ${g.name}`} checked={picked.includes(g.id)} onCheckedChange={(v) => setPicked(v ? [...picked, g.id] : picked.filter((x) => x !== g.id))} /></td>
                                <td className="px-3 py-2.5"><span className="flex items-center gap-3 font-semibold"><Users className="size-5 text-violet-600" /> {g.name}</span></td>
                                <td className="px-3 py-2.5 text-center"><RsvpPill value={g.rsvp} /></td>
                                <td className="px-4 py-2.5 text-right">
                                    <Button size="icon" variant="ghost" aria-label={`Remove ${g.name}`} onClick={() => setIds(ids.filter((x) => x !== g.id))}><Trash2 className="size-5" /></Button>
                                </td>
                            </tr>
                        ))}
                        {!shown.length && <tr><td colSpan={4} className="px-3 py-10 text-center text-muted-foreground">No members. Click Add Guests to add some.</td></tr>}
                    </tbody>
                </table>
            </div>
            {picked.length > 0 && (
                <div className="flex items-center gap-3">
                    <span className="text-[13px]">{picked.length} selected</span>
                    <Button variant="outline" size="sm" className="text-destructive" onClick={() => { setIds(ids.filter((x) => !picked.includes(x))); setPicked([]); }}><Trash2 className="size-4" /> Remove selected</Button>
                </div>
            )}
            <p className="flex items-center gap-2 rounded-lg bg-primary/8 px-4 py-3 text-[13.5px]"><Info className="size-5 text-violet-600" /> Removing a member only removes them from this audience.</p>
            <div className="flex justify-between gap-3">
                <Button variant="outline" size="lg" onClick={toList(nav)}><ArrowLeft className="size-4" /> Back to Audience List</Button>
                <Button size="lg" className="min-w-44" disabled={save.isPending} onClick={() => save.mutate({ id: a.id, participant_ids: ids })}>
                    {save.isPending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Save Changes
                </Button>
            </div>

            <Dialog open={adding} onOpenChange={setAdding}>
                <DialogContent className="max-w-2xl">
                    <DialogTitle className="text-[20px] font-bold">Add Guests</DialogTitle>
                    <GuestPicker guests={others} selected={toAdd} onChange={setToAdd} />
                    <div className="flex justify-end gap-3">
                        <Button variant="outline" onClick={() => setAdding(false)}>Cancel</Button>
                        <Button disabled={!toAdd.length} onClick={() => { setIds([...ids, ...toAdd]); setAdding(false); }}>Add {toAdd.length || ""} Guest{toAdd.length === 1 ? "" : "s"}</Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
