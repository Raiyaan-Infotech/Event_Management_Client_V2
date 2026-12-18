/** Same page as /dashboard/events/[id]/edit, inside the event workspace (see lib/event-workspace.ts). */
export { default } from "@/app/dashboard/(dashboard)/events/[id]/edit/page";

// This page reads ?section= on the server, so it cannot be the cached shell the
// workspace layout makes of the other pages (event/[id]/layout.tsx).
export const dynamic = "force-dynamic";
