'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, ApiError, type Pagination } from '@/lib/api-client';

/**
 * Invitations flow — step 3 "Share with Guests" and step 4 "Track Responses"
 * (Jamal's design, 2026-11-18).
 *
 * Every channel really sends. WhatsApp only when the server says it is switched on
 * (`InvitationAudience.whatsapp`, 2026-12-30); an old "Recorded" WhatsApp row was only
 * saved and is never sent.
 * No RSVP anywhere in this flow.
 */

export type InviteChannel = 'whatsapp' | 'email' | 'in_app' | 'push';
/**
 * Who an invitation goes to (Jamal, 2026-12-14): `guest` = not registered in
 * the app (WhatsApp, Email); `participant` = has an EventInvit app account
 * (Email, In App, WhatsApp); `both` = everyone picked (In App reaches the
 * registered ones only).
 */
export type InviteAudience = 'guest' | 'participant' | 'both';
export const AUDIENCE_CHANNELS: Record<InviteAudience, InviteChannel[]> = {
    guest: ['email', 'whatsapp'],
    participant: ['email', 'in_app', 'push', 'whatsapp'],
    both: ['email', 'in_app', 'push', 'whatsapp'],
};

/** Where a tap on an In App / Push invitation opens in the app. */
export type InviteDestination = 'event_details' | 'invitation' | 'rsvp' | 'event_home';
/** The channel's own fields (Customize step, 2026-12-15). `image`: an upload URL, 'card' = the invitation card, '' = none. */
export interface InAppPayload { title: string; short_message: string; image: string; button_label: string; destination: InviteDestination }
export interface PushPayload { title: string; image: string; destination: InviteDestination; sound: boolean; badge: boolean }
export type InviteStatus = 'recorded' | 'scheduled' | 'sent' | 'delivered' | 'failed';

export interface AudienceGuest {
    id: number;
    name: string;
    email: string | null;
    dial_code: string | null;
    mobile: string | null;
    whatsapp: string | null;
    /** The server found a valid WhatsApp number (with its country code). */
    whatsapp_ok?: boolean;
    invited_at: string | null;
    /** Has an EventInvit app account on this mobile = "Participant (Registered)". */
    registered?: boolean;
    group: { id: number; name: string; color: string | null } | null;
}

export interface AudienceGroup {
    id: number;
    name: string;
    color: string | null;
    guest_count: number;
}

/** The WhatsApp channel: on or off, and the message Meta approved with this event's values ({guest_name} open, *bold*). */
export interface WhatsappInfo { available: boolean; text: string; footer: string; button: string }

export interface InvitationAudience {
    event: { id: number; name: string };
    groups: AudienceGroup[];
    guests: AudienceGuest[];
    delivery_connected: boolean;
    /** Missing on a server from before 2026-12-30 = off. */
    whatsapp?: WhatsappInfo;
}

export interface InvitationSendRow {
    id: number;
    batch_key: string;
    channel: InviteChannel;
    subject: string | null;
    message: string;
    status: InviteStatus;
    payload?: (Partial<InAppPayload & PushPayload> & { timezone?: string }) | null;
    template_code?: string | null;
    scheduled_at: string | null;
    sent_at: string | null;
    delivered_at: string | null;
    opened_at: string | null;
    /** Email link / In App button / push tap (Invitation History). */
    clicked_at?: string | null;
    failed_reason: string | null;
    created_at: string;
    guest: {
        id: number; name: string; email: string | null; dial_code: string | null;
        mobile: string | null; whatsapp: string | null;
        group: { id: number; name: string; color: string | null } | null;
        /** Scanned the QR and became a participant of the event. */
        joined: boolean;
    } | null;
}

export interface InvitationStats {
    total: number;
    /** Sent now (recorded / sent / delivered / failed) — everything but scheduled. */
    shared: number;
    sent: number;
    delivered: number;
    scheduled: number;
    failed: number;
    guests: number;
    joined: number;
    by_channel: { whatsapp: number; email: number; in_app?: number; push?: number };
}

export interface InvitationSendList {
    rows: InvitationSendRow[];
    pagination: Pagination;
    /** null when the list is one campaign's (View Details). */
    stats: InvitationStats | null;
    delivery_connected: boolean;
}

