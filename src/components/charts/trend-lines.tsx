"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

export type TrendSeries = { key: string; color: string };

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
    /**
     * "plain" = bare recharts (event Analytics). "shadcn" = inside the shadcn
     * ChartContainer with its tooltip (Reports page); needs `config`, and
     * `className` sizes that container.
     */
    ui?: "plain" | "shadcn";
    config?: ChartConfig;
    className?: string;
};

/**
 * Lines over time (RSVP trends). Load it through `LazyTrendLines` (./lazy).
 * The parent box gives the size in the plain style.
 */
export default function TrendLines({
    data, xKey, series, dot = 0, xInterval, margin, ui = "plain", config, className,
}: Props) {
    const lines = series.map((s) => (
        <Line key={s.key} type="monotone" dataKey={s.key} stroke={s.color} strokeWidth={2} dot={dot ? { r: dot } : false} />
    ));

    if (ui === "shadcn") {
        return (
            <ChartContainer config={config ?? {}} className={className}>
                <LineChart data={data} margin={margin}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey={xKey} tickLine={false} axisLine={false} tickMargin={8} fontSize={10} interval={xInterval} />
                    <YAxis tickLine={false} axisLine={false} fontSize={10} allowDecimals={false} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    {lines}
                </LineChart>
            </ChartContainer>
        );
    }

    return (
        <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={margin}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey={xKey} tickLine={false} axisLine={false} fontSize={10} interval={xInterval} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={10} />
                <Tooltip contentStyle={{ fontSize: 12 }} />
                {lines}
            </LineChart>
        </ResponsiveContainer>
    );
}
