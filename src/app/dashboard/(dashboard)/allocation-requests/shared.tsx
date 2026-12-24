import { Ban, CheckCircle2, Hourglass, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { layoutLocal, layoutYmd, useDateLayout } from "@/hooks/use-client-settings";

/** Small shared bits of the Allocation Requests pages. */

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const pad = (n: number) => String(n).padStart(2, "0");

/** Today as a local calendar date (not `toISOString()`, which is the UTC day). */
export const localToday = () => { const t = new Date(); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };
export const weekday = (d: string) => DAYS[new Date(`${d.slice(0, 10)}T00:00:00`).getDay()];

/**
 * The request pages' date texts, laid out in the client's Date Format setting.
 *
 * A calendar date ("2027-01-13") is shown as-is. A full timestamp ("2026-11-15T19:44:51.000Z") is shown
 * as the viewer's LOCAL date: slicing its first 10 characters gave the UTC day, so a request raised at
 * 01:14 IST on 16 Nov read "15 Nov" (live test 2026-11-16).
 */
export function useAllocationDates() {
    const layout = useDateLayout();
    const prettyDate = (d?: string | null) => {
        if (!d) return "—";
        if (d.length > 10) {
            const x = new Date(d);
            if (!Number.isNaN(x.getTime())) return layoutLocal(layout, x);
        }
        return layoutYmd(layout, d);
    };
    const prettyRange = (a: string, b: string) => (a === b ? prettyDate(a) : `${prettyDate(a)} – ${prettyDate(b)}`);
    const prettyDateTime = (v?: string | null) => {
        if (!v) return "—";
        const x = new Date(v);
        if (Number.isNaN(x.getTime())) return "—";
        const h = x.getHours();
        return `${layoutLocal(layout, x)}, ${pad(h % 12 || 12)}:${pad(x.getMinutes())} ${h < 12 ? "AM" : "PM"}`;
    };
    return { prettyDate, prettyRange, prettyDateTime };
}
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000) + 1;

const STATUS = {
    pending: { label: "Pending Review", cls: "border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300", Icon: Hourglass },
    approved: { label: "Approved", cls: "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300", Icon: CheckCircle2 },
    rejected: { label: "Rejected", cls: "border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-300", Icon: Ban },
    cancelled: { label: "Cancelled", cls: "border-slate-200 dark:border-slate-500/30 bg-slate-100 dark:bg-slate-500/15 text-slate-600 dark:text-slate-300", Icon: XCircle },
} as const;

export function RequestStatusChip({ status, big }: { status: "pending" | "approved" | "rejected" | "cancelled"; big?: boolean }) {
    const s = STATUS[status] ?? STATUS.pending;
    return (
        <span className={cn("inline-flex items-center gap-1 rounded-md border font-semibold whitespace-nowrap", big ? "px-2.5 py-1 text-[13px]" : "px-1.5 py-0.5 text-[11px]", s.cls)}>
            <s.Icon className={big ? "h-4 w-4" : "h-3 w-3"} />{s.label}
        </span>
    );
}
