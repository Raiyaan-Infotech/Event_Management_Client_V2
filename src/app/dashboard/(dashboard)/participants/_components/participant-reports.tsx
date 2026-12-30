"use client";

import { useState } from "react";
import { Ban, CheckCircle2, Clock, Eye, FileText, Flag, Loader2, RotateCcw, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
    ActionSheet, CountTabs, DetailRow, DetailSection, ListCard, Notice, Pager, PersonCell, PersonSummary, RowActions, StatusPill,
} from "@/components/module-kit";
import { cn } from "@/lib/utils";
import { useDateFormatter } from "@/hooks/use-client-settings";
import { useEventReports, useSetReportStatus, type EventReport } from "@/hooks/use-event-participants";

/**
 * Participants > Reports (Jamal, 2026-12-30): people of this event whom another participant
 * reported in the app. Block opens the normal Block Participant panel; the EventInvit team sees
 * the same reports in the admin portal. Reports about the organizer or the contact person go to
 * the team only, and nobody here is told who reported.
 */
type Status = EventReport["status"];

const ReportPill = ({ status }: { status: Status }) => (status === "open"
    ? <StatusPill tone="warning" icon={Clock}>Open</StatusPill>
    : <StatusPill tone="success" icon={CheckCircle2}>Closed</StatusPill>);

function PlacePill({ report }: { report: EventReport }) {
    if (report.participant.state === "left") return <StatusPill tone="muted" icon={UserX}>Not in the event</StatusPill>;
    return report.participant.is_blocked ? <StatusPill tone="danger" icon={Ban}>Blocked</StatusPill> : null;
}
const times = (n: number) => (n > 1 ? `Reported ${n} times` : null);

export function ParticipantReports({ eventId, onBlock }: { eventId: number; onBlock: (participantId: number) => void }) {
    const fmt = useDateFormatter();
    const [status, setStatus] = useState<Status>("open");
    const [page, setPage] = useState(1);
    const [openId, setOpenId] = useState<number | null>(null);
    const list = useEventReports(eventId, status, page);
    const change = useSetReportStatus(eventId);
    const { rows = [], counts, pagination } = list.data ?? {};
    const shown = rows.find((r) => r.id === openId);

    // The last report of the last page was closed: one page back.
    if (pagination && !list.isPlaceholderData && page > 1 && page > pagination.totalPages) setPage(Math.max(1, pagination.totalPages));

    const flip = (r: EventReport) => change.mutate({ id: r.id, status: r.status === "open" ? "closed" : "open" }, { onSuccess: () => setOpenId(null) });
    const block = (r: EventReport) => {
        if (!r.participant.id) return;
        setOpenId(null);
        onBlock(r.participant.id);
    };

    return (
        <>
            <ListCard icon={Flag} title="Reports" count={pagination?.totalItems} note="The reported person is not told."
                actions={(
                    <CountTabs<Status> value={status} onChange={(v) => { setStatus(v); setPage(1); }} stretch={false}
                        tabs={[{ value: "open", label: "Open", count: counts?.open }, { value: "closed", label: "Closed", count: counts?.closed }]} />
                )}>
                {list.isError ? (
                    <div role="alert" className="flex flex-col items-center gap-3 px-4 py-10 text-center">
                        <p className="text-[13px]">The reports could not be loaded.</p>
                        <Button variant="outline" size="sm" onClick={() => list.refetch()}>Try again</Button>
                    </div>
                ) : list.isLoading ? (
                    <div className="flex flex-col gap-3 p-4">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
                ) : rows.length === 0 ? (
                    <div className="px-4 py-10 text-center">
                        <p className="text-[14px] font-semibold">{status === "open" ? "No open reports" : "No closed reports"}</p>
                        {status === "open" && <p className="text-[12.5px] text-muted-foreground">When a participant reports somebody in the app, it appears here.</p>}
                    </div>
                ) : (
                    <ul aria-busy={list.isPlaceholderData} className={cn("divide-y divide-border transition-opacity", list.isPlaceholderData && "opacity-60")}>
                        {rows.map((r) => (
                            <li key={r.id} className="flex items-start gap-2 px-3 py-2.5 text-[12.5px] hover:bg-muted/30 sm:px-4">
                                <div className="grid min-w-0 flex-1 gap-x-4 gap-y-1.5 md:grid-cols-[minmax(150px,1fr)_minmax(0,1.6fr)_150px]">
                                    <PersonCell name={r.reported.name} photo={r.reported.photo_now} onClick={() => setOpenId(r.id)} />
                                    <div className="min-w-0">
                                        <p className="font-semibold">{r.reason_label}</p>
                                        {r.note && <p className="line-clamp-2 break-words text-muted-foreground">{r.note}</p>}
                                    </div>
                                    <div>
                                        <div className="flex flex-wrap gap-1"><ReportPill status={r.status} /><PlacePill report={r} /></div>
                                        <p className="mt-1 text-[11.5px] text-muted-foreground">{[fmt(r.last_reported_at, true), times(r.times_reported)].filter(Boolean).join(" · ")}</p>
                                    </div>
                                </div>
                                <RowActions label={`Actions for the report about ${r.reported.name}`} items={[
                                    { label: "View Report", icon: Eye, onClick: () => setOpenId(r.id) },
                                    { label: r.participant.is_blocked ? "Unblock Participant" : "Block Participant", icon: Ban, onClick: () => block(r), hidden: !r.participant.id },
                                    { label: r.status === "open" ? "Close Report" : "Open Again", icon: r.status === "open" ? CheckCircle2 : RotateCcw, onClick: () => flip(r) },
                                ]} />
                            </li>
                        ))}
                    </ul>
                )}
            </ListCard>
            <Pager page={page} pageSize={10} total={pagination?.totalItems ?? 0} onPage={setPage} noun="reports" />
            {shown && <ReportSheet report={shown} busy={change.isPending} onClose={() => setOpenId(null)} onBlock={() => block(shown)} onFlip={() => flip(shown)} />}
        </>
    );
}

