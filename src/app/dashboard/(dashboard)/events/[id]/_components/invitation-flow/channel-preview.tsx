"use client";

import { Bell, ChevronLeft, ExternalLink, Lock, Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ClientEvent } from "@/hooks/use-client-events";
import type { WhatsappInfo } from "@/hooks/use-invitation-sends";
import type { TemplateOption } from "@/hooks/use-client-portal";
import { mediaUrl } from "@/lib/media-url";
import { InvitationCard, type InvitationData } from "@/components/common/invitation-card";
import { emailHtml, renderInvite, renderInviteHtml, renderLine, type Compose, type FlowChannel } from "./compose";
import { SafeHtml } from "@/components/common/safe-html";
import { APP_NAME, APP_NAME_PARTS } from "@/lib/brand";

/**
 * How the invitation reaches a guest, per channel (designs 02_2, 03_x, 05):
 * Email (desktop or phone), In-App (the app's Message Center card) and Push
 * (the lock screen), WhatsApp (the chat). Used by the template preview, Customize's live preview
 * and Review & Send. The card is drawn live, as it will be saved.
 */

export interface PreviewProps {
    event: ClientEvent;
    compose: Compose;
    template: TemplateOption | null;
    data: InvitationData;
    componentsOverride?: Parameters<typeof InvitationCard>[0]["componentsOverride"];
    orderOverride?: Parameters<typeof InvitationCard>[0]["orderOverride"];
    /** The guest whose name fills {guest_name}. */
    guestName: string;
    link: string;
    code: string;
    mobile?: boolean;
    whatsapp?: WhatsappInfo;
    /** Review: the card is saved by now, so show the picture that really goes (the card, else the cover photo). */
    saved?: boolean;
}

function Card({ template, data, componentsOverride, orderOverride, className }: Pick<PreviewProps, "template" | "data" | "componentsOverride" | "orderOverride"> & { className?: string }) {
    if (!template) return <div className={cn("grid aspect-[9/16] place-items-center rounded-md bg-muted text-[11px] text-muted-foreground", className)}>No template</div>;
    return <InvitationCard template={template} data={data} componentsOverride={componentsOverride} orderOverride={orderOverride} className={className} />;
}

/** A cover / notification picture: an upload, the invitation card ('card'), or nothing. */
function Picture({ image, p, className }: { image: string; p: PreviewProps; className?: string }) {
    if (!image) return null;
    if (image === "card") {
        return (
            <div className={cn("relative overflow-hidden bg-muted", className)}>
                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2"><Card {...p} className="w-full" /></div>
            </div>
        );
    }
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={image} alt="" className={cn("object-cover", className)} />;
}

export function Phone({ children, className, dark }: { children: React.ReactNode; className?: string; dark?: boolean }) {
    return (
        <div className={cn("mx-auto w-[290px] rounded-[40px] border-[9px] border-neutral-900 bg-neutral-900 shadow-xl", className)}>
            <div className={cn("relative h-[560px] overflow-hidden rounded-[31px]", dark ? "bg-gradient-to-b from-fuchsia-900 via-purple-700 to-rose-600" : "bg-background")}>
                <div className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-neutral-900" />
                <div className="h-full overflow-y-auto">{children}</div>
            </div>
        </div>
    );
}

export function EmailPreview(p: PreviewProps) {
    const e = p.compose.email;
    const subject = renderLine(e.subject, p.event, p.guestName, p.link, p.code) || p.event.name;
    const body = (
        <div className="flex flex-col bg-white text-neutral-800">
            <div className="flex justify-center bg-neutral-100 p-3"><Card {...p} className={p.mobile ? "w-[200px]" : "w-[260px]"} /></div>
            <SafeHtml
                className="email-preview px-5 py-4 text-[13px] leading-relaxed [overflow-wrap:anywhere] [&_a]:text-pink-600 [&_a]:underline [&_img]:my-2 [&_img]:max-w-full [&_img]:rounded-md [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:min-h-[1em] [&_ul]:list-disc [&_ul]:pl-5"
                html={renderInviteHtml(emailHtml(e), p.event, p.guestName, p.link, p.code)}
            />
            <div className="px-5 pb-6">
                <span className="inline-block rounded-lg bg-pink-600 px-5 py-2.5 text-[13px] font-semibold text-white">Open your invitation</span>
            </div>
        </div>
    );
    if (p.mobile) {
        return (
            <Phone>
                <div className="flex items-center gap-2 border-b border-neutral-200 bg-white px-4 pb-2 pt-9 text-neutral-700"><ChevronLeft className="size-4" /><span className="truncate text-[12px] font-semibold">{subject}</span></div>
                {body}
            </Phone>
        );
    }
    return (
        <div className="overflow-hidden rounded-xl border border-border bg-white shadow-sm" data-email-preview>
            <div className="border-b border-neutral-200 bg-neutral-50 px-4 py-2.5 text-[12px] text-neutral-600">
                <p><span className="font-semibold text-neutral-800">Subject:</span> {subject}</p>
                <p className="mt-0.5"><span className="font-semibold text-neutral-800">To:</span> {p.guestName}</p>
            </div>
            {body}
        </div>
    );
}

