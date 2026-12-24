"use client";

import { PageError } from "@/components/common/section-error";

/** A page of the dashboard failed: the sidebar and top bar stay, so the client can go on. */
export default function DashboardError({ error }: { error: Error & { digest?: string } }) {
    return <PageError error={error} />;
}
