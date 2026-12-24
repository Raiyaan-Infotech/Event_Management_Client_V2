import { EventOwnerGate } from "@/components/common/event-owner-gate";

/*
  Client-side shell: the page fetches its record in the browser, so the HTML
  is the same for every id. Cache it after the first visit instead of a server
  render per visit (Vercel review 2026-12-19). A page under here that reads
  ?query on the server must export `dynamic = "force-dynamic"` itself.
*/
export const dynamicParams = true;
export function generateStaticParams() {
    return [];
}

export default function CachedShellLayout({ children }: { children: React.ReactNode }) {
    return <EventOwnerGate>{children}</EventOwnerGate>;
}