export interface SendInvitationPayload {
    event_id: number;
    audience?: InviteAudience;
    channel: InviteChannel;
    /** One or more channels in one send (multi-select). */
    channels?: InviteChannel[];
    group_ids?: number[];
    guest_ids?: number[];
    subject?: string;
    message: string;
    /** Each channel its own message (2026-12-15); email is HTML. */
    messages?: Partial<Record<InviteChannel, string>>;
    /** In App / Push fields, per channel. */
    payload?: { in_app?: InAppPayload; push?: PushPayload };
    template_code?: string;
    /** Invitation History name (Review step). Empty = "Email Invitation – 15 Dec 2026". */
    campaign_name?: string;
    /** The IANA zone the schedule was picked in (shown back later). */
    timezone?: string;
    scheduled_at?: string;
    /** The same key twice = the server answers with the first send and sends nothing. */
    request_key?: string;
}

export interface SendInvitationResult {
    batch_key: string;
    campaign_key?: string;
    campaign_name?: string;
    channel: InviteChannel;
    channels?: InviteChannel[];
    by_channel?: Partial<Record<InviteChannel, { recipients: number; delivered: number; failed: number; skipped: number; reasons?: string[] }>>;
    /** `sending`: a repeated request while the first one is still delivering. */
    status: 'recorded' | 'scheduled' | 'sending' | 'sent' | 'failed';
    /** This request was a repeat; the counts are the first send's. */
    duplicate?: boolean;
    recipients: number;
    /** Email only: how many went out / could not be sent. */
    delivered?: number;
    failed?: number;
    skipped: number;
    scheduled_at: string | null;
    sent_at: string | null;
    delivery_connected: boolean;
}

const KEY = ['invitation-sends'] as const;
const ENDPOINT = '/client/invitation-sends';

const fail = (e: unknown, fallback: string) => toast.error(e instanceof ApiError ? e.message : fallback);

export function useInvitationAudience(eventId: number | null) {
    return useQuery({
        queryKey: [...KEY, 'audience', eventId],
        queryFn: () => api.get<InvitationAudience>(`${ENDPOINT}/audience`, { event_id: eventId! }),
        enabled: !!eventId,
        staleTime: 30_000,
    });
}

export interface InvitationListParams {
    eventId: number | null;
    search?: string;
    status?: string;
    channel?: string;
    /** One campaign's guests (View Details): "<batch_key>.<channel>". */
    campaign?: string;
    /** With `campaign`: 'yes' = opened, 'no' = not opened yet. */
    opened?: 'yes' | 'no';
    page?: number;
    limit?: number;
}

export function useInvitationSends(p: InvitationListParams) {
    return useQuery({
        queryKey: [...KEY, 'list', p.eventId, p.search ?? '', p.status ?? '', p.channel ?? '', p.campaign ?? '', p.opened ?? '', p.page ?? 1, p.limit ?? 10],
        queryFn: () => api.get<InvitationSendList>(ENDPOINT, {
            event_id: p.eventId!,
            search: p.search || undefined,
            status: p.status || undefined,
            channel: p.channel || undefined,
            campaign: p.campaign || undefined,
            opened: p.opened || undefined,
            page: p.page ?? 1,
            limit: p.limit ?? 10,
        }),
        enabled: !!p.eventId,
        placeholderData: (prev) => prev,
    });
}

export function useSendInvitation(onDone?: (r: SendInvitationResult) => void) {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (body: SendInvitationPayload) => api.post<SendInvitationResult>(ENDPOINT, body),
        onSuccess: (r) => {
            if (r.skipped) {
                toast.warning(`${r.skipped} guest${r.skipped === 1 ? ' was' : 's were'} skipped`, {
                    description: (r.channels?.length ?? 1) > 1
                        ? 'They could not be reached on any chosen channel.'
                        : `No ${r.channel === 'email' ? 'email address' : r.channel === 'whatsapp' ? 'valid WhatsApp number' : 'app account'} on file.`,
                });
            }
            qc.invalidateQueries({ queryKey: KEY, refetchType: 'all' });
            qc.invalidateQueries({ queryKey: ['guests'], refetchType: 'all' });
            onDone?.(r);
        },
        onError: (e) => fail(e, 'Could not send the invitation.'),
    });
}

export function useResendInvitation() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: number) => api.post<{ id: number; status: InviteStatus; failed_reason: string | null }>(`${ENDPOINT}/${id}/resend`),
        onSuccess: (r) => {
            if (r.status === 'failed') toast.error('Could not send it again.', { description: r.failed_reason ?? undefined });
            else toast.success('Invitation sent again.');
            qc.invalidateQueries({ queryKey: KEY, refetchType: 'all' });
        },
        onError: (e) => fail(e, 'Could not resend the invitation.'),
    });
}

