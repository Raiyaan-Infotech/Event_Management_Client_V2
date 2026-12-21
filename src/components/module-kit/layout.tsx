"use client";

import { useState } from "react";
import { ChevronDown, Info, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { TONE_TEXT, type Tone } from "./tones";
import { ActionSheet } from "./sheets";

/**
 * Page-level pieces of the event module designs (Agenda, Family, Guests,
 * Participants, RSVP, Wishes, Gallery — Jamal's 2026-11-03 web mockups).
 * Every module page is: ModuleHeader → OverviewCard → CountTabs + toolbar →
 * ListCard(s) → Pager, with a FormPanel on the right or an ActionSheet.
 */

/** "Event Guests" + subtitle, actions on the right. */
export function ModuleHeader({
    title, subtitle, actions,
}: { title: string; subtitle?: string; actions?: React.ReactNode }) {
    return (
        <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
                <h3 className="text-[18px] leading-tight font-bold">{title}</h3>
                {subtitle && <p className="text-[12.5px] text-muted-foreground">{subtitle}</p>}
            </div>
            {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
        </div>
    );
}

/** The pink "Guest Overview" box that holds the stat tiles. Without `title`, just the tiles. */
export function OverviewCard({
    title, icon: Icon, children,
}: { title?: string; icon?: LucideIcon; children: React.ReactNode; columns?: 3 | 4 | 5 | 6 }) {
    // Fit view (2026-11-04): as many tiles per row as the card's own width holds.
    const grid = "grid-cols-[repeat(auto-fit,minmax(112px,1fr))]";
    return (
        <div className="rounded-xl border border-primary/15 bg-primary/5 p-3">
            {title && (
                <p className="mb-2.5 flex items-center gap-2 text-[15px] font-bold text-primary">
                    {Icon && <Icon className="size-[18px]" />} {title}
                </p>
            )}
            <div className={cn("grid gap-2.5", grid)}>{children}</div>
        </div>
    );
}

/** One stat tile: icon, number, label, optional caption ("84.4% response rate"). */
export function StatTile({
    icon: Icon, value, label, caption, tone = "primary", active, onClick,
}: {
    icon: LucideIcon; value: number | string; label: string; caption?: string;
    tone?: Tone; active?: boolean; onClick?: () => void;
}) {
    const Comp = onClick ? "button" : "div";
    return (
        <Comp
            type={onClick ? "button" : undefined}
            onClick={onClick}
            className={cn(
                // The mockup's tile: icon + number / label (label may wrap), caption on its own line.
                "flex min-w-0 flex-col justify-center gap-1 rounded-lg border bg-card px-2.5 py-2 text-left",
                active ? "border-primary ring-1 ring-primary/30" : "border-border",
                onClick && "transition hover:border-primary/40",
            )}
        >
            <div className="flex min-w-0 items-center gap-2">
                <Icon className={cn("size-5 shrink-0", TONE_TEXT[tone])} />
                <div className="min-w-0">
                    <p className="text-[16px] leading-5 font-bold tabular-nums">{typeof value === "number" ? value.toLocaleString() : value}</p>
                    <p className="text-[11.5px] leading-[14px] text-foreground/80" title={label}>{label}</p>
                </div>
            </div>
            {caption && <p className="truncate text-center text-[10.5px] text-muted-foreground" title={caption}>{caption}</p>}
        </Comp>
    );
}

/**
 * A list card with the pink header: "Guest List (48)" + an info note on the
 * right. `collapsible` = the header toggles the body (Family's side groups).
 */
export function ListCard({
    title, icon: Icon, count, note, actions, collapsible, defaultOpen = true, children, className,
}: {
    title: string; icon?: LucideIcon; count?: number; note?: React.ReactNode; actions?: React.ReactNode;
    collapsible?: boolean; defaultOpen?: boolean; children: React.ReactNode; className?: string;
}) {
    const [open, setOpen] = useState(defaultOpen);
    const head = (
        <>
            <span className="flex min-w-0 items-center gap-2 text-[13.5px] font-bold text-primary">
                {Icon && <Icon className="size-[18px] shrink-0" />}
                <span className="truncate">{title}{count !== undefined && ` (${count.toLocaleString()})`}</span>
            </span>
            <span className="flex items-center gap-3">
                {note && <span className="hidden items-center gap-1.5 text-[12px] text-muted-foreground md:flex"><Info className="size-3.5" /> {note}</span>}
                {actions}
                {collapsible && <ChevronDown className={cn("size-4 text-muted-foreground transition", open && "rotate-180")} />}
            </span>
        </>
    );
    const headClass = "flex w-full items-center justify-between gap-3 border-b border-border bg-primary/5 px-4 py-2.5 text-left";
    return (
        <div className={cn("min-w-0 overflow-hidden rounded-xl border border-border bg-card", className)}>
            {collapsible
                ? <button type="button" className={headClass} onClick={() => setOpen((o) => !o)}>{head}</button>
                : <div className={headClass}>{head}</div>}
            {(!collapsible || open) && children}
        </div>
    );
}

/**
 * The right-hand Add / Edit panel (Add Family Member, Add Guest, Add Agenda
 * Session, Create Folder): pink header with an icon, body, a footer row.
 */
export function FormPanel({
    title, icon: Icon, subtitle, children, footer, className, panelRef, sheet, eyebrow,
}: {
    title: string; icon?: LucideIcon; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode;
    className?: string; panelRef?: React.Ref<HTMLDivElement>;
    /** Open as a slide-in panel from the right ("canvas", Jamal 2026-11-04) instead of a card in the page. */
    sheet?: { open: boolean; onClose: () => void; dirty?: boolean };
    /** The Wed Wishes panel header (small pink line above a large title), slide-in only. */
    eyebrow?: string;
}) {
    if (sheet) {
        return (
            <ActionSheet open={sheet.open} onClose={sheet.onClose} dirty={sheet.dirty} icon={Icon} title={title} subtitle={subtitle} footer={footer} width={520} eyebrow={eyebrow}>
                <div className={cn("flex flex-col gap-2.5", COMPACT_FIELDS)}>{children}</div>
            </ActionSheet>
        );
    }
    return (
        <div ref={panelRef} className={cn("flex h-fit min-w-0 flex-col overflow-hidden rounded-xl border border-primary/15 bg-card lg:sticky lg:top-4", className)}>
            <div className="border-b border-primary/15 bg-primary/5 px-4 py-2.5">
                <p className="flex items-center gap-2 text-[14.5px] font-bold text-primary">{Icon && <Icon className="size-4" />} {title}</p>
                {subtitle && <p className="text-[12.5px] text-muted-foreground">{subtitle}</p>}
            </div>
            <div className={cn("flex flex-col gap-2.5 px-4 py-3", COMPACT_FIELDS)}>{children}</div>
            {footer && <div className="grid grid-cols-[1fr_1.6fr] gap-3 border-t border-border px-4 py-3">{footer}</div>}
        </div>
    );
}

/** The compact field sizes every form panel uses. */
const COMPACT_FIELDS = "text-[12.5px] [&_[data-slot=input]]:!h-8 md:[&_[data-slot=input]]:!text-[12.5px] [&_[data-slot=select-trigger]]:!h-8 [&_[data-slot=select-trigger]]:!text-[12.5px] md:[&_textarea]:!text-[12.5px] [&_textarea]:min-h-14";

/** Page grid: the list on the left, a FormPanel on the right. */
export function SplitLayout({ children, aside, asideWidth = 340 }: { children: React.ReactNode; aside: React.ReactNode; asideWidth?: number }) {
    return (
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_clamp(280px,31%,var(--aside))]" style={{ "--aside": `${asideWidth}px` } as React.CSSProperties}>
            <div className="flex min-w-0 flex-col gap-3">{children}</div>
            {aside}
        </div>
    );
}

/** A tinted notice ("This action cannot be undone.", "The guest will remain…"). */
export function Notice({
    tone = "info", icon: Icon = Info, title, children,
}: { tone?: "info" | "success" | "danger" | "warning" | "primary"; icon?: LucideIcon; title?: string; children?: React.ReactNode }) {
    const box = {
        info: "border-border bg-muted/50 text-foreground/80",
        primary: "border-primary/20 bg-primary/5 text-foreground/80",
        success: "border-success/30 bg-success/10 text-foreground/80",
        warning: "border-warning/30 bg-warning/10 text-foreground/80",
        danger: "border-destructive/30 bg-destructive/5 text-destructive",
    }[tone];
    return (
        <div className={cn("flex gap-2.5 rounded-lg border px-3 py-2.5 text-[12.5px]", box)}>
            <Icon className={cn("mt-0.5 size-4 shrink-0", tone === "success" ? "text-success" : tone === "danger" ? "text-destructive" : tone === "primary" ? "text-primary" : "text-muted-foreground")} />
            <div className="min-w-0">
                {title && <p className="font-semibold">{title}</p>}
                {children}
            </div>
        </div>
    );
}
