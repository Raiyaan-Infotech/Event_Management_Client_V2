"use client";

import { useEffect, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Clock, Mail, MapPin, Phone, QrCode, UserRound } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api-client";
import { mediaUrl } from "@/lib/media-url";
import { StyledQrSvg } from "@/components/common/styled-qr";
import { APP_NAME } from "@/lib/brand";
import { downloadHref, openInAppHref, type Device } from "@/lib/invitation-app";

/**
 * The public invitation page behind Share Event's "Shareable Event Link" (2026-11-17).
 *
 * ── WHY THIS IS NOT UNDER /dashboard ────────────────────────────────────────
 * A guest opens it from WhatsApp or an email and has no session. It reads only
 * `POST /public/events/qr/resolve`, the same unauthenticated lookup the mobile app
 * makes after a scan — the token in the address is the capability, exactly as the
 * printed QR is, and the answer is the narrowed guest view of the event.
 *
 * Joining (and the RSVP) happens in the EventInvit app, so the page is the invitation and
 * the steps to answer it (Jamal's design, 2026-12-30). The button that opens the app is for
 * Android phones only: a computer cannot open it and scans the QR code instead, and on an
 * iPhone there is no app yet, so the page says that in place of the steps.
 *
 * The colours are the design's own, in light and dark mode: this is a guest's card, not a
 * portal screen, so it does not follow the portal theme.
 */

interface PublicEvent {
    id: number;
    name: string;
    tagline: string | null;
    start_date: string | null;
    end_date: string | null;
    start_time: string | null;
    end_time: string | null;
    venue_name: string | null;
    venue_address: string | null;
    organizer: string | null;
    cover_image: string | null;
}

