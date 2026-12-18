"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/**
 * Vertical bars per month (Dashboard "Events by Month"), filling its parent
 * box. `label` names the value in the tooltip ("Events", "Guests").
 *
 * Load it through `LazyMonthBars` (./lazy) so recharts is fetched only when the
 * chart is on screen.
 */
export default function MonthBars({ data, label }: { data: { name: string; value: number }[]; label: string }) {
    return (
        <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={11} />
                <Tooltip cursor={{ fill: "rgba(168,85,247,0.08)" }} formatter={(v: number) => [v, label]} />
                <Bar dataKey="value" fill="#C084FC" radius={[3, 3, 0, 0]} maxBarSize={28} />
            </BarChart>
        </ResponsiveContainer>
    );
}
