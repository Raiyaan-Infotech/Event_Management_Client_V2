"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AXIS_TICK, ChartTip, GRID_PROPS } from "./chrome";

/** `label` = the name shown in the tooltip and at the end of the line. */
export type TrendSeries = { key: string; color: string; label?: string };

type Props = {
    data: object[];
    /** The field shown on the X axis ("name", "label"). */
    xKey: string;
    series: TrendSeries[];
    /** Dot radius on each point; 0 = no dots. */
    dot?: number;
    /** recharts XAxis `interval`: a number (show every n+1th label) or "preserveStartEnd". */
    xInterval?: number | "preserveStartEnd";
    margin?: { top?: number; right?: number; left?: number; bottom?: number };
    /** Sizes the chart box (the parent gives the size when left out). */
    className?: string;
    /** One sentence for screen readers ("RSVPs over the last 31 days…"). */
    ariaLabel?: string;
};

/**
 * Lines over time (RSVP trends): event Analytics and Reports. Load it through
 * `LazyTrendLines` (./lazy).
 *
 * One style for both pages (2026-12-18, dataviz review): the themed tooltip,
 * solid hairline grid, and each line's NAME written at its last point, so the
 * lines are told apart by label and not by colour alone.
 */
export default function TrendLines({
    data, xKey, series, dot = 0, xInterval, margin, className, ariaLabel,
}: Props) {
    const last = data.length - 1;
    const names = Object.fromEntries(series.map((s) => [s.key, s.label ?? s.key]));
    // End names of lines that finish at (nearly) the same value would print on
    // top of each other. Each name is placed after the ones before it and moved UP
    // until it is LABEL_GAP px clear of them (down would hit the date labels). Keyed by series, so a repeat
    // render overwrites its own entry instead of piling up.
    const placed = new Map<string, number>();
    const LABEL_GAP = 12;
    const endY = (i: number, y: number) => {
        let out = y;
        for (let moved = true, guard = 0; moved && guard < series.length; guard++) {
            moved = false;
            for (let j = 0; j < i; j++) {
                const other = placed.get(series[j].key);
                if (other !== undefined && Math.abs(out - other) < LABEL_GAP) { out = other - LABEL_GAP; moved = true; }
            }
        }
        placed.set(series[i].key, out);
        return out;
    };
    const lines = series.map((s, i) => (
        <Line
            key={s.key} type="monotone" dataKey={s.key} name={s.label ?? s.key} stroke={s.color} strokeWidth={2}
            dot={dot ? { r: dot } : false} isAnimationActive={false}
            label={(p: { index?: number; x?: number; y?: number }) => (p.index === last && p.x !== undefined && p.y !== undefined ? (
                <text key={`end-${s.key}`} x={p.x + 6} y={endY(i, p.y)} dy={4} fontSize={10.5} fill={s.color} fontWeight={600}>{s.label ?? s.key}</text>
            ) : <g key={`n-${s.key}-${p.index}`} />)}
        />
    ));
    // Room on the right for the end-of-line names.
    const longest = Math.max(0, ...series.map((s) => (s.label ?? s.key).length));
    const m = { top: 8, left: 0, bottom: 0, ...margin, right: Math.max(margin?.right ?? 0, 10 + longest * 6) };

    return (
        <div role="img" aria-label={ariaLabel ?? `Trend of ${series.map((s) => s.label ?? s.key).join(", ")}`} className={className ?? "h-full w-full"}>
            <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} margin={m} accessibilityLayer>
                    <CartesianGrid {...GRID_PROPS} />
                    <XAxis dataKey={xKey} tickLine={false} axisLine={false} tickMargin={8} tick={{ ...AXIS_TICK, fontSize: 10 }} interval={xInterval} />
                    <YAxis tickLine={false} axisLine={false} tick={{ ...AXIS_TICK, fontSize: 10 }} allowDecimals={false} width={40} />
                    <Tooltip cursor={{ stroke: "var(--border)" }} content={<ChartTip names={names} />} />
                    {lines}
                </LineChart>
            </ResponsiveContainer>
        </div>
    );
}
