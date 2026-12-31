"use client";

import {
    Bell, ClipboardCheck, Download, FileDown, FileText, Heart, History, Images, LayoutDashboard, ListChecks, Mail, MailOpen, MapPin, MapPinned, MessagesSquare, Radio, Settings, Share2, Smartphone, SquareCheck,
    UserRound, Users, UsersRound, type LucideIcon,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEventOptions } from "@/hooks/use-client-portal";
import { EVENT_SECTIONS, grantedSections } from "@/lib/navigation";
import type { DerivedStatus } from "@/hooks/use-client-events";

/**
 * An event's sections — the event page's tabs and the event workspace's
 * sidebar (Jamal, 2026-11-04: "View Event" opens its own tab with this menu;
 * Overview is now "Dashboard").
 */
export const EVENT_TABS = [
    { value: "overview", label: "Dashboard" },
    // "Event Information" -> "Event Info" (Jamal, 2026-11-06).
    { value: "information", label: "Event Info" },
    // Invitation Card + Splash Screen as their own sidebar entries (Jamal, 2026-11-17) — the same pages as Edit Event → Invitation Card / Splash Screen.
    { value: "invitation", label: "Invitation" },
    { value: "splash", label: "Splash Screen" },
    // Contact Messages: participants' messages to the contact person (Jamal's 8 screens, 2026-11-11; real backend).
    { value: "contact", label: "Contact" },
    { value: "agenda", label: "Agenda" },
    { value: "venue", label: "Venue" },
    { value: "gallery", label: "Media" },
    { value: "family", label: "Family" },
    { value: "wishes", label: "Wed Wishes" },
    { value: "live", label: "Live Streaming" },
    // Places near the venue chosen from Google Maps suggestions (Jamal, 2026-11-10).
    { value: "nearby", label: "Near By" },
    { value: "social", label: "Social Links" },
    // Files for participants to download (Jamal, 2026-11-10).
    { value: "downloads", label: "Downloads" },
    { value: "guests", label: "Guests" },
    { value: "rsvps", label: "RSVPs" },
    { value: "participants", label: "Participants" },
    // "Menu Settings" -> "App Menu", under the sidebar's SETTING heading (Jamal, 2026-11-06).
    { value: "settings", label: "App Menu" },
    { value: "messages", label: "Messages" },
    // Event Attendance (2026-11-16): the check-ins from the QR scans + Verify / Mark Attendance.
    // File Downloads (2026-11-16): who downloaded which file. Both sit directly under ADDITIONAL MENU —
    // the REPORT → QR Code parent is gone (Jamal, 2026-11-17).
    { value: "attendance", label: "Event Attendance" },
    { value: "file-downloads", label: "File Downloads" },
    // Push Notifications (Jamal's mockup, 2026-12-04): a parent in the sidebar with Notifications + Audience.
    { value: "push", label: "Push Notifications" },
    { value: "activity", label: "Activity Log" },
] as const;

/**
 * The app menu (event_menus slug) behind each section — the workspace sidebar shows them under
 * DEFAULT MENU / ADDITIONAL MENU by that menu's `is_default` (Jamal, 2026-11-06). Sections not
 * listed are not app menus: Dashboard + Event Info go on top, Menu Settings + Activity Log under SETTINGS.
 */
export const TAB_MENU_SLUG: Partial<Record<EventTab, string>> = {
    agenda: "agenda", venue: "venue", gallery: "gallery", family: "family", wishes: "wishes", live: "live-streaming",
    nearby: "near-by", social: "social-links", downloads: "downloads", guests: "guests", rsvps: "rsvp", participants: "participants", messages: "messages",
};
export const TOP_TABS: EventTab[] = ["overview", "information", "invitation", "splash", "contact"];
/** Not app menus, but listed at the end of ADDITIONAL MENU (Jamal, 2026-11-17). */
export const ADDITIONAL_EXTRA_TABS: EventTab[] = ["attendance", "file-downloads", "push"];
/** Sidebar bottom (Jamal, 2026-11-06): SETTING = App Menu; REPORT = Activity Log. */
export const SETTING_TABS: EventTab[] = ["settings"];
export const REPORT_TABS: EventTab[] = ["activity"];

