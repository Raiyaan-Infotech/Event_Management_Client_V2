'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api-client';

/**
 * Push Notifications + Audience — client portal → event (Jamal's mockup, 2026-12-04).
 * Backend: /client/events/:id/notifications (event_notifications, the same engine as the organizer
 * app's Send Notification; delivery through the admin portal's Firebase config) and
 * /client/events/:id/push-audiences (event_push_audiences).
 */

export type PushStatus = 'draft' | 'scheduled' | 'sending' | 'sent' | 'failed';
export type RsvpAnswer = 'yes' | 'no' | 'maybe' | 'none';

/** The portal's RSVP words (Jamal, 2026-12-04). */
export const RSVP_LABEL: Record<RsvpAnswer, string> = {
    yes: 'Attending', no: 'Not Attending', maybe: 'Maybe', none: 'Awaiting Reply',
};

export interface PushNotification {
    id: number;
    event_id: number;
    title: string;
    message: string;
    image_url: string | null;
    audience: 'all' | 'specific' | 'groups' | 'audience';
    audience_id: number | null;
    audience_name: string | null;
    channels: string[];
    status: PushStatus;
    scheduled_at: string | null;
    scheduled_date: string | null;
    scheduled_time: string | null;
    timezone: string | null;
    sent_at: string | null;
    recipients_count: number;
    delivered_count: number;
    failed_count: number;
    failed_reason: string | null;
    created_at: string;
}

/** A variable the message can carry ({{guest_name}} …), filled per guest on send. */
export interface PushMergeField { token: string; label: string; example: string }

export interface PushAudience {
    id: number;
    event_id: number;
    name: string;
    description: string;
    type: 'default' | 'rsvp' | 'custom';
    rsvp_responses: RsvpAnswer[];
    status: 'active' | 'inactive';
    is_default: boolean;
    members_count: number;
    created_at: string | null;
    updated_at: string | null;
}

export interface AudienceGuest {
    id: number;
    name: string;
    photo: string | null;
    rsvp: RsvpAnswer;
    has_app: boolean;
}

export interface PushNotificationInput {
    action: 'draft' | 'send' | 'schedule';
    title: string;
    message: string;
    image_url: string | null;
    audience: 'all' | 'audience';
    audience_id: number | null;
    channels: string[];
    scheduled_date?: string;
    scheduled_time?: string;
    timezone?: string;
}

const KEY = ['client', 'push-notifications'] as const;
const AKEY = ['client', 'push-audiences'] as const;
const msg = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

/* ── Notifications ───────────────────────────────────────────────────────── */

export function usePushNotifications(eventId: number) {
    return useQuery({
        queryKey: [...KEY, eventId],
        queryFn: () => api.get<{ notifications: PushNotification[] }>(`/client/events/${eventId}/notifications`),
    });
}

export function usePushNotification(id: number | null) {
    return useQuery({
        queryKey: [...KEY, 'one', id],
        enabled: !!id,
        queryFn: () => api.get<{ notification: PushNotification }>(`/client/event-notifications/${id}`),
    });
}

function useRefresh(eventId: number) {
    const qc = useQueryClient();
    return () => {
        qc.invalidateQueries({ queryKey: [...KEY, eventId] });
        qc.invalidateQueries({ queryKey: [...KEY, 'one'] });
    };
}

/** Create (id null) or update a notification: draft, send now or schedule. */
export function useSavePushNotification(eventId: number, onDone?: (n: PushNotification) => void) {
    const refresh = useRefresh(eventId);
    return useMutation({
        mutationFn: ({ id, data }: { id: number | null; data: PushNotificationInput }) => (id
            ? api.put<{ notification: PushNotification }>(`/client/event-notifications/${id}`, data)
            : api.post<{ notification: PushNotification }>(`/client/events/${eventId}/notifications`, data)),
        onSuccess: (r, v) => {
            const n = r.notification;
            toast.success(v.data.action === 'draft' ? 'Notification saved as draft'
                : v.data.action === 'schedule' ? 'Notification scheduled'
                    : n.status === 'failed' ? `Notification could not be delivered${n.failed_reason ? `: ${n.failed_reason}` : ''}`
                        : `Notification sent — delivered to ${n.delivered_count} of ${n.recipients_count}`);
            refresh();
            onDone?.(n);
        },
        onError: (e) => toast.error(msg(e, 'Could not save the notification')),
    });
}

export function useReschedulePush(eventId: number, onDone?: () => void) {
    const refresh = useRefresh(eventId);
    return useMutation({
        mutationFn: ({ id, ...data }: { id: number; scheduled_date: string; scheduled_time: string; timezone: string }) =>
            api.put(`/client/event-notifications/${id}/reschedule`, data),
        onSuccess: () => { toast.success('Notification rescheduled'); refresh(); onDone?.(); },
        onError: (e) => toast.error(msg(e, 'Could not reschedule')),
    });
}

export function useCancelPushSchedule(eventId: number, onDone?: () => void) {
    const refresh = useRefresh(eventId);
    return useMutation({
        mutationFn: (id: number) => api.put(`/client/event-notifications/${id}/cancel-schedule`),
        onSuccess: () => { toast.success('Schedule cancelled — moved to Drafts'); refresh(); onDone?.(); },
        onError: (e) => toast.error(msg(e, 'Could not cancel the schedule')),
    });
}