export function useRemoveInvitationRecipient() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: number) => api.del<{ id: number }>(`${ENDPOINT}/${id}`),
        onSuccess: () => {
            toast.success('Recipient removed.');
            qc.invalidateQueries({ queryKey: KEY, refetchType: 'all' });
        },
        onError: (e) => fail(e, 'Could not remove the recipient.'),
    });
}

/* ── Invitation History (design 00, 2026-12-15): one row per send ─────── */

export type CampaignStatus = 'completed' | 'scheduled' | 'sending' | 'failed' | 'recorded';

export interface InvitationCampaign {
    /** "<batch_key>.<channel>" */
    key: string;
    batch_key: string;
    name: string;
    channel: InviteChannel;
    template_code: string | null;
    subject: string | null;
    status: CampaignStatus;
    /** Sent time, or the scheduled time while scheduled. */
    sent_on: string | null;
    scheduled_at: string | null;
    recipients: number;
    /** Handed over. On WhatsApp we only know this, not `delivered`. */
    sent?: number;
    delivered: number;
    opened: number;
    clicked: number;
    rsvp: number;
    failed: number;
    created_at: string;
}

export interface CampaignStats {
    campaigns: number;
    recipients: number;
    /** Handed over. On WhatsApp we only know this, not `delivered`. */
    sent?: number;
    delivered: number;
    opened: number;
    clicked: number;
    rsvp: number;
    /** Recipients whose delivery can be known (WhatsApp's cannot yet): the base of the Delivered percentage. */
    trackable?: number;
    by_channel: Record<InviteChannel, number>;
}

export interface InvitationCampaignList {
    rows: InvitationCampaign[];
    pagination: Pagination;
    stats: CampaignStats;
    /** Template codes used by this event's sends (the Template filter). */
    templates: string[];
}

/** Everything Edit & Send Again needs. */
export interface InvitationCampaignDetail extends InvitationCampaign {
    event_id: number;
    message: string;
    payload: InvitationSendRow['payload'];
    timezone: string | null;
    guest_ids: number[];
}

export interface CampaignListParams {
    eventId: number | null;
    channel?: string;
    status?: string;
    template?: string;
    range?: string;
    search?: string;
    page?: number;
    limit?: number;
}

export function useInvitationCampaigns(p: CampaignListParams) {
    return useQuery({
        queryKey: [...KEY, 'campaigns', p.eventId, p.channel ?? '', p.status ?? '', p.template ?? '', p.range ?? '', p.search ?? '', p.page ?? 1, p.limit ?? 10],
        queryFn: () => api.get<InvitationCampaignList>(`${ENDPOINT}/campaigns`, {
            event_id: p.eventId!,
            channel: p.channel || undefined,
            status: p.status || undefined,
            template: p.template || undefined,
            range: p.range || undefined,
            search: p.search || undefined,
            page: p.page ?? 1,
            limit: p.limit ?? 10,
        }),
        enabled: !!p.eventId,
        placeholderData: (prev) => prev,
    });
}

export const fetchCampaign = (key: string) => api.get<InvitationCampaignDetail>(`${ENDPOINT}/campaigns/${encodeURIComponent(key)}`);
/** Export Report: every guest row of one campaign. */
export const fetchCampaignRows = (eventId: number, key: string) =>
    api.get<InvitationSendList>(ENDPOINT, { event_id: eventId, campaign: key, all: 1 });

export function useResendCampaign() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (key: string) => api.post<{ recipients: number; delivered: number; failed: number; reasons: string[] }>(`${ENDPOINT}/campaigns/${encodeURIComponent(key)}/resend`),
        onSuccess: (r) => {
            const s = (n: number) => `${n} guest${n === 1 ? '' : 's'}`;
            if (!r.delivered) toast.error('Could not send it again.', { description: r.reasons[0] });
            else toast.success(`Invitation sent again to ${s(r.delivered)}.`, r.failed ? { description: `${s(r.failed)} could not be reached${r.reasons[0] ? `: ${r.reasons[0]}` : '.'}` } : undefined);
            qc.invalidateQueries({ queryKey: KEY, refetchType: 'all' });
        },
        onError: (e) => fail(e, 'Could not resend the invitation.'),
    });
}

export function useDeleteCampaign() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (key: string) => api.del<{ key: string; removed: number }>(`${ENDPOINT}/campaigns/${encodeURIComponent(key)}`),
        onSuccess: () => {
            toast.success('Invitation deleted.');
            qc.invalidateQueries({ queryKey: KEY, refetchType: 'all' });
        },
        onError: (e) => fail(e, 'Could not delete the invitation.'),
    });
}