/** Null when the event has no contact number and no contact email. */
interface OrganizerContact {
    phone: string | null;
    email: string | null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const prettyDate = (d?: string | null) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d ?? ""));
    return m ? `${m[3]} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : "";
};
const prettyTime = (t?: string | null) => {
    const m = /^(\d{2}):(\d{2})/.exec(String(t ?? ""));
    if (!m) return "";
    const h = Number(m[1]);
    return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
};

interface Props {
    token: string;
    /** Only in a WhatsApp invitation's link; it names the guest who tapped the button. */
    guestCode?: string;
    device: Device;
    /** "Open in the app" was tapped and no app took the link. */
    appMissing?: boolean;
}

export function InvitationView({ token, guestCode, device, appMissing = false }: Props) {
    // Reported from the browser, not the server: WhatsApp's own link check must not count as a tap.
    useEffect(() => {
        if (guestCode) api.postPublic("/public/invite-track", { token: guestCode, action: "click" }).catch(() => {});
    }, [guestCode]);

    const query = useQuery({
        queryKey: ["public", "invite", token],
        queryFn: () => api.postPublic<{ event: PublicEvent; organizer_contact?: OrganizerContact | null }>("/public/events/qr/resolve", { token }),
        retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
        staleTime: 60_000,
    });
    const e = query.data?.event;
    const contact = query.data?.organizer_contact;
    const dates = e ? [prettyDate(e.start_date), e.end_date && e.end_date !== e.start_date ? prettyDate(e.end_date) : ""].filter(Boolean).join(" – ") : "";
    const times = e ? [prettyTime(e.start_time), prettyTime(e.end_time)].filter(Boolean).join(" – ") : "";

    const venue = e ? [e.venue_name, e.venue_address].filter(Boolean).join(", ") : "";

    return (
        <main className="min-h-screen bg-[#ffeff7] px-4 py-4 text-[#1f1f29] sm:py-8">
            <div className="mx-auto flex w-full max-w-[440px] flex-col">
                {query.isLoading ? (
                    <div className="flex flex-col gap-3" role="status" aria-label="Loading the invitation">
                        <Skeleton className="h-[110px] w-full rounded-2xl bg-[#fbd9e7]" />
                        <Skeleton className="h-[210px] w-full rounded-2xl bg-white" />
                        <Skeleton className="h-[260px] w-full rounded-2xl bg-white" />
                    </div>
                ) : !e ? (
                    <Unavailable
                        invalid={query.error instanceof ApiError && query.error.status !== 0}
                        onRetry={() => query.refetch()}
                    />
                ) : (
                    <>
                        {appMissing && device === "android" && (
                            <section role="status" className={`${CARD} mb-3 px-4 py-4 text-center`}>
                                <h2 className="text-[18px] leading-tight font-bold text-[#dc2a77]">Update or install {APP_NAME}</h2>
                                <p className="mt-1 text-[14px] leading-snug text-[#55555f]">
                                    This invitation needs the latest version of the app. Get it from the Play Store, then come back and tap the RSVP button again.
                                </p>
                                <a href={downloadHref(device)} className={`${BUTTON} mt-3 min-h-12 w-full rounded-lg px-4 text-[16px]`}>
                                    Open the Play Store
                                </a>
                            </section>
                        )}
                        {e.cover_image && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={mediaUrl(e.cover_image)}
                                alt=""
                                width={440}
                                height={116}
                                fetchPriority="high"
                                className="mb-2 aspect-[3.8/1] h-auto w-full rounded-2xl object-cover"
                            />
                        )}

                        <section className={`${CARD} px-4 pt-3 pb-4`}>
                            <div className="text-center">
                                <p className="text-[12px] font-semibold tracking-[0.14em] text-[#55555f] uppercase">You&rsquo;re invited to</p>
                                <h1 className="mt-1 text-[24px] leading-tight font-bold text-balance break-words text-[#dc2a77]">{e.name}</h1>
                                {e.tagline && <p className="mt-1 text-[14.5px] break-words text-[#55555f]">{e.tagline}</p>}
                            </div>
                            {(dates || times || venue) && (
                                <ul className="mt-3 flex flex-col gap-2 border-t border-[#fbdbe8] px-3 pt-3 text-[14.5px] leading-snug">
                                    {dates && <Detail icon={<CalendarDays />}>{dates}</Detail>}
                                    {times && <Detail icon={<Clock />}>{times}</Detail>}
                                    {venue && <Detail icon={<MapPin />}>{venue}</Detail>}
                                </ul>
                            )}
                        </section>

                        {device === "iphone" ? (
                            <p className={`${CARD} mt-4 px-4 py-3 text-center text-[14px]`}>
                                The {APP_NAME} app is not available for iPhone yet, so you cannot join or send your RSVP from this phone. Please tell the organizer if you are
                                coming, or open this link on an Android phone.
                            </p>
                        ) : (
                            <>
                                <h2 className="mt-4 text-center text-[24px] leading-tight font-bold text-[#dc2a77]">How to RSVP</h2>
                                <p className="mt-1 mb-3 text-center text-[14px] text-[#55555f]">Choose the option that applies to you.</p>

                                <Steps title={`New to ${APP_NAME}?`} note="Follow these 4 simple steps.">
                                    <Step title="Download & install the app" text={`Get ${APP_NAME} on your phone.`}>
                                        <a
                                            href={downloadHref(device)}
                                            className={`${BUTTON} mt-2 min-h-11 rounded-md px-6 text-[14.5px]`}
                                        >
                                            Download {APP_NAME}
                                        </a>
                                    </Step>
                                    <Step title="Register your account" text="Sign in with your email and enter the code we send you." />
                                    <Step title="Open this invitation" text="Return here and tap the RSVP link, or scan the QR in the app." />
                                    <Step title="Submit your RSVP" text="Confirm your attendance and guest details." />
                                </Steps>

                                <Steps title={`Already using ${APP_NAME}?`}>
                                    <Step title="Open this invitation" text="Tap the link below or scan the QR in the app." />
                                    <Step title="Review & submit RSVP" text="Sign in if needed and confirm attendance." />
                                </Steps>

                                {device === "android" && (
                                    <a href={openInAppHref(token, guestCode)} className={`${BUTTON} mb-3 min-h-12 w-full rounded-lg px-4 text-[17px]`}>
                                        Open in {APP_NAME} &bull; RSVP
                                    </a>
                                )}
                            </>
                        )}

                        <section className={`${CARD} flex items-center gap-4 p-3 max-[340px]:flex-col max-[340px]:text-center sm:px-6 ${device === "iphone" ? "mt-3" : ""}`}>
                            <div className="shrink-0 rounded-xl border border-[#f9d3e2] bg-white p-1.5" role="img" aria-label="Event QR code">
                                <StyledQrSvg value={token} size={124} level="M" marginSize={2} style={{ display: "block" }} />
                            </div>
                            <div className="min-w-0 border-[#fbdbe8] min-[341px]:border-l min-[341px]:py-3 min-[341px]:pl-4">
                                <h2 className="text-[18px] font-bold text-[#dc2a77]">Scan event QR</h2>
                                <p className="mt-0.5 text-[14px] leading-snug text-[#55555f]">On another device? Open {APP_NAME} and scan this QR.</p>
                            </div>
                        </section>

                        {(contact?.phone || contact?.email) && (
                            <section className={`${CARD} mt-3 px-4 pt-3 pb-2`}>
                                <h2 className="text-center text-[15px] font-semibold">
                                    Need help? <span className="text-[#dc2a77]">Contact the organizer</span>
                                </h2>
                                <ul className="mt-2 flex flex-col border-t border-[#fbdbe8] px-3 pt-1 text-[14.5px] leading-snug">
                                    {e.organizer && <Detail icon={<UserRound />} className="py-2.5">{e.organizer}</Detail>}
                                    {contact.phone && (
                                        <Detail icon={<Phone />} className="items-center">
                                            <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} aria-label={`Call the organizer, ${contact.phone}`} className={CONTACT_LINK}>{contact.phone}</a>
                                        </Detail>
                                    )}
                                    {contact.email && (
                                        <Detail icon={<Mail />} className="items-center">
                                            <a href={`mailto:${contact.email}`} aria-label={`Email the organizer, ${contact.email}`} className={CONTACT_LINK}>{contact.email}</a>
                                        </Detail>
                                    )}
                                </ul>
                            </section>
                        )}

                        <p className="mt-3 text-center text-[12.5px] break-words text-[#55555f]">
                            {e.organizer && <>Hosted by {e.organizer} &bull; </>}Powered by {APP_NAME}
                        </p>
                    </>
                )}
            </div>
        </main>
    );
}

const CARD = "rounded-2xl border border-[#fbe1ec] bg-white shadow-[0_1px_3px_rgba(220,42,119,0.12)]";
const BUTTON =
    "inline-flex items-center justify-center bg-[#dc2a77] text-center font-semibold text-white transition-colors hover:bg-[#c21f66] focus-visible:ring-2 focus-visible:ring-[#dc2a77] focus-visible:ring-offset-2 focus-visible:outline-none";
/** 44 px high, so a thumb hits it. */
const CONTACT_LINK =
    "flex min-h-[44px] items-center rounded-sm font-medium break-all text-[#b81c5e] underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-[#dc2a77] focus-visible:outline-none";

function Detail({ icon, className = "", children }: { icon: ReactNode; className?: string; children: ReactNode }) {
    return (
        <li className={`flex gap-3 ${className || "items-start"}`}>
            <span aria-hidden className="shrink-0 text-[#dc2a77] [&>svg]:size-5 [&>svg]:stroke-[1.6]">{icon}</span>
            <span className="min-w-0 break-words">{children}</span>
        </li>
    );
}

function Steps({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
    return (
        <section className={`${CARD} mb-3 overflow-hidden`}>
            <div className="bg-[#ffebf3] px-4 py-2">
                <h3 className="text-[19px] leading-snug font-bold text-[#dc2a77]">{title}</h3>
                {note && <p className="text-[13.5px] text-[#44444e]">{note}</p>}
            </div>
            <ol className="px-4 pt-3 pb-0.5 [counter-reset:step]">{children}</ol>
        </section>
    );
}

/** The number comes from the list's own counter; the line runs from one number to the next. */
function Step({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
    return (
        <li className="group relative flex gap-4 pb-3.5 [counter-increment:step] before:z-10 before:grid before:size-7 before:shrink-0 before:place-items-center before:rounded-full before:border before:border-[#fbcfe0] before:bg-[#fde6ee] before:text-[14px] before:font-bold before:text-[#b81c5e] before:content-[counter(step)] sm:pl-1">
            <span aria-hidden className="absolute top-1 bottom-[-4px] left-[13px] w-0.5 bg-[#f390b8] group-last:hidden sm:left-[17px]" />
            <div className="min-w-0">
                <h4 className="text-[15px] leading-snug font-semibold">{title}</h4>
                <p className="text-[13.5px] leading-snug text-[#44444e]">{text}</p>
                {children}
            </div>
        </li>
    );
}

function Unavailable({ invalid, onRetry }: { invalid: boolean; onRetry: () => void }) {
    return (
        <section className={`${CARD} mt-[20vh] flex flex-col items-center gap-2 p-8 text-center`}>
            <span aria-hidden className="grid size-12 place-items-center rounded-full bg-[#fde6ee] text-[#dc2a77]"><QrCode className="size-6" /></span>
            <h1 className="text-[18px] font-bold">Invitation not available</h1>
            <p className="text-[14px] text-[#55555f]">
                {invalid
                    ? "This invitation link is no longer valid. Please ask the organizer for a new one."
                    : "We could not load this invitation. Please check your connection and try again."}
            </p>
            {!invalid && (
                <button type="button" className={`${BUTTON} mt-2 min-h-11 rounded-md px-6 text-[14.5px]`} onClick={onRetry}>Try again</button>
            )}
        </section>
    );
}