export function useRetryPush(eventId: number) {
    const refresh = useRefresh(eventId);
    return useMutation({
        mutationFn: (id: number) => api.post<{ notification: PushNotification }>(`/client/event-notifications/${id}/retry`),
        onSuccess: (r) => {
            const n = r.notification;
            if (n.status === 'failed') toast.error(`Still not delivered${n.failed_reason ? `: ${n.failed_reason}` : ''}`);
            else toast.success(`Notification sent — delivered to ${n.delivered_count} of ${n.recipients_count}`);
            refresh();
        },
        onError: (e) => toast.error(msg(e, 'Could not retry')),
    });
}

export function useDeletePush(eventId: number, onDone?: () => void) {
    const refresh = useRefresh(eventId);
    return useMutation({
        mutationFn: (id: number) => api.del(`/client/event-notifications/${id}`),
        onSuccess: () => { toast.success('Notification deleted'); refresh(); onDone?.(); },
        onError: (e) => toast.error(msg(e, 'Could not delete')),
    });
}

export interface TestDevice { id: number; platform: string; device_name: string | null; last_seen_at: string | null }
/** A guest of the event who joined the app — Send Test can reach them (filled with their details). */
export interface TestGuest { participant_id: number; name: string; relationship: string | null; is_me: boolean; devices: number; last_seen_at: string | null }

export function useTestDevices(eventId: number, enabled: boolean) {
    return useQuery({
        queryKey: [...KEY, eventId, 'devices'],
        enabled,
        queryFn: () => api.get<{ devices: TestDevice[]; guests: TestGuest[] }>(`/client/events/${eventId}/notifications/test-devices`),
    });
}

export function useSendPushTest(eventId: number, onDone?: () => void) {
    return useMutation({
        mutationFn: (data: { title: string; message: string; image_url: string | null; device_id: number | null; participant_id: number | null }) =>
            api.post<{ devices: number; delivered: number; recipient: string | null }>(`/client/events/${eventId}/notifications/test`, data),
        onSuccess: (r) => { toast.success(r?.recipient ? `Test notification sent to ${r.recipient}` : 'Test notification sent'); onDone?.(); },
        onError: (e) => toast.error(msg(e, 'Could not send the test')),
    });
}

export const uploadPushImage = (eventId: number, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return api.upload<{ url: string }>(`/client/events/${eventId}/notifications/image`, form);
};

/* ── Audiences ───────────────────────────────────────────────────────────── */

export function usePushAudiences(eventId: number) {
    return useQuery({
        queryKey: [...AKEY, eventId],
        queryFn: () => api.get<{ audiences: PushAudience[]; merge_fields?: PushMergeField[] }>(`/client/events/${eventId}/push-audiences`),
    });
}

export function usePushAudience(eventId: number, id: number | null) {
    return useQuery({
        queryKey: [...AKEY, eventId, 'one', id],
        enabled: id !== null,
        queryFn: () => api.get<{ audience: PushAudience; members: AudienceGuest[] }>(`/client/events/${eventId}/push-audiences/${id}`),
    });
}

export function useAudienceGuests(eventId: number) {
    return useQuery({
        queryKey: [...AKEY, eventId, 'options'],
        queryFn: () => api.get<{ participants: AudienceGuest[] }>(`/client/events/${eventId}/push-audiences/options`),
    });
}

function useAudienceRefresh(eventId: number) {
    const qc = useQueryClient();
    return () => qc.invalidateQueries({ queryKey: [...AKEY, eventId] });
}

export function useCreateAudience(eventId: number, onDone?: () => void) {
    const refresh = useAudienceRefresh(eventId);
    return useMutation({
        mutationFn: (data: { name: string; description: string; type: 'rsvp' | 'custom'; rsvp_responses: RsvpAnswer[]; participant_ids: number[] }) =>
            api.post(`/client/events/${eventId}/push-audiences`, data),
        onSuccess: () => { toast.success('Audience created'); refresh(); onDone?.(); },
        onError: (e) => toast.error(msg(e, 'Could not create the audience')),
    });
}

export function useUpdateAudience(eventId: number, onDone?: () => void) {
    const refresh = useAudienceRefresh(eventId);
    return useMutation({
        mutationFn: ({ id, ...data }: { id: number; name: string; description: string }) => api.put(`/client/push-audiences/${id}`, data),
        onSuccess: () => { toast.success('Audience updated'); refresh(); onDone?.(); },
        onError: (e) => toast.error(msg(e, 'Could not update the audience')),
    });
}

export function useSetAudienceMembers(eventId: number, onDone?: () => void) {
    const refresh = useAudienceRefresh(eventId);
    return useMutation({
        mutationFn: ({ id, participant_ids }: { id: number; participant_ids: number[] }) =>
            api.put(`/client/push-audiences/${id}/members`, { participant_ids }),
        onSuccess: () => { toast.success('Members saved'); refresh(); onDone?.(); },
        onError: (e) => toast.error(msg(e, 'Could not save the members')),
    });
}

export function useSetAudienceStatus(eventId: number, onDone?: () => void) {
    const refresh = useAudienceRefresh(eventId);
    return useMutation({
        mutationFn: ({ id, status }: { id: number; status: 'active' | 'inactive' }) => api.put(`/client/push-audiences/${id}/status`, { status }),
        onSuccess: (_r, v) => { toast.success(v.status === 'active' ? 'Audience activated' : 'Audience deactivated'); refresh(); onDone?.(); },
        onError: (e) => toast.error(msg(e, 'Could not change the status')),
    });
}

export function useDeleteAudience(eventId: number, onDone?: () => void) {
    const refresh = useAudienceRefresh(eventId);
    return useMutation({
        mutationFn: (id: number) => api.del(`/client/push-audiences/${id}`),
        onSuccess: () => { toast.success('Audience deleted'); refresh(); onDone?.(); },
        onError: (e) => toast.error(msg(e, 'Could not delete the audience')),
    });
}
