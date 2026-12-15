'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, ApiError, type Pagination } from '@/lib/api-client';

/**
 * Invitations flow — step 3 "Share with Guests" and step 4 "Track Responses"
 * (Jamal's design, 2026-11-18).
 *
 * ⚠ A send is SAVED, not delivered (Jamal: "save this data into db for now"):
 * no WhatsApp / email provider is connected, so the rows read "Recorded" (or
 * "Scheduled") until one is. The screens say so rather than claim delivery.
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
    // WhatsApp hidden from the send screen (Jamal, 2026-12-15) until a provider is connected.
    guest: ['email'],
    participant: ['email', 'in_app', 'push'],
    both: ['email', 'in_app', 'push'],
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

export interface InvitationAudience {
    event: { id: number; name: string };
    groups: AudienceGroup[];
    guests: AudienceGuest[];
    delivery_connected: boolean;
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
    stats: InvitationStats;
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
    /** The IANA zone the schedule was picked in (shown back later). */
    timezone?: string;
    scheduled_at?: string;
}

export interface SendInvitationResult {
    batch_key: string;
    channel: InviteChannel;
    channels?: InviteChannel[];
    by_channel?: Partial<Record<InviteChannel, { recipients: number; delivered: number; failed: number; skipped: number; reasons?: string[] }>>;
    status: 'recorded' | 'scheduled' | 'sent' | 'failed';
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
    page?: number;
    limit?: number;
}

export function useInvitationSends(p: InvitationListParams) {
    return useQuery({
        queryKey: [...KEY, 'list', p.eventId, p.search ?? '', p.status ?? '', p.channel ?? '', p.page ?? 1, p.limit ?? 10],
        queryFn: () => api.get<InvitationSendList>(ENDPOINT, {
            event_id: p.eventId!,
            search: p.search || undefined,
            status: p.status || undefined,
            channel: p.channel || undefined,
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
                        : `No ${r.channel === 'email' ? 'email address' : r.channel === 'whatsapp' ? 'mobile number' : 'app account'} on file.`,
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
        mutationFn: (id: number) => api.post<{ id: number }>(`${ENDPOINT}/${id}/resend`),
        onSuccess: () => {
            toast.success('Invitation sent again.', { description: 'Saved — it is delivered once WhatsApp / email is connected.' });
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
