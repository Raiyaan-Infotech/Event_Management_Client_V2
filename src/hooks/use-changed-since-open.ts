import { useState } from "react";

/**
 * True once `values` differ from what they were when the component first
 * rendered — for a form panel that is mounted when it opens, "has the user
 * changed anything?". Feed it the form's own state values (plain data).
 */
export function useChangedSinceOpen(values: unknown): boolean {
    const now = JSON.stringify(values);
    const [atOpen] = useState(now);
    return now !== atOpen;
}
