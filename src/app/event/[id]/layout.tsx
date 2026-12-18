import EventWorkspaceShell from "./workspace-shell";

/*
  The workspace is a client-side shell: every figure on it is fetched in the
  browser after load, so the HTML is the same for every event id. Without the
  two lines below each /event/:id/* visit was a fresh server render on Vercel.
  An empty list + dynamicParams = render a shell the first time an id is
  visited, then serve it from the cache (Vercel review 2026-12-19).
*/
export const dynamicParams = true;
export function generateStaticParams() {
    return [];
}

export default function EventWorkspaceLayout(props: { children: React.ReactNode; params: Promise<{ id: string }> }) {
    return <EventWorkspaceShell {...props} />;
}