function ReportSheet({ report: r, busy, onClose, onBlock, onFlip }: {
    report: EventReport; busy: boolean; onClose: () => void; onBlock: () => void; onFlip: () => void;
}) {
    const fmt = useDateFormatter();
    const open = r.status === "open";
    const renamed = r.reported.name_now && r.reported.name_now !== r.reported.name;
    return (
        <ActionSheet open onClose={onClose} icon={Flag} title="View Report"
            footer={(
                <>
                    {r.participant.id && (
                        <Button variant="outline" className={cn(!r.participant.is_blocked && "text-destructive hover:text-destructive")} disabled={busy} onClick={onBlock}>
                            <Ban className="size-3.5" /> {r.participant.is_blocked ? "Unblock Participant" : "Block Participant"}
                        </Button>
                    )}
                    <Button disabled={busy} onClick={onFlip}>
                        {busy ? <Loader2 className="size-3.5 animate-spin" /> : open ? <CheckCircle2 className="size-3.5" /> : <RotateCcw className="size-3.5" />} {open ? "Close Report" : "Open Again"}
                    </Button>
                </>
            )}>
            <PersonSummary name={r.reported.name} photo={r.reported.photo_now} sub={renamed ? `Name now: ${r.reported.name_now}` : undefined}
                pills={<><ReportPill status={r.status} /><PlacePill report={r} /></>} />
            <DetailSection title="Report" icon={FileText}>
                <DetailRow label="Reason">{r.reason_label}</DetailRow>
                <DetailRow label="Note"><span className="break-words whitespace-pre-wrap">{r.note || "No note"}</span></DetailRow>
                <DetailRow label="Reported by">A participant of this event</DetailRow>
                <DetailRow label="Reported on">{fmt(r.created_at, true)}</DetailRow>
                {r.times_reported > 1 && <DetailRow label="Last reported">{fmt(r.last_reported_at, true)} ({r.times_reported} times)</DetailRow>}
                {r.closed_at && <DetailRow label="Closed">{fmt(r.closed_at, true)}{r.closed_by ? ` by ${r.closed_by}` : ""}</DetailRow>}
                {r.participant.is_blocked && <DetailRow label="Block Reason">{r.participant.block_reason}</DetailRow>}
            </DetailSection>
            {r.participant.state === "left"
                ? <Notice icon={UserX}>This person is no longer in the event, so there is nobody to block.</Notice>
                : <Notice>Blocking stops this person in this event only. It does not close the report.</Notice>}
        </ActionSheet>
    );
}
