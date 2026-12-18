"use client";

import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { EMPTY_COLOR } from "./palette";

export type DonutSlice = { key: string; value: number; color: string };

// The empty ring is the muted surface, never a data colour: a "Completed" or
// "No response" slice used to be the same light grey, so real data looked empty.
const EMPTY = [{ key: "none", value: 1, color: EMPTY_COLOR }];

/**
 * The coloured ring of a donut chart, filling its parent box. All zero -> one
 * muted ring. Centre text and legend stay with the caller.
 *
 * Slices are separated by a small gap (paddingAngle) on every donut: with the
 * legend, that is the second cue besides colour the dataviz rules require.
 *
 * Load it through `LazyDonutRing` (./lazy) so recharts is fetched only when a
 * chart is on screen, not with the page.
 */
export default function DonutRing({
    slices, innerRadius, outerRadius, paddingAngle = 1.5, startAngle, endAngle,
}: {
    slices: DonutSlice[];
    innerRadius: number;
    outerRadius: number;
    paddingAngle?: number;
    startAngle?: number;
    endAngle?: number;
}) {
    const shown = slices.filter((x) => x.value > 0);
    const data = shown.length ? shown : EMPTY;
    // Pass the angles only when given: an explicit `undefined` overrides
    // recharts' defaults (0 / 360) and draws a NaN path (no ring at all).
    const angles = startAngle !== undefined && endAngle !== undefined ? { startAngle, endAngle } : {};
    return (
        <ResponsiveContainer width="100%" height="100%">
            <PieChart>
                <Pie
                    data={data} dataKey="value" innerRadius={innerRadius} outerRadius={outerRadius}
                    paddingAngle={shown.length > 1 ? paddingAngle : 0} stroke="none" isAnimationActive={false} {...angles}
                >
                    {data.map((x) => <Cell key={x.key} fill={x.color} />)}
                </Pie>
            </PieChart>
        </ResponsiveContainer>
    );
}
