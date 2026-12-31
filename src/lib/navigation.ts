import {
    faHouse,
    faCalendarDays,
    faLayerGroup,
    faUserPlus,
    faFileImport,
    faPeopleGroup,
    faPaperPlane,
    faChartColumn,
    faGear,
    faHeadset,
} from "@fortawesome/free-solid-svg-icons"
import { APP_NAME } from "@/lib/brand"

export const SUPPORT_URL = "/dashboard/support"

/**
 * Client portal sidebar.
 *
 * Mostly flat — a client manages a handful of areas, and the collapsible groups
 * the template shipped with were one click of ceremony per item. Only an entry
 * with real children gets a chevron.
 *
 * ── THE GUEST MODULE ─────────────────────────────────────────────────────────
 * Every guest screen breadcrumbs from **Guests** in the designs
 * (`Guests > Add Guest`, `Guests > Manage Groups`, `Guests > Import Guests`,
 * `Guests > Send Message`, `Guests > Messages`), so the routes nest the same
 * way and the sidebar mirrors it. A nav that disagrees with the breadcrumb
 * leaves people unable to tell where they are.
 *
 * Messages keeps its own top-level entry as well as the breadcrumb parent,
 * because it is a destination in its own right — the Analytics cards link
 * straight to `/dashboard/messages` and `/dashboard/rsvps`.
 *
 * Children are listed most-used first, not alphabetically: "All Guests" is what
 * someone wants nine times out of ten, and Import is the rare one.
 *
 * > **`url` must be the real route.** `isActive()` in AppSidebar resolves the
 * > highlight by longest-prefix match over THIS list, so an entry pointing at a
 * > path that does not exist silently steals the highlight from one that does.
 *
 * ── `ready` ──────────────────────────────────────────────────────────────────
 * `false` means the page is not built yet, and the sidebar renders it disabled
 * with a Soon chip rather than as a link to the `[...slug]` "coming soon"
 * placeholder. A nav item that navigates to a dead end is worse than one that
 * says it is not ready — the first looks broken, the second is honest.
 *
 * Flip it to `true` as each page lands. Nothing else needs changing.
 *
 * ── `section` — THE PLAN DECIDES ─────────────────────────────────────────────
 * An entry with a `section` slug shows ONLY when the client's plan grants that
 * menu on the website (`/client/event-options` → `menus` slugs + `portal_sections`).
 * `PlanSectionGate` applies the same rule to the page itself, so a typed URL
 * cannot reach a section the sidebar hides. Entries without `section` —
 * Dashboard, My Events, Templates, Notifications, Notification Templates,
 * Analytics, Billing, Settings — always show.
 *
 * The slugs are `event_menus` rows in the admin's Menu Management: `rsvp` is the
 * existing event menu; the rest are 'portal' group rows created by
 * `apply-portal-section-menus.js`. Rename one here and there together.
 */
export const navMain = [
    /*
      Jamal's sidebar (2026-11-16): exactly these, in this order. Profile removed from
      the sidebar (Jamal, 2026-11-18) — it stays in the header's avatar menu (My Profile). Everything else
      (Allocation Requests, Templates, Messages, Agenda, Notifications, Notification
      Templates) stays reachable from the pages and links that open it, not from the nav.
      Reports = the Analytics page; Subscription = the Billing page.
    */
    { title: "Dashboard", url: "/dashboard", icon: faHouse, items: [] },
    { title: "My Events", url: "/dashboard/events", icon: faCalendarDays, items: [] },
    { title: "Reports", url: "/dashboard/analytics", icon: faChartColumn, items: [] },
    { title: "Subscription", url: "/dashboard/billing", icon: faLayerGroup, items: [] },
    { title: "Settings", url: "/dashboard/settings", icon: faGear, items: [] },
    // The organizer's chat with the EventInvit team (Jamal, 2026-12-30). AppSidebar hides it for an account without one.
    { title: `${APP_NAME} Support Team`, url: SUPPORT_URL, icon: faHeadset, items: [] },
] as { title: string; url: string; icon: typeof faHouse; section?: string; items: { title: string; url: string; icon: typeof faHouse; ready?: boolean }[] }[]

/**
 * Every section slug the plan grants on the website: event menu slugs (e.g.
 * `rsvp`) plus portal section slugs (e.g. `guests`).
 */
/**
 * Plan-gated areas with no sidebar entry — they open from the event view's tabs
 * (2026-11-02). Their old URLs (/dashboard/guests/add, …) still carry the gate.
 */
export const EVENT_SECTIONS = [
    { title: "Guests", url: "/dashboard/guests", section: "guests", tab: "guests" },
    { title: "RSVPs", url: "/dashboard/rsvps", section: "rsvp", tab: "rsvps" },
    { title: "Participants", url: "/dashboard/participants", section: "participants", tab: "participants" },
] as const

export function grantedSections(options?: { menus?: { slug: string }[]; portal_sections?: string[] } | null) {
    return new Set<string>([
        ...(options?.menus ?? []).map((m) => m.slug),
        ...(options?.portal_sections ?? []),
    ])
}

/**
 * The gated sidebar entry a path belongs to, or null when the path is not gated.
 *
 * Longest URL wins — among ALL entries, gated or not — so
 * `/dashboard/messages/notification-templates/5` belongs to Notification
 * Templates, not to Messages, whose URL is also a prefix of it. Notification
 * Templates is always shown, so it must not inherit Messages' plan gate.
 */
export function sectionForPath(pathname: string) {
    const inEvent = pathname.match(/^\/dashboard\/events\/\d+\/(guests|rsvps|participants)(\/|$)/)
    const area = inEvent ? `/dashboard/${inEvent[1]}` : pathname
    const hidden = EVENT_SECTIONS.find((i) => area === i.url || area.startsWith(`${i.url}/`))
    if (hidden) return { title: hidden.title, slug: hidden.section }
    const owner = navMain
        .filter((i) => pathname === i.url || pathname.startsWith(`${i.url}/`))
        .sort((a, b) => b.url.length - a.url.length)[0]
    return owner?.section ? { title: owner.title, slug: owner.section as string } : null
}

/**
 * Icons for the guest sub-pages, used by the Quick Actions cards.
 *
 * The SIDEBAR now carries its own `icon` on each sub-item — it used to render
 * them as text only, which is what made its sub-menus read as a cramped block
 * next to the admin panel's. These stay because the Quick Actions cards pick
 * from them independently.
 */
export const guestActionIcons = {
    add: faUserPlus,
    groups: faPeopleGroup,
    import: faFileImport,
    send: faPaperPlane,
}
