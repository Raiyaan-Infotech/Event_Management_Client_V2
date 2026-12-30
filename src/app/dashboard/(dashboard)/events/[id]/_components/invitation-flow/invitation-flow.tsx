"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Loader2, MessageSquareText, Palette, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useEventOptions, type TemplateOption } from "@/hooks/use-client-portal";
import { useUpdateEvent, useUploadInvitationImage, type ClientEvent } from "@/hooks/use-client-events";
import { useInvitationAudience, type InvitationCampaignDetail } from "@/hooks/use-invitation-sends";
import { InvitationCard } from "@/components/common/invitation-card";
import { eventShareLink } from "@/components/common/share-event-dialog";
import { nodeToPngBlob } from "@/lib/export-invitation";
import { ChooseTemplate } from "./choose-template";
import { CardDesign } from "./customize";
import { ComposeMessage, composeError } from "./compose-message";
import { CHANNEL_SHORT, clearCompose, composeFromCampaign, defaultCompose, loadCompose, saveCompose, type Compose, type FlowChannel } from "./compose";
import { InvitationHistory } from "./invitation-history";
import { ReviewSend, ScheduledScreen, SentScreen, type SendOutcome } from "./review-send";
import { SelectChannel } from "./select-channel";
import { SelectGuests } from "./select-guests";
import {
    FlowHeader, FlowStepper, LIST_STEP, designFromEvent, designPayload, invitationDataFor, templateComponents, templateOrder,
    type FlowStep, type InvitationDesign,
} from "./shared";

/**
 * The event's Invitation page = Send Invitation (Jamal's mockups, 2026-12-15):
 * ONE channel per send, five steps — 1 Select Channel → 2 Select Template →
 * 3 Customize (Message + Card Design) → 4 Select Guests → 5 Review & Send —
 * then the Sent / Scheduled screen. No step (or `step=6`) = Invitation
 * History (design 00), the page's landing; "Send New Invitation" starts step 1.
 *
 * The step lives in the address (`?tab=invitation&step=N`); the send being
 * made (channel, message, guests) is kept for this browser tab, so a reload
 * stays on the step with nothing lost. A step whose earlier choices are
 * missing sends the user back to the first one missing.
 *
 * The card design is saved onto the event when Customize's Next is pressed,
 * then rendered off-screen and stored as the event's invitation image — the
 * picture the email, the app and the push show.
 */

