"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AXIS_TICK, ChartTip, GRID_PROPS } from "./chrome";
import { SERIES_COLOR } from "./palette";

/**
 * Vertical bars per month (Dashboard "Events by Month"), filling its parent
 * box. `label` names the value in the tooltip ("Events", "Guests").
 *
 * All months 0 -> a short message instead of an empty grid with one "0" tick.
 * Keyboard and screen readers: recharts' accessibility layer (arrow keys move
 * between bars) plus a one-line summary as the chart's label.
 *
 * Load it through `LazyMonthBars` (./lazy) so recharts is fetched only when the
 * chart is on screen.
 */
export default function MonthBars({
    data, label, emptyText = "Nothing to show for this year yet.",
}: {
    data: { name: string; value: number }[];
    label: string;
    emptyText?: string;
}) {
    const total = data.reduce((sum, d) => sum + (Number(d.value) || 0), 0);
    if (!total) {
        return <div className="grid h-full place-items-center text-[12px] text-muted-foreground">{emptyText}</div>;
    }
    const top = data.reduce((a, b) => (b.value > a.value ? b : a), data[0]);
    const summary = `${label} by month: ${new Intl.NumberFormat("en-IN").format(total)} in all, most in ${top.name} (${top.value}).`;
    return (
        <div role="img" aria-label={summary} className="h-full w-full">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} accessibilityLayer>
                    <CartesianGrid {...GRID_PROPS} />
                    <XAxis dataKey="name" tickLine={false} axisLine={false} tick={AXIS_TICK} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={AXIS_TICK} width={44} />
                    <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.6 }} content={<ChartTip names={{ value: label }} />} />
                    <Bar dataKey="value" name={label} fill={SERIES_COLOR} radius={[3, 3, 0, 0]} maxBarSize={28} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}