export type EventTab = (typeof EVENT_TABS)[number]["value"];

/** Sections that are not built yet: not in the menu, and their address opens the Dashboard. Empty this to bring them back. */
export const HIDDEN_TABS: EventTab[] = ["messages"];

export const EVENT_TAB_ICONS: Record<EventTab, LucideIcon> = {
    overview: LayoutDashboard, information: FileText, invitation: MailOpen, splash: Smartphone, contact: MessagesSquare, agenda: ListChecks, venue: MapPin, gallery: Images, family: Users,
    wishes: Heart, live: Radio, nearby: MapPinned, social: Share2, downloads: Download, guests: UserRound, rsvps: SquareCheck, participants: UsersRound,
    settings: Settings, messages: Mail, attendance: ClipboardCheck, "file-downloads": FileDown, push: Bell, activity: History,
};

export const EVENT_STATUS: Record<DerivedStatus, { label: string; dot: string; className: string }> = {
    live: { label: "Live", dot: "bg-destructive", className: "bg-destructive/10 text-destructive" },
    upcoming: { label: "Upcoming", dot: "bg-success", className: "bg-success/12 text-success-ink" },
    past: { label: "Completed", dot: "bg-muted-foreground", className: "bg-muted text-muted-foreground" },
    draft: { label: "Draft", dot: "bg-warning", className: "bg-warning/15 text-warning-ink" },
    cancelled: { label: "Cancelled", dot: "bg-foreground/50", className: "bg-foreground/10 text-foreground/70" },
};

/** `?tab=` → a known tab ("schedule" is the old name of Agenda). */
export const tabFrom = (asked: string | null): EventTab => {
    const wanted = asked === "schedule" ? "agenda" : asked;
    return (EVENT_TABS.find((t) => t.value === wanted)?.value ?? "overview") as EventTab;
};

/** The tabs this client's plan grants (Guests / RSVPs / Participants are plan sections). */
export function useVisibleEventTabs() {
    const planOptions = useEventOptions();
    const granted = grantedSections(planOptions.data);
    return EVENT_TABS.filter((t) => {
        if (HIDDEN_TABS.includes(t.value)) return false;
        const gate = EVENT_SECTIONS.find((e) => e.tab === t.value);
        return !gate || (!!planOptions.data && granted.has(gate.section));
    });
}

/**
 * Menu Settings (Jamal, 2026-11-05): every module's settings in one place —
 * `?tab=settings&set=<key>` opens one, `?tab=settings` shows them all. RSVP /
 * Participants follow the plan like their modules. Guests have no settings.
 */
export const SETTINGS_PAGES = [
    { key: "rsvp", label: "RSVP Settings", gate: "rsvp", tab: "rsvps" },
    { key: "participants", label: "Participants Settings", gate: "participants", tab: "participants" },
    { key: "family", label: "Family Settings", tab: "family" },
    { key: "wishes", label: "Wish Settings", tab: "wishes" },
    { key: "contact", label: "Contact Organizer", tab: "contact" },
] as const;

/**
 * App Menu's sub-items open the module's OWN page with its settings open
 * (`?tab=<module>&settings=1`), not a separate settings page (Jamal, 2026-11-18).
 * Each module reads this instead of a local "settings open" state, so the
 * sidebar link, its own ⚙ button and a reload all agree. Closing drops the flag.
 */
export function useSettingsParam(): [boolean, (open: boolean) => void] {
    const params = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();
    const open = params.get("settings") === "1";
    const set = (next: boolean) => {
        if (next === open) return;
        const q = new URLSearchParams(params.toString());
        if (next) q.set("settings", "1"); else q.delete("settings");
        const s = q.toString();
        router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
    };
    return [open, set];
}

export type SettingsKey = (typeof SETTINGS_PAGES)[number]["key"];

export const settingsFrom = (asked: string | null): SettingsKey | null =>
    SETTINGS_PAGES.find((p) => p.key === asked)?.key ?? null;

/** The settings pages this client's plan grants. */
export function useVisibleSettingsPages() {
    const planOptions = useEventOptions();
    const granted = grantedSections(planOptions.data);
    return SETTINGS_PAGES.filter((p) => !("gate" in p) || (!!planOptions.data && granted.has(p.gate)));
}