export function InvitationFlow({ event, code }: { event: ClientEvent; code: string }) {
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();
    const options = useEventOptions();
    const opts = options.data;
    const allTemplates = useMemo(() => opts?.templates ?? [], [opts?.templates]);
    const audience = useInvitationAudience(event.id);

    const whatsapp = audience.data?.whatsapp;
    /** undefined = the server has not answered yet. */
    const whatsappOn = audience.data ? !!whatsapp?.available : undefined;

    const raw = Number(params.get("step"));
    const step: FlowStep = raw >= 1 && raw <= 6 ? (raw as FlowStep) : LIST_STEP;
    const goStep = (n: FlowStep) => {
        const next = new URLSearchParams(params.toString());
        next.set("tab", "invitation");
        next.set("step", String(n));
        router.replace(`${pathname}?${next.toString()}`, { scroll: false });
        setOutcome(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    /* ── the send being made ── */
    const [compose, setComposeState] = useState<Compose>(() => (typeof window === "undefined" ? defaultCompose(event) : loadCompose(event)));
    const setCompose = (fn: (c: Compose) => Compose) => setComposeState((c) => fn(c));
    useEffect(() => { saveCompose(event.id, compose); }, [event.id, compose]);
    const [outcome, setOutcome] = useState<SendOutcome | null>(null);
    const [custTab, setCustTab] = useState<"message" | "card">("message");

    /* ── the card design, loaded once per event ── */
    const [saved, setSaved] = useState<InvitationDesign>(() => designFromEvent(event));
    const [design, setDesignState] = useState<InvitationDesign>(saved);
    const loadedFor = useRef(event.id);
    useEffect(() => {
        if (loadedFor.current === event.id) return;
        loadedFor.current = event.id;
        const d = designFromEvent(event);
        setSaved(d);
        setDesignState(d);
    }, [event]);
    const setDesign = (fn: (d: InvitationDesign) => InvitationDesign) => setDesignState((d) => fn(d));
    const baseTemplate = allTemplates.find((t) => t.code === design.theme_id) ?? null;
    // A custom template whose picture is only the event-photo DEFAULT (not stored on the event yet)
    // counts as a change, so Next saves it and the stored card picture is redrawn with that photo.
    const photoDefaulted = baseTemplate?.background_type === "custom" && !!design.custom_image && design.custom_image !== (event.custom_image || "");
    const dirty = JSON.stringify(design) !== JSON.stringify(saved) || photoDefaulted;
    /** The card as drawn: the event's secondary colour and own picture applied. */
    const template: TemplateOption | null = baseTemplate
        ? {
            ...baseTemplate,
            secondary_color: design.secondary_color || baseTemplate.secondary_color,
            ...(baseTemplate.background_type === "custom" && design.custom_image ? { background_image: design.custom_image } : {}),
        }
        : null;
    const components = design.components ?? templateComponents(baseTemplate);
    const order = design.component_order ?? templateOrder(baseTemplate);
    const data = invitationDataFor(event, design);
    const link = eventShareLink(event.qr_token);
    const templateLabel = baseTemplate ? `${baseTemplate.name} (${baseTemplate.code})` : "";

    /* ── save the card ── */
    const update = useUpdateEvent();
    const uploadImage = useUploadInvitationImage();
    const exportRef = useRef<HTMLDivElement>(null);
    const [savingImage, setSavingImage] = useState(false);
    /** The card as a PNG → the event's invitation image (the email's top picture, the In-App cover, the Push picture). */
    const storeCardImage = async () => {
        setSavingImage(true);
        await new Promise((r) => window.setTimeout(r, 700));
        try {
            const card = exportRef.current?.querySelector<HTMLElement>("[data-invitation-card]");
            if (card) await uploadImage.mutateAsync({ eventId: event.id, image: await nodeToPngBlob(card) });
        } catch (e) {
            console.error("[invitation-flow] invitation image not stored", e);
        } finally {
            setSavingImage(false);
        }
    };
    const saveCard = async () => {
        try {
            await update.mutateAsync({ id: event.id, data: designPayload(design) });
        } catch {
            return false; // the hook already showed why
        }
        setSaved(design);
        // The event is saved either way; a failed picture only means no card picture.
        await storeCardImage();
        return true;
    };

    /* ── what each step needs ── */
    const needs = (n: FlowStep): FlowStep | null => {
        if (n >= 2 && n <= 5 && (!compose.channel || (compose.channel === "whatsapp" && whatsappOn === false))) return 1;
        if (n >= 3 && n <= 5 && !design.theme_id) return 2;
        if (n === 5 && (!compose.who || !compose.guests.length)) return 4;
        return null;
    };
    const missing = needs(step);
    useEffect(() => {
        if (missing && !outcome) goStep(missing);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [missing]);
    const canOpen = (n: FlowStep) => n < step || needs(n) === null;

    const pickChannel = (c: FlowChannel) => setCompose((x) => (x.channel === c ? x : { ...x, channel: c, who: null, guests: [] }));
    const pickTemplate = (t: TemplateOption) => setDesign((d) => ({
        ...d,
        theme_id: t.code,
        // A new template starts on its own colours and its own parts.
        secondary_color: d.theme_id === t.code ? d.secondary_color : "",
        primary_color: d.theme_id === t.code ? d.primary_color : t.secondary_color || d.primary_color,
        components: d.theme_id === t.code ? d.components : null,
        component_order: d.theme_id === t.code ? d.component_order : null,
    }));

    const nextFromCustomize = async () => {
        const err = composeError(compose);
        if (err) { setCustTab("message"); toast.error(err); return; }
        if (template?.background_type === "custom" && !design.custom_image) { setCustTab("card"); toast.error("This template needs your image (Card Design → Media)."); return; }
        if (dirty) { if (!(await saveCard())) return; }
        // No card picture yet (never saved from here): store it now, or In-App / Push go without one.
        else if (!event.invitation_image) await storeCardImage();
        goStep(4);
    };

    /** Edit & Send Again: the wizard filled from that send, opened on Customize. */
    const editAgain = (d: InvitationCampaignDetail) => {
        const next = composeFromCampaign(event, d);
        if (!next.channel) return;
        setComposeState(next);
        const t = d.template_code ? allTemplates.find((x) => x.code === d.template_code) : null;
        if (t && t.code !== design.theme_id) pickTemplate(t);
        setCustTab("message");
        goStep(3);
    };

    const guestName = useMemo(() => {
        const all = audience.data?.guests ?? [];
        // WhatsApp: greet a guest who can really get the message.
        const able = compose.channel === "whatsapp" ? all.filter((g) => g.whatsapp_ok) : all;
        const list = able.length ? able : all;
        return list.find((g) => compose.guests.includes(g.id))?.name ?? list[0]?.name ?? "Guest";
    }, [audience.data, compose.guests, compose.channel]);
    const previewProps = { event, compose, template, data, componentsOverride: design.components, orderOverride: design.component_order, link, code, guestName, whatsapp };

    const channel = compose.channel;
    const subtitle = step === LIST_STEP ? "View and track all invitations sent for this event, including delivery and guest responses."
        : !channel || step === 1 ? "Invite your guests to the event using email, WhatsApp, in-app or push notification."
            : `Create and send event invitations through ${CHANNEL_SHORT[channel]}.`;

    return (
        <div className="flex flex-col gap-5 rounded-xl border border-border bg-card p-5 md:p-6" data-invitation-flow>
            <FlowHeader title={step === LIST_STEP ? "Invitation History" : "Send Invitation"} subtitle={subtitle} icon={step === LIST_STEP ? Send : undefined} />
            {step !== LIST_STEP && <FlowStepper step={outcome ? 6 : step} canOpen={(n) => !outcome && canOpen(n)} onStep={goStep} />}

            {step === 1 && (
                <SelectChannel value={channel} onChange={pickChannel} whatsappOn={whatsappOn}
                    onCancel={() => goStep(LIST_STEP)}
                    onNext={() => goStep(2)} />
            )}

            {step === 2 && channel && (
                <ChooseTemplate
                    templates={allTemplates}
                    loading={options.isLoading}
                    categories={opts?.categories ?? []}
                    eventCategoryId={event.event_category_id ?? null}
                    selected={baseTemplate}
                    customImage={design.custom_image}
                    data={data}
                    channel={channel}
                    onPick={pickTemplate}
                    onCustomize={(t) => { pickTemplate(t); setCustTab("message"); goStep(3); }}
                    onPrevious={() => goStep(1)}
                    onNext={() => goStep(3)}
                    onChangeChannel={() => goStep(1)}
                    event={event} compose={compose} link={link} code={code} guestName={guestName} whatsapp={whatsapp}
                    previewTemplate={template}
                    componentsOverride={design.components}
                    orderOverride={design.component_order}
                />
            )}

            {step === 3 && channel && (
                <div className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                            <h2 className="text-[22px] font-bold text-foreground">Customize Invitation</h2>
                            <p className="text-[13.5px] text-muted-foreground">{channel === "whatsapp"
                                ? "Check the WhatsApp message your guests will get, and design the invitation card shown on top of it."
                                : `Edit the selected ${CHANNEL_SHORT[channel].toLowerCase()} template, personalize the content, and preview how it will look to your guests.`}</p>
                        </div>
                        <div className="flex rounded-lg border border-border p-1" role="tablist" aria-label="Customize">
                            {([["message", "Message", MessageSquareText], ["card", "Card Design", Palette]] as const).map(([v, label, Icon]) => (
                                <button key={v} type="button" role="tab" aria-selected={custTab === v} data-customize-tab={v} onClick={() => setCustTab(v)}
                                    className={cn("flex h-9 items-center gap-2 rounded-md px-4 text-[13px] font-semibold transition",
                                        custTab === v ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                                    <Icon className="size-4" />{label}{v === "card" && dirty && <span className="size-1.5 rounded-full bg-amber-400" title="Unsaved card changes" />}
                                </button>
                            ))}
                        </div>
                    </div>
                    {custTab === "message" ? (
                        <ComposeMessage {...previewProps} channel={channel} setCompose={setCompose}
                            templateName={baseTemplate?.name ?? ""} onChangeTemplate={() => goStep(2)} />
                    ) : (
                        <CardDesign
                            event={event}
                            design={design}
                            setDesign={setDesign}
                            template={template}
                            templates={allTemplates.filter((t) => !t.event_category_id || !event.event_category_id || Number(t.event_category_id) === Number(event.event_category_id))}
                            data={data}
                            components={components}
                            order={order}
                            dirty={dirty}
                            eventInfoHref={`${pathname}?tab=information`}
                            onReset={() => setDesignState(saved)}
                        />
                    )}
                    <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
                        <Button variant="outline" className="h-11 px-6 text-[14px]" onClick={() => goStep(2)}><ArrowLeft className="size-4" />Previous</Button>
                        <Button className="h-11 px-7 text-[14px] font-semibold" disabled={update.isPending || savingImage} onClick={() => void nextFromCustomize()}>
                            {update.isPending || savingImage ? <><Loader2 className="size-4 animate-spin" />Saving card...</> : <>Next<ArrowRight className="size-4" /></>}
                        </Button>
                    </div>
                </div>
            )}

            {step === 4 && channel && (
                <SelectGuests
                    eventId={event.id}
                    channel={channel}
                    who={compose.who}
                    picked={compose.guests}
                    onWho={(w, ids) => setCompose((c) => ({ ...c, who: w, guests: ids }))}
                    onPicked={(ids) => setCompose((c) => ({ ...c, guests: ids }))}
                    onPrevious={() => goStep(3)}
                    onNext={() => goStep(5)}
                />
            )}

            {step === 5 && channel && !outcome && (
                <ReviewSend
                    {...previewProps}
                    channel={channel}
                    templateLabel={templateLabel}
                    templateCode={baseTemplate?.code ?? ""}
                    onPrevious={() => goStep(4)}
                    onEditStep={(n) => goStep(n)}
                    campaignName={compose.campaign_name}
                    onCampaignName={(v) => setCompose((c) => ({ ...c, campaign_name: v }))}
                    onDone={(o) => { clearCompose(event.id); setOutcome(o); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                />
            )}
            {step === 5 && outcome && (outcome.result.status === "scheduled"
                ? <ScheduledScreen o={outcome}
                    onHistory={() => goStep(LIST_STEP)}
                    onAnother={() => { setComposeState(defaultCompose(event)); goStep(1); }}
                    onBack={() => router.push(`${pathname}?tab=overview`)} />
                : <SentScreen o={outcome} onHistory={() => goStep(LIST_STEP)} onDashboard={() => router.push("/dashboard")} />)}

            {step === LIST_STEP && (
                <InvitationHistory
                    event={event}
                    templates={allTemplates}
                    data={data}
                    whatsappOn={!!whatsappOn}
                    onNew={() => { setComposeState(defaultCompose(event)); goStep(1); }}
                    onEditAgain={editAgain}
                />
            )}

            {/* Off-screen copy of the card, captured as the invitation image after a save. */}
            {template && (
                <div ref={exportRef} aria-hidden className="pointer-events-none fixed top-0" style={{ left: -10000 }} data-saving-image={savingImage || undefined}>
                    <InvitationCard template={template} data={data} componentsOverride={design.components} orderOverride={design.component_order} />
                </div>
            )}
        </div>
    );
}
