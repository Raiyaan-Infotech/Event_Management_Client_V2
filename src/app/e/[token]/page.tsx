import type { Metadata } from "next";
import { headers } from "next/headers";
import { mediaUrl } from "@/lib/media-url";
import { InvitationView } from "./_components/invitation-view";
import { APP_NAME } from "@/lib/brand";
import { deviceOf } from "@/lib/invitation-app";

/**
 * The public invitation (see InvitationView). This server part only writes the
 * title, description and picture that WhatsApp / email show when the link is shared.
 *
 * It asks the same `POST /public/events/qr/resolve` as the page itself. That call
 * only reads: "opened" / "clicked" are stamped by the email tracking links, never
 * here, so a link-preview bot does not mark an invitation as opened.
 */

// Never a cached file: the token in the address is 300+ characters, too long for a file name.
export const dynamic = "force-dynamic";

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001/api/v1").replace(/\/$/, "");

type Props = {
    params: Promise<{ token: string }>;
    /** `?app=missing`: "Open in the app" was tapped on a phone without the app. */
    searchParams: Promise<{ app?: string | string[] }>;
};

/**
 * A link cut short by a chat app can end in a broken "%" that cannot be decoded.
 * Use the token as it came: the server then says "not found" and the page shows
 * "Invitation not available" instead of an error page.
 */
const decodeToken = (raw: string) => {
    try {
        return decodeURIComponent(raw);
    } catch {
        return raw;
    }
};

/**
 * A WhatsApp invitation's link is `<event token>~<guest's code>` (whatsappInvitation.service):
 * the code tells the organizer who tapped the button. Every other link has no code.
 */
const splitToken = (raw: string) => {
    const [token, guestCode] = decodeToken(raw).split("~");
    return { token, guestCode };
};

/** Only what the preview uses. No guest data is in the answer, and none is written. */
interface Preview {
    event?: { name?: string | null; start_date?: string | null; venue_name?: string | null; cover_image?: string | null };
    is_private?: boolean;
}

/** null on anything but a good answer (bad token, slow or stopped API). */
async function loadPreview(token: string): Promise<Preview | null> {
    try {
        const res = await fetch(`${API_URL}/public/events/qr/resolve`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token }),
            cache: "no-store",
            signal: AbortSignal.timeout(2500),
        });
        return res.ok ? ((await res.json())?.data ?? null) : null;
    } catch {
        return null;
    }
}

const dateText = (value?: string | null) => {
    const day = /^\d{4}-\d{2}-\d{2}/.exec(value ?? "")?.[0];
    return day ? new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "";
};

const card = (title: string, description: string, image?: string): Metadata => ({
    title,
    description,
    // An invitation is for the people who got the link, never for a search engine.
    robots: { index: false, follow: false },
    openGraph: { type: "website", siteName: APP_NAME, title, description, ...(image && { images: [image] }) },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, ...(image && { images: [image] }) },
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const preview = await loadPreview(splitToken((await params).token).token);
    const name = preview?.event?.name?.trim();
    if (!name) return card("Event Invitation", "Open the link to see your invitation.");

    const { start_date, venue_name, cover_image } = preview!.event!;
    // A private event shows its name and cover photo (Jamal, 2026-12-30), but not its date and
    // venue. Private must be a clear "no": a missing flag counts as private.
    const isPublic = preview!.is_private === false;
    const when = isPublic ? [dateText(start_date), venue_name?.trim()].filter(Boolean).join(" · ") : "";
    const image = mediaUrl(cover_image);
    return card(name, when ? `You're invited · ${when}` : "You're invited. Open the link to see the details.", image && /^https?:\/\//i.test(image) ? image : undefined);
}

export default async function PublicInvitationPage({ params, searchParams }: Props) {
    const [{ token }, { app }, head] = await Promise.all([params, searchParams, headers()]);
    return <InvitationView {...splitToken(token)} device={deviceOf(head.get("user-agent"))} appMissing={app === "missing"} />;
}
