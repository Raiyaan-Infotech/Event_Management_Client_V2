"use client";

import { PageError } from "@/components/common/section-error";

/** A page of the event workspace failed: the event's own menu and top bar stay. */
export default function EventError({ error }: { error: Error & { digest?: string } }) {
    return <PageError error={error} />;
}
