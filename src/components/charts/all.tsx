"use client";

import DonutRing from "./donut-ring";
import MonthBars from "./month-bars";
import TrendLines from "./trend-lines";

/**
 * Every recharts chart of the portal behind ONE component, so `lazy.tsx` has a
 * single `import()` and recharts is downloaded once for the whole portal.
 * Turbopack gives each separately bundled use of recharts its own copy
 * (~390 KB each): the Dashboard downloaded it twice, once for its charts and
 * once when prefetching Reports / Subscription (measured 2026-12-18).
 * Add new charts as a new `kind` here; never import recharts in a page.
 */
export type ChartProps =
    | ({ kind: "donut" } & React.ComponentProps<typeof DonutRing>)
    | ({ kind: "month-bars" } & React.ComponentProps<typeof MonthBars>)
    | ({ kind: "trend-lines" } & React.ComponentProps<typeof TrendLines>);

export default function Chart(props: ChartProps) {
    // The charts read only their own props; the extra `kind` is ignored.
    if (props.kind === "donut") return <DonutRing {...props} />;
    if (props.kind === "month-bars") return <MonthBars {...props} />;
    return <TrendLines {...props} />;
}
