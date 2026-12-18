/**
 * Chart colours for the whole portal (2026-12-18, dataviz review).
 *
 * ONE colour per meaning, used by every chart, legend, tile and pill that shows
 * that meaning — the dashboard, event Analytics, the RSVPs page and Reports used
 * to give "Confirmed" four different colours. The values are CSS variables
 * (globals.css: `--viz-*`, a light and a dark set), so dark mode gets its own
 * step of each hue instead of a light-mode hex on a dark card.
 *
 * Each group was checked with the dataviz skill's validator in BOTH modes
 * (colour-blind separation, normal-vision floor, lightness band, contrast):
 *   RSVP     green / violet / magenta (+ neutral)          all pairs pass
 *   Event    blue / yellow / aqua / red (+ neutral), ring order as listed below
 *   Channel  aqua / blue / orange                          all pairs pass
 * A group never shares a hue with another group shown on the same page.
 * Labels stay with each screen (the wording is a separate decision).
 */

/** RSVP answer. `pending` = no answer yet. */
export const RSVP_COLOR = {
    attending: "var(--viz-green)",
    maybe: "var(--viz-violet)",
    declined: "var(--viz-magenta)",
    pending: "var(--viz-neutral)",
} as const;

/**
 * Event status. In a donut keep this ORDER (live, draft, upcoming, cancelled,
 * past): yellow and red, and aqua and red, never touch in dark mode that way.
 */
export const EVENT_STATUS_COLOR = {
    live: "var(--viz-blue)",
    draft: "var(--viz-yellow)",
    upcoming: "var(--viz-aqua)",
    cancelled: "var(--viz-red)",
    past: "var(--viz-neutral)",
} as const;

/** Message channel / invite source (Reports). */
export const CHANNEL_COLOR = {
    whatsapp: "var(--viz-aqua)",
    email: "var(--viz-blue)",
    sms: "var(--viz-orange)",
    import: "var(--viz-yellow)",
    manual: "var(--viz-neutral)",
} as const;

/** A single-series chart (Events by Month). */
export const SERIES_COLOR = "var(--viz-violet)";

/** The empty ring / the "rest" of a share: the muted surface, never a data colour. */
export const EMPTY_COLOR = "var(--muted)";

/** A soft background tint of a chart colour, for tiles and pills (works in both modes). */
export const tint = (color: string, pct = 14) => `color-mix(in oklab, ${color} ${pct}%, transparent)`;

/** Counts in the portal's locale (1,00,000), one formatter for every chart and tile. */
const NF = new Intl.NumberFormat("en-IN");
export const fmtCount = (n: number | null | undefined) => NF.format(Number(n) || 0);
