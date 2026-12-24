"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Bell, CalendarDays, ChevronDown, Clapperboard, Images, LibraryBig, LogOut, MapPin, Tag, Users, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { BrandMark, BrandName } from "@/components/layout/brand-mark";
import {
    Sidebar, SidebarContent, SidebarHeader, SidebarMenu, SidebarMenuAction, SidebarMenuButton, SidebarMenuItem,
    SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem, useKeepMobileSidebarOpen, useSidebar,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { isJoinedOnly } from "@/components/common/event-owner-gate";
import { useClientEvent } from "@/hooks/use-client-events";
import { usePageTitle } from "@/hooks/use-page-title";
import { useDateFormatter } from "@/hooks/use-client-settings";
import {
    ADDITIONAL_EXTRA_TABS, EVENT_STATUS, EVENT_TABS, EVENT_TAB_ICONS, REPORT_TABS, SETTING_TABS, TAB_MENU_SLUG, TOP_TABS, settingsFrom, tabFrom, useVisibleEventTabs, useVisibleSettingsPages,
} from "@/app/dashboard/(dashboard)/events/[id]/_components/event-tabs";
import { useEventOptions } from "@/hooks/use-client-portal";

/**
 * The EVENT WORKSPACE (Jamal's mockup, 2026-11-04): "View Event" opens the
 * event in its own browser tab. The sidebar is the event's menu (Dashboard,
 * Event Information, Agenda, Venue, Gallery, Family, Wed Wishes, Live Streaming,
 * Social Links, Guests, RSVPs, Participants, Menu Settings [RSVP, Participants, Family, Wishes,
 * Contact Person]…) and the top bar shows the
 * event — so every section gets the whole page.
 */

/** Media's child menu (Jamal, 2026-11-07). Each is ?tab=gallery&create=<key>. */
const MEDIA_CHILDREN = [
    ["gallery", "Gallery", Images],
    ["album", "Create Album", LibraryBig],
    ["video", "Create Video", Clapperboard],
    ["short", "Create Short", Zap],
] as const;
/** Push Notifications' child menu (Jamal, 2026-12-04): ?tab=push / ?tab=push&sec=audience. */
const PUSH_CHILDREN = [
    ["notifications", "Notifications", Bell],
    ["audience", "Audience", Users],
] as const;
/** Menu slugs a section may have in the DB — Gallery's became "media" on production (2026-11-07). */
const SLUG_ALIASES: Record<string, string[]> = { gallery: ["gallery", "media"] };

/** The open section. A page under the event (/event/:id/guests/groups, …/rsvps/5) belongs to its section. */
const sectionOf = (pathname: string, eventId: number, asked: string | null) => {
    const sub = pathname.slice(`/event/${eventId}`.length).match(/^\/(guests|rsvps|participants|messages)(\/|$)/);
    return tabFrom(sub ? sub[1] : asked);
};

/** The browser tab: "Event name · Section", so two open events can be told apart. Uses the event already loaded for the top bar. */
export function EventPageTitle({ eventId }: { eventId: number }) {
    const pathname = usePathname();
    const tab = sectionOf(pathname, eventId, useSearchParams().get("tab"));
    const name = useClientEvent(eventId).data?.name?.trim();
    const section = pathname === `/event/${eventId}/edit` ? "Edit Event" : EVENT_TABS.find((t) => t.value === tab)?.label;
    usePageTitle([name, section].filter(Boolean).join(" · "));
    return null;
}

/** The event's sections, as a sidebar. Each one is `?tab=` on /event/:id. */
export function EventSidebar({ eventId }: { eventId: number }) {
    const search = useSearchParams();
    const pathname = usePathname();
    const base = `/event/${eventId}`;
    const tab = sectionOf(pathname, eventId, search.get("tab"));
    const tabs = useVisibleEventTabs();
    const settingsPages = useVisibleSettingsPages();
    // App Menu sub-items open their settings page inside App Menu (`?tab=settings&set=<key>`) — back to
    // the old behaviour (Jamal, 2026-11-18, reverting the "open the module's own page" change).
    const settingsPage = settingsFrom(search.get("set"));
    // Menu Settings opens its list on its own page; the chevron opens / closes it anywhere.
    const [settingsToggled, setSettingsToggled] = useState<boolean | null>(null);
    const settingsOpen = settingsToggled ?? tab === "settings";
    // Media's / Push's child menu is CLOSED by default and opens only on its own section (or when
    // clicked) — not always open on every page (Jamal, 2026-12-18). Clicking the parent hides / shows it.
    const [galleryToggled, setGalleryToggled] = useState<boolean | null>(null);
    const galleryOpen = galleryToggled ?? tab === "gallery";
    const galleryCreate = search.get("create");
    const [pushToggled, setPushToggled] = useState<boolean | null>(null);
    const pushOpen = pushToggled ?? tab === "push";
    const keepMobileSidebarOpen = useKeepMobileSidebarOpen();
    const pushSec = search.get("sec") === "audience" ? "audience" : "notifications";
    const { state } = useSidebar();
    const collapsed = state === "collapsed";
    // DEFAULT MENU / ADDITIONAL MENU = the event's own menus (`is_default`), else the plan's list.
    const event = useClientEvent(eventId).data;
    const planMenus = useEventOptions().data?.menus;
    const isDefaultMenu = (slug: string) => {
        const slugs = SLUG_ALIASES[slug] ?? [slug];
        const m = event?.menus?.find((x) => slugs.includes(x.slug)) ?? planMenus?.find((x) => slugs.includes(x.slug));
        return m ? m.is_default === true || Number(m.is_default) === 1 : false;
    };
    const groups: { key: string; label: string | null; items: typeof tabs }[] = [
        { key: "top", label: null, items: tabs.filter((t) => TOP_TABS.includes(t.value)) },
        { key: "default", label: "Default Menu", items: tabs.filter((t) => TAB_MENU_SLUG[t.value] && isDefaultMenu(TAB_MENU_SLUG[t.value]!)) },
        { key: "additional", label: "Additional Menu", items: [
            ...tabs.filter((t) => TAB_MENU_SLUG[t.value] && !isDefaultMenu(TAB_MENU_SLUG[t.value]!)),
            // Event Attendance + File Downloads: plain entries here, no QR Code parent (Jamal, 2026-11-17).
            ...tabs.filter((t) => ADDITIONAL_EXTRA_TABS.includes(t.value)),
        ] },
        { key: "setting", label: "Setting", items: tabs.filter((t) => SETTING_TABS.includes(t.value)) },
        { key: "report", label: "Report", items: tabs.filter((t) => REPORT_TABS.includes(t.value)) },
    ].filter((g) => g.items.length > 0 && !isJoinedOnly(event));
    return (
        <Sidebar collapsible="icon" className="pointer-events-auto border-r border-border bg-sidebar">
            {/* pointer-events-auto: a module's settings popup switches off clicks outside itself; the sidebar
                stays clickable so any menu opens straight away (Jamal, 2026-11-18). */}
            <SidebarHeader className={cn("sticky top-0 z-50 flex h-14 flex-col justify-center border-b border-border bg-sidebar", collapsed ? "px-1.5" : "px-4")}>
                <Link href="/dashboard" className={cn("flex items-center gap-2.5 no-underline", collapsed && "justify-center")}>
                    <BrandMark />
                    {!collapsed && <BrandName />}
                </Link>
            </SidebarHeader>
            <SidebarContent className="px-2 py-3">
                {groups.map((g, gi) => (
                <div key={g.key} className={cn(gi > 0 && "mt-3")}>
                {g.label && (collapsed
                    ? <div className="mx-2 mb-2 border-t border-border" />
                    : <p className="px-2 pb-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{g.label}</p>)}
                <SidebarMenu className="gap-0.5">
                    {g.items.map((t) => {
                        const Icon = EVENT_TAB_ICONS[t.value];
                        const on = tab === t.value;
                        return (
                            <SidebarMenuItem key={t.value}>
                                {/* Media (was Gallery) is a parent only — no page of its own; its children navigate
                                    (Jamal, 2026-11-07). Collapsed sidebar: the icon opens the Gallery view. */}
                                {/* Push Notifications (Jamal, 2026-12-09): the label opens Notifications and keeps the
                                    child list open; only the chevron closes it. One line (truncated) so the highlight
                                    never comes out shorter than a wrapped label. */}
                                {t.value === "push" && !collapsed ? (
                                    <>
                                        <SidebarMenuButton asChild isActive={on} tooltip={t.label}
                                            className={cn("h-9 gap-3 text-[13.5px]", on && "bg-primary/10 font-semibold text-primary hover:bg-primary/10 hover:text-primary")}>
                                            <Link
                                                href={`${base}?tab=push`} scroll={false} title={t.label}
                                                data-sidebar-keep-mobile-open
                                                onClick={() => {
                                                    setPushToggled(true);
                                                    if (pathname !== base || search.toString() !== "tab=push") keepMobileSidebarOpen();
                                                }}
                                            >
                                                <Icon className="size-[18px]" /> <span>{t.label}</span>
                                            </Link>
                                        </SidebarMenuButton>
                                        <SidebarMenuAction aria-label={pushOpen ? "Hide push notification menu" : "Show push notification menu"}
                                            aria-expanded={pushOpen} onClick={() => setPushToggled(!pushOpen)}>
                                            <ChevronDown className={cn("size-4 transition-transform", pushOpen && "rotate-180")} />
                                        </SidebarMenuAction>
                                    </>
                                ) : t.value === "gallery" && !collapsed ? (
                                    <SidebarMenuButton isActive={on} tooltip={t.label} aria-expanded={galleryOpen} onClick={() => setGalleryToggled(!galleryOpen)}
                                        className={cn("h-9 gap-3 text-[13.5px]", on && "font-semibold text-primary hover:text-primary")}>
                                        <Icon className="size-[18px]" /> <span className="flex-1">{t.label}</span>
                                        <ChevronDown className={cn("size-4 transition-transform", galleryOpen && "rotate-180")} />
                                    </SidebarMenuButton>
                                ) : (
                                    <SidebarMenuButton asChild isActive={on} tooltip={t.label}
                                        className={cn("h-9 gap-3 text-[13.5px]", on && "bg-primary/10 font-semibold text-primary hover:bg-primary/10 hover:text-primary")}>
                                        <Link href={t.value === "overview" ? base : `${base}?tab=${t.value}`} scroll={false}>
                                            <Icon className="size-[18px]" /> <span>{t.label}</span>
                                        </Link>
                                    </SidebarMenuButton>
                                )}
                                {/* Media's child menu: Gallery (Gallery view → Upload Media), Create Album, Create Video, Create Short. */}
                                {t.value === "gallery" && !collapsed && galleryOpen && (
                                    <SidebarMenuSub>
                                        {MEDIA_CHILDREN.map(([key, label, SubIcon]) => {
                                            // Gallery lights up on the Media page; the create items open a panel and drop their param.
                                            const subOn = on && (key === "gallery" ? !galleryCreate || galleryCreate === "gallery" : galleryCreate === key);
                                            return (
                                                <SidebarMenuSubItem key={key}>
                                                    <SidebarMenuSubButton asChild isActive={subOn}
                                                        className={cn("h-8 text-[12.5px]", subOn && "bg-primary/10 font-semibold text-primary")}>
                                                        <Link href={`${base}?tab=gallery&create=${key}`} scroll={false}><SubIcon className="size-3.5" /> <span>{label}</span></Link>
                                                    </SidebarMenuSubButton>
                                                </SidebarMenuSubItem>
                                            );
                                        })}
                                    </SidebarMenuSub>
                                )}
                                {t.value === "push" && !collapsed && pushOpen && (
                                    <SidebarMenuSub>
                                        {PUSH_CHILDREN.map(([key, label, SubIcon]) => {
                                            const subOn = on && pushSec === key;
                                            return (
                                                <SidebarMenuSubItem key={key}>
                                                    <SidebarMenuSubButton asChild isActive={subOn}
                                                        className={cn("h-8 text-[12.5px]", subOn && "bg-primary/10 font-semibold text-primary")}>
                                                        <Link href={key === "audience" ? `${base}?tab=push&sec=audience` : `${base}?tab=push`} scroll={false}><SubIcon className="size-3.5" /> <span>{label}</span></Link>
                                                    </SidebarMenuSubButton>
                                                </SidebarMenuSubItem>
                                            );
                                        })}
                                    </SidebarMenuSub>
                                )}
                                {t.value === "settings" && !collapsed && (
                                    <>
                                        <SidebarMenuAction aria-label={settingsOpen ? "Hide settings list" : "Show settings list"}
                                            onClick={() => setSettingsToggled(!settingsOpen)}>
                                            <ChevronDown className={cn("size-4 transition-transform", settingsOpen && "rotate-180")} />
                                        </SidebarMenuAction>
                                        {settingsOpen && (
                                            <SidebarMenuSub>
                                                {settingsPages.map((p) => {
                                                    const subOn = on && settingsPage === p.key;
                                                    return (
                                                        <SidebarMenuSubItem key={p.key}>
                                                            <SidebarMenuSubButton asChild isActive={subOn}
                                                                className={cn("h-8 text-[12.5px]", subOn && "font-semibold text-primary")}>
                                                                <Link href={`${base}?tab=settings&set=${p.key}`} scroll={false} title={p.label}><span>{p.label}</span></Link>
                                                            </SidebarMenuSubButton>
                                                        </SidebarMenuSubItem>
                                                    );
                                                })}
                                            </SidebarMenuSub>
                                        )}
                                    </>
                                )}
                            </SidebarMenuItem>
                        );
                    })}
                </SidebarMenu>
                </div>
                ))}
            </SidebarContent>
        </Sidebar>
    );
}

/** The top bar's left side: thumbnail, name + status, date, venue, category. */
export function EventTopInfo({ eventId }: { eventId: number }) {
    const fmt = useDateFormatter();
    const event = useClientEvent(eventId).data;
    if (!event) return <div className="min-w-0 flex-1" />;
    const status = EVENT_STATUS[event.derived_status];
    // The top bar shows the CITY only (Jamal, 2026-11-06) — the "City" field is venue_landmark.
    const venue = event.venue_landmark?.trim() || "";
    const badge = (
        <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold", status.className)}>
            <span className={cn("size-1.5 rounded-full", status.dot)} /> {status.label}
        </span>
    );
    return (
        <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="min-w-0">
                <p className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-[15px] leading-tight font-bold" title={event.name}>{event.name}</span>
                    <span className="hidden shrink-0 md:inline-flex">{badge}</span>
                </p>
                {/* On a phone the status goes under the name, so the name has the whole line. */}
                <p className="mt-0.5 flex md:hidden">{badge}</p>
                <p className="hidden min-w-0 items-center gap-3 text-[12px] text-foreground/80 md:flex">
                    <span className="flex shrink-0 items-center gap-1"><CalendarDays className="size-3.5 text-primary" /> {event.start_date ? fmt(event.start_date) : "—"}</span>
                    {venue && <span className="flex min-w-0 items-center gap-1"><MapPin className="size-3.5 shrink-0 text-primary" /> <span className="truncate" title={venue}>{venue}</span></span>}
                    {event.category?.name && (
                        <span className="flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11.5px] font-medium text-primary"><Tag className="size-3" /> {event.category.name}</span>
                    )}
                </p>
            </div>
        </div>
    );
}

/**
 * Exit Event — where the account menu is in the dashboard. The workspace was
 * opened in its own tab, so it closes that tab; if the browser keeps it open
 * (a tab not opened by the portal), it goes back to My Events instead.
 */
export function ExitEventButton() {
    const router = useRouter();
    const exit = () => {
        window.close();
        setTimeout(() => { if (!window.closed) router.push("/dashboard/events"); }, 150);
    };
    return (
        <Button size="sm" variant="outline" className="h-8 border-primary/40 text-primary hover:bg-primary/5 hover:text-primary" onClick={exit}>
            <LogOut className="size-3.5" /> <span className="sr-only sm:not-sr-only">Exit Event</span>
        </Button>
    );
}
