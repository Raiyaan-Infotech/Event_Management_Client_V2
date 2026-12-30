"use client";

import { ArrowRight, BellRing, Info, Mail, Smartphone, Sparkles, Users, Zap } from "lucide-react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { FlowChannel } from "./compose";
import { APP_NAME } from "@/lib/brand";

/**
 * Step 1 — Select Channel (design 01). One channel per send: Email, In-App,
 * Push, WhatsApp. WhatsApp is "Coming soon" until the server says it is switched on
 * (`whatsappOn`; undefined = not known yet).
 */

const CARDS: {
    v: FlowChannel; title: string; text: string; note: string;
    icon: React.ReactNode; tint: string; noteTint: string; noteIcon: React.ReactNode;
}[] = [
    {
        v: "email", title: "Email", text: "Send a personalized event invitation to your guests via email.",
        note: "Best for detailed invitations with rich content.",
        icon: <Mail className="size-12 text-primary" />, tint: "bg-primary/10",
        noteTint: "bg-primary/5 text-foreground", noteIcon: <Mail className="size-5 text-primary" />,
    },
    {
        v: "whatsapp", title: "WhatsApp", text: "Send the event invitation instantly to guests on WhatsApp.",
        note: "Quick, high engagement and wide reach.",
        icon: <FontAwesomeIcon icon={faWhatsapp} className="!size-12 text-emerald-500" />, tint: "bg-emerald-50 dark:bg-emerald-500/10",
        noteTint: "bg-emerald-50 text-foreground dark:bg-emerald-500/10", noteIcon: <Zap className="size-5 text-emerald-600" />,
    },
    {
        v: "in_app", title: "In-App Notification", text: `Send an event invitation inside the ${APP_NAME} app to registered guests.`,
        note: "Ideal for app users and event participants.",
        icon: <Smartphone className="size-12 text-violet-600" />, tint: "bg-violet-50 dark:bg-violet-500/10",
        noteTint: "bg-violet-50 text-foreground dark:bg-violet-500/10", noteIcon: <Users className="size-5 text-violet-600" />,
    },
    {
        v: "push", title: "Push Notification", text: "Send a short, instant invitation as a push notification to registered app users.",
        note: "Real-time alert with higher visibility.",
        icon: <BellRing className="size-12 text-amber-500" />, tint: "bg-amber-50 dark:bg-amber-500/10",
        noteTint: "bg-amber-50 text-foreground dark:bg-amber-500/10", noteIcon: <Sparkles className="size-5 text-amber-500" />,
    },
];

export function SelectChannel({
    value, whatsappOn, onChange, onCancel, onNext,
}: { value: FlowChannel | null; whatsappOn: boolean | undefined; onChange: (c: FlowChannel) => void; onCancel: () => void; onNext: () => void }) {
    return (
        <div className="flex flex-col gap-5">
            <div>
                <h2 className="text-[22px] font-bold text-foreground">Select Communication Channel</h2>
                <p className="text-[13.5px] text-muted-foreground">Choose the medium you want to use to send the event invitation. You can send separately using different channels.</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" role="radiogroup" aria-label="Communication channel">
                {CARDS.map((c) => {
                    const disabled = c.v === "whatsapp" && !whatsappOn;
                    const on = value === c.v;
                    return (
                        <button
                            key={c.v}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            aria-disabled={disabled || undefined}
                            disabled={disabled}
                            data-channel={c.v}
                            onClick={() => !disabled && onChange(c.v)}
                            className={cn(
                                "relative flex flex-col items-center gap-3 rounded-2xl border-2 bg-card p-5 text-center transition",
                                on ? "border-primary bg-primary/[0.03] shadow-sm" : "border-border hover:border-primary/40",
                                disabled && "cursor-not-allowed opacity-60 hover:border-border",
                            )}
                        >
                            <span className={cn("absolute right-4 top-4 grid size-5 place-items-center rounded-full border-2", on ? "border-primary" : "border-muted-foreground/40")}>
                                {on && <span className="size-2.5 rounded-full bg-primary" />}
                            </span>
                            {disabled && whatsappOn === false && (
                                <span className="absolute left-4 top-4 rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">Coming soon</span>
                            )}
                            <span className={cn("mt-3 grid size-24 place-items-center rounded-3xl", c.tint)}>{c.icon}</span>
                            <span className="text-[19px] font-bold text-foreground">{c.title}</span>
                            <span className="text-[13.5px] leading-relaxed text-muted-foreground">{c.text}</span>
                            <span className={cn("mt-auto flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[12.5px] font-medium", c.noteTint)}>
                                <span className="shrink-0">{c.noteIcon}</span>{c.note}
                            </span>
                        </button>
                    );
                })}
            </div>

            <p className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-[13px] text-sky-900 dark:border-sky-500/20 dark:bg-sky-500/10 dark:text-sky-200">
                <Info className="mt-0.5 size-4 shrink-0" />
                <span><strong>Note:</strong> Guest eligibility (email address, WhatsApp number or registered app user) is shown in the Select Guests step, based on the channel you choose.</span>
            </p>

            <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
                <Button variant="outline" className="h-11 px-6 text-[14px]" onClick={onCancel}>Cancel</Button>
                <Button className="h-11 px-7 text-[14px] font-semibold" disabled={!value || (value === "whatsapp" && !whatsappOn)} onClick={onNext}>Next<ArrowRight className="size-4" /></Button>
            </div>
        </div>
    );
}