export function InAppPreview(p: PreviewProps) {
    const a = p.compose.in_app;
    return (
        <Phone>
            <div className="flex items-center justify-between px-4 pb-2 pt-9">
                <Menu className="size-4" />
                <span className="text-[14px] font-bold">{APP_NAME_PARTS[0]}<span className="text-primary">{APP_NAME_PARTS[1]}</span></span>
                <Bell className="size-4" />
            </div>
            <p className="px-4 text-[17px] font-bold">Message Center</p>
            <div className="mx-4 mt-2 grid grid-cols-3 gap-1 text-center text-[11px] font-semibold">
                <span className="rounded-full bg-primary py-1 text-primary-foreground">All</span>
                <span className="rounded-full bg-muted py-1 text-muted-foreground">Invitations</span>
                <span className="rounded-full bg-muted py-1 text-muted-foreground">Updates</span>
            </div>
            <div className="m-3 rounded-2xl border border-border bg-card p-3 shadow-sm" data-inapp-card>
                <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-foreground">Invitation</span>
                    <span className="flex items-center gap-1 text-muted-foreground">Just now <span className="size-1.5 rounded-full bg-primary" /></span>
                </div>
                <p className="mt-2 text-[13px] font-bold text-foreground">{renderLine(a.title, p.event, p.guestName, p.link, p.code) || "Title"}</p>
                {a.short_message && <p className="text-[12px] text-foreground">{renderLine(a.short_message, p.event, p.guestName, p.link, p.code)}</p>}
                <Picture image={a.image} p={p} className="mt-2 aspect-video w-full rounded-lg" />
                <p className="mt-2 line-clamp-3 whitespace-pre-line text-[11.5px] text-muted-foreground">{renderInvite(a.message, p.event, p.guestName, p.link, p.code)}</p>
                {a.button_label && <span className="mt-2.5 block rounded-lg bg-primary py-2 text-center text-[12.5px] font-semibold text-primary-foreground">{a.button_label}</span>}
            </div>
        </Phone>
    );
}

export function PushPreview(p: PreviewProps) {
    const a = p.compose.push;
    const now = new Date();
    const day = now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    return (
        <Phone dark>
            <div className="flex flex-col items-center pt-12 text-white">
                <Lock className="size-5" />
                <p className="mt-2 text-[52px] font-light leading-none">9:41</p>
                <p className="mt-1 text-[14px] font-medium">{day}</p>
            </div>
            <div className="mx-3 mt-8 rounded-2xl bg-white/85 p-3 text-neutral-900 shadow-lg backdrop-blur" data-push-card>
                <div className="flex items-center gap-2 text-[11px]">
                    <span className="grid size-5 place-items-center rounded-md bg-primary text-[9px] font-bold text-primary-foreground">EI</span>
                    <span className="font-semibold">{APP_NAME}</span>
                    <span className="ml-auto text-neutral-500">now</span>
                    {!a.sound && <span className="rounded bg-neutral-200 px-1 text-[9px] font-semibold text-neutral-600">Silent</span>}
                </div>
                <div className="mt-1.5 flex gap-2">
                    <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-bold">{renderLine(a.title, p.event, p.guestName, p.link, p.code) || "Title"}</p>
                        <p className="line-clamp-4 text-[12px] leading-snug">{renderLine(a.message, p.event, p.guestName, p.link, p.code)}</p>
                    </div>
                    <Picture image={a.image} p={p} className="size-14 shrink-0 rounded-lg" />
                </div>
            </div>
        </Phone>
    );
}

/** The message Meta approved, with this event's values. *text* is WhatsApp's bold. */
export function WhatsappPreview(p: PreviewProps) {
    const info = p.whatsapp;
    const cover = p.saved && !p.event.invitation_image;
    return (
        <Phone>
            <div className="min-h-full bg-[#efeae2] pb-4 text-neutral-900" data-whatsapp-preview>
                <div className="flex items-center gap-2 bg-[#075e54] px-3 pb-2.5 pt-9 text-white">
                    <ChevronLeft className="size-4" />
                    <span className="grid size-7 place-items-center rounded-full bg-white/20 text-[10px] font-bold">EI</span>
                    <span className="text-[13px] font-semibold">{APP_NAME}</span>
                </div>
                <div className="mx-3 mt-3 overflow-hidden rounded-lg bg-white shadow-sm">
                    <div className="p-1">
                        {cover && !p.event.cover_image
                            ? <p className="rounded-md bg-amber-50 px-3 py-6 text-center text-[12px] text-amber-800">No picture yet. Save your invitation card or add a cover photo to the event.</p>
                            : <Picture image={cover ? mediaUrl(p.event.cover_image) ?? "" : "card"} p={p} className="aspect-square w-full rounded-md" />}
                    </div>
                    <p className="whitespace-pre-line px-2.5 pb-1 pt-1.5 text-[12.5px] leading-snug [overflow-wrap:anywhere]">
                        {(info?.text ?? "").replace("{guest_name}", () => p.guestName || "Guest").split(/\*([^*\n]+)\*/).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))}
                    </p>
                    <p className="px-2.5 pb-2 text-[11px] text-neutral-500">{info?.footer}</p>
                    <p className="flex items-center justify-center gap-1.5 border-t border-neutral-200 py-2.5 text-[13px] font-semibold text-[#027eb5]"><ExternalLink className="size-3.5" />{info?.button}</p>
                </div>
            </div>
        </Phone>
    );
}

export function ChannelPreview(p: PreviewProps & { channel: FlowChannel }) {
    if (p.channel === "email") return <EmailPreview {...p} />;
    if (p.channel === "whatsapp") return <WhatsappPreview {...p} />;
    if (p.channel === "in_app") return <InAppPreview {...p} />;
    return <PushPreview {...p} />;
}
