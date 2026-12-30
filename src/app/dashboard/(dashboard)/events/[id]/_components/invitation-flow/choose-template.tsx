"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowRightLeft, Bell, Braces, Check, Eye, Layers, Monitor, Pencil, Search, Smartphone, Tag, X } from "lucide-react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { ClientEvent } from "@/hooks/use-client-events";
import type { TemplateOption } from "@/hooks/use-client-portal";
import { InvitationCard, type InvitationData } from "@/components/common/invitation-card";
import { TemplateArtwork } from "@/components/common/template-artwork";
import type { WhatsappInfo } from "@/hooks/use-invitation-sends";
import { ChannelPreview } from "./channel-preview";
import { CHANNEL_LABEL, CHANNEL_SHORT, QUICK_TOKENS, type Compose, type FlowChannel } from "./compose";

/**
 * Step 2 — Select Template (designs 02_1, 02_2). The admin's invitation
 * templates the plan allows, by event category: search, sort, a 3-column grid
 * of cards (Preview | Customize), and the Template Preview popup with a view
 * per channel. The card is the same for every channel: Email shows it on top,
 * In-App uses it as the cover, Push as the picture (Jamal, 2026-12-15).
 */

const ALL = "all";
const SORTS = [
    { value: "recommended", label: "Recommended" },
    { value: "name", label: "Name A–Z" },
    { value: "newest", label: "Newest" },
] as const;

type View = FlowChannel;

