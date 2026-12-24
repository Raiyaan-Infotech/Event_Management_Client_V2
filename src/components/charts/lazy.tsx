"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import { orChartError } from "@/components/common/section-error";
import type DonutRing from "./donut-ring";
import type MonthBars from "./month-bars";
import type TrendLines from "./trend-lines";
import type { ChartProps } from "./all";

/**
 * Charts loaded on demand (react-best-practices `bundle-dynamic-imports`,
 * 2026-12-18). recharts is a large library; importing it at the top of a page
 * makes every visit download it before the page can show. These fetch it only
 * when a chart renders, with a same-size skeleton meanwhile, so nothing jumps.
 *
 * ONE `import()` for all charts (see ./all): Turbopack copies recharts into
 * every separate `import()`, so two dynamic charts on a page = two downloads.
 *
 * The parent box gives the size (the charts fill 100% x 100%).
 */
const LazyChart = dynamic<ChartProps>(() => import("./all").catch(orChartError), {
    ssr: false,
    loading: () => <Skeleton className="h-full w-full rounded-md" />,
});

export function LazyDonutRing(props: React.ComponentProps<typeof DonutRing>) {
    return <LazyChart kind="donut" {...props} />;
}

export function LazyMonthBars(props: React.ComponentProps<typeof MonthBars>) {
    return <LazyChart kind="month-bars" {...props} />;
}

export function LazyTrendLines(props: React.ComponentProps<typeof TrendLines>) {
    return <LazyChart kind="trend-lines" {...props} />;
}

export type { DonutSlice } from "./donut-ring";
export type { TrendSeries } from "./trend-lines";
