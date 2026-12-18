"use client";

/**
 * Shared chart chrome (2026-12-18, dataviz review): the same themed tooltip, axis
 * ticks and gridlines on every chart, in light and dark. recharts' own tooltip is a
 * white box with values in the series colour (amber text at 1.9:1), and its
 * default ticks are a fixed #666 — both wrong in dark mode.
 */
export const AXIS_TICK = { fill: "var(--viz-ink-2)", fontSize: 11 };

/** Solid hairline grid (dashed gridlines add noise; the skill lists them as a mistake). */
export const GRID_PROPS = { vertical: false, stroke: "var(--border)" } as const;

type TipItem = { name?: string | number; value?: number | string; color?: string; dataKey?: string | number };

/** The tooltip body: a portal card, a colour key per row, values in normal text colour. */
export function ChartTip({
    active, payload, label, names,
}: {
    active?: boolean;
    payload?: TipItem[];
    label?: string | number;
    /** dataKey -> shown name, when it differs from the key. */
    names?: Record<string, string>;
}) {
    if (!active || !payload?.length) return null;
    return (
        <div className="rounded-md border bg-popover px-2.5 py-1.5 text-[11.5px] text-popover-foreground shadow-md">
            {label !== undefined && label !== "" && <p className="mb-1 font-medium">{label}</p>}
            <ul className="space-y-0.5">
                {payload.map((p, i) => (
                    <li key={String(p.dataKey ?? i)} className="flex items-center gap-2">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} />
                        <span className="text-muted-foreground">{names?.[String(p.dataKey)] ?? p.name}</span>
                        <span className="ml-auto font-medium">{typeof p.value === "number" ? new Intl.NumberFormat("en-IN").format(p.value) : p.value}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}