export function ChooseTemplate({
    templates, loading, categories, eventCategoryId, selected, customImage, data, channel, onPick, onCustomize,
    onPrevious, onNext, onChangeChannel, event, compose, link, code, guestName, whatsapp, previewTemplate = null, componentsOverride, orderOverride,
}: {
    templates: TemplateOption[];
    loading: boolean;
    categories: { id: number; name: string }[];
    eventCategoryId: number | null;
    selected: TemplateOption | null;
    customImage: string;
    data: InvitationData;
    channel: FlowChannel;
    onPick: (t: TemplateOption) => void;
    /** Pick it and go to Customize. */
    onCustomize: (t: TemplateOption) => void;
    onPrevious: () => void;
    onNext: () => void;
    onChangeChannel: () => void;
    event: ClientEvent;
    compose: Compose;
    link: string;
    code: string;
    guestName: string;
    whatsapp?: WhatsappInfo;
    /** The selected card as guests get it (event colour / picture / parts). */
    previewTemplate?: TemplateOption | null;
    componentsOverride?: Parameters<typeof InvitationCard>[0]["componentsOverride"];
    orderOverride?: Parameters<typeof InvitationCard>[0]["orderOverride"];
}) {
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState<string>(ALL);
    const [sort, setSort] = useState<string>("recommended");
    const [previewing, setPreviewing] = useState<TemplateOption | null>(null);

    /** Category tabs: only categories that hold a template (a template with no category suits every one). */
    const tabs = useMemo(() => {
        const used = categories.filter((c) => templates.some((t) => String(t.event_category_id) === String(c.id)));
        // The event's own category first.
        return [...used].sort((a, b) => Number(b.id === eventCategoryId) - Number(a.id === eventCategoryId));
    }, [categories, templates, eventCategoryId]);
    const shown = useMemo(() => {
        const q = search.trim().toLowerCase();
        const list = templates
            .filter((t) => category === ALL || !t.event_category_id || String(t.event_category_id) === category)
            .filter((t) => !q || `${t.name} ${t.code} ${t.style ?? ""} ${t.description ?? ""}`.toLowerCase().includes(q));
        const byName = (a: TemplateOption, b: TemplateOption) => a.name.localeCompare(b.name);
        if (sort === "name") return [...list].sort(byName);
        if (sort === "newest") return [...list].sort((a, b) => Number(b.id) - Number(a.id));
        // Recommended = the event's category first, featured next, then the admin's own order.
        const mine = (t: TemplateOption) => Number(!!eventCategoryId && String(t.event_category_id) === String(eventCategoryId));
        return [...list].sort((a, b) => mine(b) - mine(a) || Number(!!b.is_featured) - Number(!!a.is_featured) || (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) || byName(a, b));
    }, [templates, category, search, sort, eventCategoryId]);

    const artFor = (t: TemplateOption) => (t.background_type === "custom" && customImage ? { ...t, background_image: customImage } : t);
    const channelIcon = channel === "email" ? <Mail className="size-5" /> : channel === "whatsapp" ? <FontAwesomeIcon icon={faWhatsapp} className="!size-5" /> : channel === "in_app" ? <Smartphone className="size-5" /> : <Bell className="size-5" />;

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-[22px] font-bold text-foreground">Select Invitation Template</h2>
                    <p className="text-[13.5px] text-muted-foreground">Choose a professionally designed template for your invitation. You can preview and customize it before sending.</p>
                </div>
                <div className="flex items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 px-3.5 py-2 text-[13.5px]" data-channel-chip>
                    <span className="text-primary">{channelIcon}</span>
                    <span>Channel: <strong>{CHANNEL_SHORT[channel]}</strong></span>
                    <button type="button" onClick={onChangeChannel} className="flex items-center gap-1 text-[12.5px] font-semibold text-primary hover:underline">
                        <ArrowRightLeft className="size-3.5" />Change Channel
                    </button>
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex flex-wrap gap-2" role="tablist" aria-label="Template category">
                    {[{ id: ALL, name: "All Templates" }, ...tabs.map((c) => ({ id: String(c.id), name: c.name }))].map((c) => {
                        const n = c.id === ALL ? templates.length : templates.filter((t) => !t.event_category_id || String(t.event_category_id) === c.id).length;
                        const on = category === c.id;
                        return (
                            <button key={c.id} type="button" role="tab" aria-selected={on} onClick={() => setCategory(c.id)}
                                className={cn("h-10 rounded-lg border px-4 text-[13px] font-semibold transition",
                                    on ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-foreground hover:bg-muted")}>
                                {c.name} ({n})
                            </button>
                        );
                    })}
                </div>
                <div className="ml-auto flex flex-wrap items-center gap-2.5">
                    <div className="relative w-[240px]">
                        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search template by name..." className="h-10 pl-9 text-[13px]" />
                    </div>
                    <span className="text-[13px] text-muted-foreground">Sort by</span>
                    <Select value={sort} onValueChange={setSort}>
                        <SelectTrigger className="h-10 w-[150px] text-[13px]" aria-label="Sort"><SelectValue /></SelectTrigger>
                        <SelectContent>{SORTS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
                    </Select>
                </div>
            </div>

            {loading ? (
                <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[200px] w-full rounded-xl" />)}
                </div>
            ) : shown.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border py-12 text-center">
                    <p className="text-[13.5px] font-semibold text-foreground">No templates match</p>
                    <p className="mt-1 text-[12.5px] text-muted-foreground">
                        {templates.length ? "Try another category or search." : "Your plan has no invitation templates yet. Please contact us to add them."}
                    </p>
                </div>
            ) : (
                <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                    {shown.map((t) => {
                        const on = selected?.code === t.code;
                        return (
                            <div key={t.code} data-template={t.code} role="button" tabIndex={0} aria-pressed={on} aria-label={`Select ${t.name}`}
                                onClick={() => onPick(t)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(t); } }}
                                className={cn("relative flex cursor-pointer gap-4 rounded-xl border-2 bg-card p-3 text-left transition",
                                    on ? "border-primary bg-primary/[0.03] shadow-sm" : "border-border hover:border-primary/40")}>
                                {on && <span className="absolute right-3 top-3 grid size-7 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="size-4" /></span>}
                                <span className="relative block aspect-[4/5] w-[128px] shrink-0 overflow-hidden rounded-lg bg-muted/40">
                                    <TemplateArtwork template={artFor(t)} data={data} className="inset-1" cardClassName="rounded-[3px] shadow-sm" />
                                </span>
                                <div className="flex min-w-0 flex-1 flex-col">
                                    <p className="truncate pr-8 text-[16px] font-bold text-foreground" title={t.name}>{t.name}</p>
                                    <span className="mt-1 w-fit rounded-md bg-sky-50 px-2 py-0.5 text-[11.5px] font-bold uppercase text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">{t.code}</span>
                                    <p className="mt-2 line-clamp-3 text-[12.5px] text-muted-foreground">
                                        {t.description || [t.style, t.background_type].filter(Boolean).join(" · ")}
                                    </p>
                                    <div className="mt-auto flex flex-wrap gap-2 pt-3">
                                        <Button variant="outline" size="sm" className="h-9 px-3 text-[12.5px]" onClick={(e) => { e.stopPropagation(); setPreviewing(t); }}>
                                            <Eye className="size-4" />Preview
                                        </Button>
                                        <Button size="sm" className="h-9 px-3 text-[12.5px] font-semibold" onClick={(e) => { e.stopPropagation(); onCustomize(t); }}>
                                            <Pencil className="size-4" />Customize
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
                <Button variant="outline" className="h-11 px-6 text-[14px]" onClick={onPrevious}><ArrowLeft className="size-4" />Previous</Button>
                <Button className="h-11 px-7 text-[14px] font-semibold" disabled={!selected} onClick={onNext}>Next<ArrowRight className="size-4" /></Button>
            </div>

            {previewing && (
                <TemplatePreview
                    template={previewing}
                    card={selected?.code === previewing.code && previewTemplate ? previewTemplate : artFor(previewing)}
                    componentsOverride={selected?.code === previewing.code ? componentsOverride : undefined}
                    orderOverride={selected?.code === previewing.code ? orderOverride : undefined}
                    categoryName={categories.find((c) => String(c.id) === String(previewing.event_category_id))?.name ?? "All events"}
                    channel={channel}
                    event={event} compose={compose} data={data} link={link} code={code} guestName={guestName} whatsapp={whatsapp}
                    onClose={() => setPreviewing(null)}
                    onSelect={() => { onPick(previewing); setPreviewing(null); }}
                    onCustomize={() => { onCustomize(previewing); setPreviewing(null); }}
                />
            )}
        </div>
    );
}

/** Template Preview (design 02_2): a view per channel, Mobile / Desktop, the template's details. */
function TemplatePreview({
    template, card, componentsOverride, orderOverride, categoryName, channel, event, compose, data, link, code, guestName, whatsapp, onClose, onSelect, onCustomize,
}: {
    template: TemplateOption; card: TemplateOption;
    componentsOverride?: Parameters<typeof InvitationCard>[0]["componentsOverride"];
    orderOverride?: Parameters<typeof InvitationCard>[0]["orderOverride"];
    categoryName: string; channel: FlowChannel; event: ClientEvent; compose: Compose; data: InvitationData;
    link: string; code: string; guestName: string; whatsapp?: WhatsappInfo; onClose: () => void; onSelect: () => void; onCustomize: () => void;
}) {
    const [view, setView] = useState<View>(channel);
    const [mobile, setMobile] = useState(channel !== "email");
    const views: { v: View; label: string; icon: React.ReactNode }[] = [
        { v: "email", label: "Email Preview", icon: <Mail className="size-4" /> },
        { v: "whatsapp", label: "WhatsApp View", icon: <FontAwesomeIcon icon={faWhatsapp} className="!size-4" /> },
        { v: "in_app", label: "In-App View", icon: <Smartphone className="size-4" /> },
        { v: "push", label: "Push View", icon: <Bell className="size-4" /> },
    ];
    return (
        <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
            <DialogContent className="max-h-[92vh] w-[min(1180px,96vw)] max-w-none overflow-y-auto p-0 sm:max-w-none" showCloseButton={false} data-template-preview>
                <div className="flex items-start gap-3 border-b border-border px-6 py-4">
                    <span className="grid size-11 place-items-center rounded-full bg-primary/10 text-primary"><Eye className="size-5" /></span>
                    <div className="flex-1">
                        <DialogTitle className="text-[19px]">Template Preview</DialogTitle>
                        <DialogDescription className="text-[13px]">See how your invitation will look before customizing or sending</DialogDescription>
                    </div>
                    <button type="button" aria-label="Close" onClick={onClose} className="grid size-9 place-items-center rounded-md hover:bg-muted"><X className="size-5" /></button>
                </div>
                <div className="flex flex-wrap items-center gap-3 px-6 pt-4">
                    <div className="flex flex-wrap rounded-lg border border-border p-1" role="tablist" aria-label="Preview channel">
                        {views.map((x) => (
                            <button key={x.v} type="button" role="tab" aria-selected={view === x.v} disabled={x.v === "whatsapp" && !whatsapp?.available}
                                title={x.v === "whatsapp" && !whatsapp?.available ? "WhatsApp is coming soon" : undefined}
                                onClick={() => { setView(x.v); if (x.v !== "email") setMobile(true); }}
                                className={cn("flex h-9 items-center gap-2 rounded-md px-3.5 text-[13px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40",
                                    view === x.v ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted")}>
                                {x.icon}{x.label}
                            </button>
                        ))}
                    </div>
                    {view === "email" && (
                        <div className="flex rounded-lg border border-border p-1">
                            {[{ m: true, label: "Mobile", icon: <Smartphone className="size-4" /> }, { m: false, label: "Desktop", icon: <Monitor className="size-4" /> }].map((x) => (
                                <button key={x.label} type="button" aria-pressed={mobile === x.m} onClick={() => setMobile(x.m)}
                                    className={cn("flex h-9 items-center gap-2 rounded-md px-3.5 text-[13px] font-semibold", mobile === x.m ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted")}>
                                    {x.icon}{x.label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <div className="grid gap-5 px-6 py-5 lg:grid-cols-[minmax(0,1fr)_320px]">
                    <div className="min-w-0 rounded-xl bg-muted/30 p-4">
                        <ChannelPreview channel={view} whatsapp={whatsapp} mobile={view !== "email" || mobile}
                            event={event} compose={compose} template={card} data={data} componentsOverride={componentsOverride} orderOverride={orderOverride}
                            guestName={guestName} link={link} code={code} />
                    </div>
                    <aside className="flex flex-col gap-4 rounded-xl border border-border p-4">
                        <h3 className="text-[17px] font-bold text-foreground">Template Details</h3>
                        <div className="flex gap-3">
                            <span className="relative block aspect-[4/5] w-[88px] shrink-0 overflow-hidden rounded-md bg-muted/40">
                                <TemplateArtwork template={card} data={data} className="inset-1" cardClassName="rounded-[3px]" />
                            </span>
                            <div className="min-w-0">
                                <p className="text-[15px] font-bold text-foreground">{template.name}</p>
                                <span className="mt-1 inline-block rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-bold uppercase text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">{template.code}</span>
                                <p className="mt-1.5 line-clamp-4 text-[12px] text-muted-foreground">{template.description || template.style}</p>
                            </div>
                        </div>
                        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 border-t border-border pt-3 text-[12.5px]">
                            <dt className="flex items-center gap-2 text-muted-foreground"><Tag className="size-4" />Category</dt><dd className="font-medium">{categoryName}</dd>
                            <dt className="flex items-center gap-2 text-muted-foreground"><Layers className="size-4" />Channel</dt><dd className="font-medium">{CHANNEL_LABEL[channel]}</dd>
                            <dt className="flex items-center gap-2 text-muted-foreground"><Monitor className="size-4" />Layout</dt><dd className="font-medium">Responsive (Mobile &amp; Desktop)</dd>
                        </dl>
                        <div className="rounded-lg bg-primary/5 p-3">
                            <p className="flex items-center gap-2 text-[13px] font-bold text-foreground"><Braces className="size-4 text-primary" />Available Dynamic Variables</p>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                                {[...QUICK_TOKENS, "{venue_address}"].map((tok) => (
                                    <span key={tok} className="rounded-md border border-border bg-card px-2 py-1 font-mono text-[11px]">{tok}</span>
                                ))}
                            </div>
                        </div>
                    </aside>
                </div>
                <div className="flex flex-wrap justify-end gap-2.5 border-t border-border px-6 py-4">
                    <Button variant="outline" className="h-10 px-4 text-[13px]" onClick={onCustomize}><Pencil className="size-4" />Customize Template</Button>
                    <Button className="h-10 px-5 text-[13px] font-semibold" onClick={onSelect}><Check className="size-4" />Select This Template</Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
