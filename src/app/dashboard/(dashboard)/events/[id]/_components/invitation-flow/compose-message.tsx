"use client";

import { useRef, useState } from "react";
import { CalendarDays, ChevronDown, ChevronUp, Eye, Image as ImageIcon, Info, Loader2, Monitor, RefreshCw, Smartphone, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldNameContext, Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { RichTextEditor, htmlIsEmpty, htmlToText, type RichTextEditorRef } from "@/components/common/rich-text-editor";
import { useUploadEventCover } from "@/hooks/use-client-events";
import type { InviteDestination } from "@/hooks/use-invitation-sends";
import { TemplateArtwork } from "@/components/common/template-artwork";
import { ChannelPreview, type PreviewProps } from "./channel-preview";
import {
    CHANNEL_LABEL, EVENT_DETAILS_HTML, GREETINGS, NO_GREETING, PLACEHOLDERS, QUICK_TOKENS,
    type Compose, type FlowChannel,
} from "./compose";
import { APP_NAME } from "@/lib/brand";

/**
 * Customize → Message tab (designs 03_1_1 / 03_1_2 Email, 03_2 Push, 03_4 In-App):
 * the channel's own fields on the left, the live preview on the right.
 * Email = rich text (with an HTML view), Add Elements: Image + Event Details
 * (no attachments, Jamal 2026-12-15). WhatsApp = the wording Meta approved, to look at only. In-App and Push = plain text — the app
 * and the phone show text.
 */

export const LIMITS = { subject: 120, email: 2000, inAppTitle: 80, inAppShort: 120, inApp: 1000, button: 30, pushTitle: 60, push: 240 } as const;

export const DESTINATIONS: { value: InviteDestination; label: string }[] = [
    { value: "event_details", label: "Open Event Details" },
    { value: "invitation", label: "Open Invitation" },
    { value: "rsvp", label: "Open RSVP" },
    { value: "event_home", label: "Open Event Home" },
];

/** What is still missing for this channel, or null when it can go. */
export const composeError = (c: Compose): string | null => {
    if (c.channel === "email") {
        if (!c.email.subject.trim()) return "Please enter the email subject.";
        if (htmlIsEmpty(c.email.body)) return "Please write the email message.";
        if (htmlToText(c.email.body).length > LIMITS.email) return `The email message can be at most ${LIMITS.email} characters.`;
    }
    if (c.channel === "in_app") {
        const a = c.in_app;
        if (!a.title.trim()) return "Please enter the notification title.";
        if (!a.short_message.trim()) return "Please enter the short message.";
        if (!a.message.trim()) return "Please write the message content.";
        if (!a.button_label.trim()) return "Please enter the button label.";
    }
    if (c.channel === "push") {
        if (!c.push.title.trim()) return "Please enter the notification title.";
        if (!c.push.message.trim()) return "Please write the notification message.";
    }
    return null;
};

type Props = PreviewProps & {
    channel: FlowChannel;
    setCompose: (fn: (c: Compose) => Compose) => void;
    templateName: string;
    onChangeTemplate: () => void;
};

export function ComposeMessage(p: Props) {
    const [mobile, setMobile] = useState(p.channel !== "email");
    return (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <section className="flex min-w-0 flex-col gap-4 rounded-xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-muted/20 p-3">
                    <span className="relative block aspect-[4/5] w-12 shrink-0 overflow-hidden rounded-md bg-muted/40">
                        {p.template && <TemplateArtwork template={p.template} data={p.data} className="inset-0.5" cardClassName="rounded-[2px]" />}
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-bold text-foreground">{p.templateName || "No template"}</p>
                        <p className="text-[12.5px] text-muted-foreground">{CHANNEL_LABEL[p.channel]} Template</p>
                    </div>
                    <Button variant="outline" size="sm" className="h-9 text-[12.5px]" onClick={p.onChangeTemplate}><RefreshCw className="size-4" />Change Template</Button>
                </div>
                {p.channel === "email" && <EmailForm {...p} />}
                {p.channel === "in_app" && <InAppForm {...p} />}
                {p.channel === "push" && <PushForm {...p} />}
                {p.channel === "whatsapp" && <WhatsappNote />}
            </section>

            <section className="flex min-w-0 flex-col rounded-xl border border-border bg-card" data-live-preview>
                <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-3.5">
                    <h2 className="flex items-center gap-2 text-[16px] font-bold text-foreground"><Eye className="size-5 text-primary" />Live Preview ({p.channel === "email" ? (mobile ? "Mobile Email" : "Email") : p.channel === "in_app" ? "In-App" : p.channel === "whatsapp" ? "WhatsApp" : "Push Notification"})</h2>
                    {p.channel === "email" && (
                        <div className="flex gap-1">
                            {[{ m: false, icon: <Monitor className="size-4" />, label: "Desktop" }, { m: true, icon: <Smartphone className="size-4" />, label: "Mobile" }].map((x) => (
                                <button key={x.label} type="button" aria-label={x.label} aria-pressed={mobile === x.m} onClick={() => setMobile(x.m)}
                                    className={cn("grid size-9 place-items-center rounded-md border", mobile === x.m ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted")}>
                                    {x.icon}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <div className="flex-1 bg-muted/30 p-4">
                    <ChannelPreview {...p} mobile={p.channel !== "email" || mobile} />
                </div>
            </section>
        </div>
    );
}

/* ── Small parts ──────────────────────────────────────────────────────── */

function Field({ label, required, count, max, children, action }: { label: string; required?: boolean; count?: number; max?: number; children: React.ReactNode; action?: React.ReactNode }) {
    return (
        <div className="flex flex-col gap-1.5">
            <div className="flex items-end justify-between gap-2">
                <Label className="text-[13px] font-semibold">{label}{required && <span className="text-destructive"> *</span>}</Label>
                {action}
            </div>
            <FieldNameContext.Provider value={label}>{children}</FieldNameContext.Provider>
            {max !== undefined && <p className={cn("self-end text-[11.5px]", (count ?? 0) > max ? "text-destructive" : "text-muted-foreground")}>{count ?? 0} / {max}</p>}
        </div>
    );
}

function VariableSelect({ onPick, className }: { onPick: (token: string) => void; className?: string }) {
    return (
        <Select value="" onValueChange={onPick}>
            <SelectTrigger className={cn("h-9 w-[190px] text-[12.5px]", className)} aria-label="Insert variable"><SelectValue placeholder="Insert Variable" /></SelectTrigger>
            <SelectContent className="max-h-72">
                {PLACEHOLDERS.map((x) => (
                    <SelectItem key={x.token} value={x.token} className="text-[12.5px]">
                        <span className="font-mono text-primary">{x.token}</span><span className="ml-2 text-muted-foreground">{x.label}</span>
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

function VariableChips({ onPick }: { onPick: (token: string) => void }) {
    const [all, setAll] = useState(false);
    const tokens = all ? PLACEHOLDERS.map((x) => x.token) : QUICK_TOKENS;
    return (
        <div className="flex flex-wrap items-center gap-1.5" data-variable-chips>
            <span className="mr-1 flex items-center gap-1 text-[12.5px] font-semibold text-foreground">Dynamic Variables<Info className="size-3.5 text-muted-foreground" /></span>
            {tokens.map((tok) => (
                <button key={tok} type="button" onClick={() => onPick(tok)} title="Insert at the cursor"
                    className="rounded-md border border-border bg-muted/40 px-2 py-1 font-mono text-[11px] hover:border-primary hover:text-primary">{tok}</button>
            ))}
            <button type="button" aria-label={all ? "Fewer variables" : "All variables"} onClick={() => setAll((v) => !v)} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted">
                {all ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </button>
        </div>
    );
}

/** Insert text at a textarea's cursor, within `max`. */
const insertAt = (el: HTMLTextAreaElement | null, value: string, text: string, max: number, set: (v: string) => void) => {
    if (!el) { set((value + text).slice(0, max)); return; }
    const { selectionStart: s, selectionEnd: e } = el;
    set(`${value.slice(0, s)}${text}${value.slice(e)}`.slice(0, max));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + text.length, s + text.length); });
};

const IMAGE_TYPES = "image/jpeg,image/png,image/webp";
/** Uploads a picture; answers its URL. */
function useImageUpload(onDone: (url: string) => void) {
    const upload = useUploadEventCover();
    const input = useRef<HTMLInputElement>(null);
    const node = (
        <input ref={input} type="file" accept={IMAGE_TYPES} className="hidden" data-image-input
            onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                if (!IMAGE_TYPES.split(",").includes(f.type)) { toast.error("Choose a JPG, PNG or WebP picture."); return; }
                if (f.size > 5 * 1024 * 1024) { toast.error("That picture is larger than 5 MB."); return; }
                upload.mutate(f, { onSuccess: onDone });
            }} />
    );
    return { pick: () => input.current?.click(), busy: upload.isPending, node };
}

/** Cover / notification picture: the invitation card (default), an upload, or none. */
function ImageField({ label, required, value, onChange, p, hint }: { label: string; required?: boolean; value: string; onChange: (v: string) => void; p: Props; hint: string }) {
    const up = useImageUpload(onChange);
    return (
        <Field label={label} required={required}>
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-2.5" data-image-field>
                <span className="relative grid h-16 w-28 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted/40">
                    {up.busy ? <Loader2 className="size-4 animate-spin text-muted-foreground" />
                        : value === "card" && p.template ? <TemplateArtwork template={p.template} data={p.data} className="inset-0" cardClassName="rounded-none" />
                            // eslint-disable-next-line @next/next/no-img-element
                            : value ? <img src={value} alt="" className="h-full w-full object-cover" />
                                : <ImageIcon className="size-5 text-muted-foreground" />}
                </span>
                <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-semibold text-foreground">{value === "card" ? "Invitation card" : value ? "Your picture" : "No picture"}</p>
                    <p className="text-[11.5px] text-muted-foreground">{hint}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                    <Button type="button" variant="outline" size="sm" className="h-8 text-[12px]" disabled={up.busy} onClick={up.pick}><Upload className="size-3.5" />{value ? "Replace" : "Upload"}</Button>
                    {value !== "card" && <Button type="button" variant="outline" size="sm" className="h-8 text-[12px]" onClick={() => onChange("card")}>Use Card</Button>}
                    {value && !required && <Button type="button" variant="outline" size="sm" className="h-8 text-[12px]" onClick={() => onChange("")}><Trash2 className="size-3.5" />Remove</Button>}
                </div>
                {up.node}
            </div>
        </Field>
    );
}

/* ── Email ────────────────────────────────────────────────────────────── */

function EmailForm(p: Props) {
    const e = p.compose.email;
    const set = (patch: Partial<typeof e>) => p.setCompose((c) => ({ ...c, email: { ...c.email, ...patch } }));
    const editor = useRef<RichTextEditorRef>(null);
    const img = useImageUpload((url) => editor.current?.insertImageAtCursor(url));
    return (
        <div className="flex flex-col gap-4" data-editor="email">
            <Field label="Subject" required count={e.subject.length} max={LIMITS.subject}>
                <Input value={e.subject} maxLength={LIMITS.subject} onChange={(ev) => set({ subject: ev.target.value })} className="h-10 text-[13px]" aria-label="Email subject" />
            </Field>
            <Field label="Greeting">
                <div className="grid gap-2.5 sm:grid-cols-2">
                    <Select value={e.greeting || NO_GREETING} onValueChange={(v) => set({ greeting: v })}>
                        <SelectTrigger className="h-10 text-[13px]" aria-label="Greeting"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            {GREETINGS.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                            <SelectItem value={NO_GREETING}>No greeting</SelectItem>
                        </SelectContent>
                    </Select>
                    <VariableSelect className="h-10 w-full" onPick={(tok) => editor.current?.insertTextAtCursor(tok)} />
                </div>
            </Field>
            <Field label="Message Content" required count={htmlToText(e.body).length} max={LIMITS.email}>
                <RichTextEditor ref={editor} value={e.body} onChange={(v) => set({ body: v })} variant="compact" minHeight={240} allowImages />
            </Field>
            <div className="grid gap-3 border-t border-border pt-3 lg:grid-cols-[minmax(0,1fr)_auto]">
                <VariableChips onPick={(tok) => editor.current?.insertTextAtCursor(tok)} />
                <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[12.5px] font-semibold text-foreground">Add Elements</span>
                    <Button type="button" variant="outline" size="sm" className="h-8 text-[12px]" disabled={img.busy} onClick={img.pick}>
                        {img.busy ? <Loader2 className="size-3.5 animate-spin" /> : <ImageIcon className="size-3.5" />}Image
                    </Button>
                    <Button type="button" variant="outline" size="sm" className="h-8 text-[12px]" onClick={() => editor.current?.insertHtmlAtCursor(EVENT_DETAILS_HTML)}>
                        <CalendarDays className="size-3.5" />Event Details
                    </Button>
                    {img.node}
                </div>
            </div>
            <p className="flex items-start gap-2 rounded-lg bg-muted/40 px-3 py-2 text-[11.5px] text-muted-foreground">
                <Info className="mt-0.5 size-3.5 shrink-0 text-primary" />
                Your invitation card is shown at the top of the email, with an &quot;Open your invitation&quot; button below your message. Each guest gets their own name and your event details filled in.
            </p>
        </div>
    );
}

/* ── WhatsApp ─────────────────────────────────────────────────────────── */

function WhatsappNote() {
    return (
        <p className="flex items-start gap-2 rounded-lg bg-emerald-50 px-3 py-2.5 text-[12.5px] text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200" data-editor="whatsapp">
            <Info className="mt-0.5 size-4 shrink-0" />
            <span>WhatsApp approves the wording of every invitation, so this message cannot be edited. The picture is your invitation card, and the event name, hosts, date, time and venue come from Event Info. Each guest gets their own name.</span>
        </p>
    );
}

/* ── In-App ───────────────────────────────────────────────────────────── */

function InAppForm(p: Props) {
    const a = p.compose.in_app;
    const set = (patch: Partial<typeof a>) => p.setCompose((c) => ({ ...c, in_app: { ...c.in_app, ...patch } }));
    const box = useRef<HTMLTextAreaElement>(null);
    const insert = (tok: string) => insertAt(box.current, a.message, tok, LIMITS.inApp, (v) => set({ message: v }));
    return (
        <div className="flex flex-col gap-4" data-editor="in_app">
            <Field label="Notification Title" required count={a.title.length} max={LIMITS.inAppTitle}>
                <Input value={a.title} maxLength={LIMITS.inAppTitle} onChange={(e) => set({ title: e.target.value })} className="h-10 text-[13px]" aria-label="Notification title" />
            </Field>
            <Field label="Short Message" required count={a.short_message.length} max={LIMITS.inAppShort}>
                <Input value={a.short_message} maxLength={LIMITS.inAppShort} onChange={(e) => set({ short_message: e.target.value })} className="h-10 text-[13px]" aria-label="Short message" />
            </Field>
            <Field label="Message Content" required count={a.message.length} max={LIMITS.inApp} action={<VariableSelect onPick={insert} />}>
                <textarea ref={box} value={a.message} maxLength={LIMITS.inApp} rows={6} onChange={(e) => set({ message: e.target.value })} aria-label="Message content"
                    className="w-full resize-y rounded-lg border border-input bg-transparent px-3 py-2.5 text-[13px] leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50" />
            </Field>
            <div className="grid gap-4 lg:grid-cols-2">
                <ImageField label="Cover Image" value={a.image} onChange={(v) => set({ image: v })} p={p} hint="Shown on the invitation in the app. JPG, PNG or WebP, max 5 MB." />
                <Field label="Button Label" required count={a.button_label.length} max={LIMITS.button}>
                    <Input value={a.button_label} maxLength={LIMITS.button} onChange={(e) => set({ button_label: e.target.value })} className="h-10 text-[13px]" aria-label="Button label" />
                </Field>
            </div>
            <Field label="Deep Link Destination" required>
                <Select value={a.destination} onValueChange={(v) => set({ destination: v as InviteDestination })}>
                    <SelectTrigger className="h-10 text-[13px] sm:max-w-sm" aria-label="Deep link destination"><SelectValue /></SelectTrigger>
                    <SelectContent>{DESTINATIONS.map((d) => <SelectItem key={d.value} value={d.value}>{d.label.replace("Open ", "")}</SelectItem>)}</SelectContent>
                </Select>
            </Field>
            <div className="border-t border-border pt-3"><VariableChips onPick={insert} /></div>
            <p className="flex items-start gap-2 rounded-lg bg-violet-50 px-3 py-2 text-[11.5px] text-violet-800 dark:bg-violet-500/10 dark:text-violet-300">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                Goes to the Notifications list in each registered guest&apos;s {APP_NAME} app. No phone alert — send a Push Notification for that.
            </p>
        </div>
    );
}

/* ── Push ─────────────────────────────────────────────────────────────── */

function PushForm(p: Props) {
    const a = p.compose.push;
    const set = (patch: Partial<typeof a>) => p.setCompose((c) => ({ ...c, push: { ...c.push, ...patch } }));
    const box = useRef<HTMLTextAreaElement>(null);
    const insert = (tok: string) => insertAt(box.current, a.message, tok, LIMITS.push, (v) => set({ message: v }));
    return (
        <div className="flex flex-col gap-4" data-editor="push">
            <Field label="Notification Title" required count={a.title.length} max={LIMITS.pushTitle}>
                <Input value={a.title} maxLength={LIMITS.pushTitle} onChange={(e) => set({ title: e.target.value })} className="h-10 text-[13px]" aria-label="Notification title" />
            </Field>
            <Field label="Notification Message" required count={a.message.length} max={LIMITS.push} action={<VariableSelect onPick={insert} />}>
                <textarea ref={box} value={a.message} maxLength={LIMITS.push} rows={4} onChange={(e) => set({ message: e.target.value })} aria-label="Notification message"
                    className="w-full resize-y rounded-lg border border-input bg-transparent px-3 py-2.5 text-[13px] leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50" />
            </Field>
            <ImageField label="Notification Image" value={a.image} onChange={(v) => set({ image: v })} p={p} hint="Shown in the notification on the phone. JPG, PNG or WebP, max 5 MB." />
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
                <Field label="Target Destination" required>
                    <Select value={a.destination} onValueChange={(v) => set({ destination: v as InviteDestination })}>
                        <SelectTrigger className="h-10 text-[13px]" aria-label="Target destination"><SelectValue /></SelectTrigger>
                        <SelectContent>{DESTINATIONS.map((d) => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}</SelectContent>
                    </Select>
                </Field>
                <label className="flex h-10 items-center gap-2.5 text-[13px] font-semibold">Send Sound
                    <Switch checked={a.sound} onCheckedChange={(v) => set({ sound: v })} aria-label="Send sound" /></label>
                <label className="flex h-10 items-center gap-2.5 text-[13px] font-semibold">Show Badge
                    <Switch checked={a.badge} onCheckedChange={(v) => set({ badge: v })} aria-label="Show badge" /></label>
            </div>
            <div className="border-t border-border pt-3"><VariableChips onPick={insert} /></div>
            <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[11.5px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                Reaches registered guests whose phones have the {APP_NAME} app with notifications turned on. Tapping it opens the destination you choose.
            </p>
        </div>
    );
}
