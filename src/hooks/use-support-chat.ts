import { useCallback } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

/**
 * EventInvit Support (2026-12-30): the organizer's one chat with the EventInvit team.
 * The same conversation as the headset button in the Event Studio app.
 */
export interface SupportMessage {
    id: number;
    mine: boolean;
    body: string;
    photo: string | null;
    created_at: string;
    /** The team has opened it. */
    seen: boolean;
}

interface SupportPage { messages: SupportMessage[]; has_more: boolean }
/** `available: false` = this account is not an organizer and has no support chat. */
interface SupportUnread { available: boolean; unread: number }

const PATH = '/client/support-chat';
const KEY = {
    unread: ['client', 'support-chat', 'unread'] as const,
    messages: ['client', 'support-chat', 'messages'] as const,
};

/**
 * A poll stops by itself while the browser tab is hidden; coming back reads at once.
 * `quiet`: the page-wide "Loading..." / "Saving..." cover stays away (see GlobalLoader).
 */
const live = (ms: number) => ({
    refetchInterval: ms, refetchOnWindowFocus: 'always' as const, staleTime: 0, meta: { quiet: true },
});

const unreadQuery = { queryKey: KEY.unread, queryFn: () => api.get<SupportUnread>(`${PATH}/unread`), ...live(30_000) };
const toCount = (d: SupportUnread) => d.unread;
const toAvailable = (d: SupportUnread) => d.available;

/** Unread answers of the team: the number in the sidebar. */
export const useSupportUnread = () => useQuery({ ...unreadQuery, select: toCount });

/** Whether this account has a support chat at all. Unknown (loading, failed) counts as no. */
export const useSupportAvailable = () => useQuery({ ...unreadQuery, select: toAvailable }).data === true;

/** Pages go back in time: the first one holds the newest messages. Reading it marks them as read. */
export const useSupportMessages = () => useInfiniteQuery({
    queryKey: KEY.messages,
    queryFn: ({ pageParam }) => api.get<SupportPage>(PATH, { before: pageParam, limit: 30 }),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (page) => (page.has_more ? page.messages[0]?.id : undefined),
    ...live(5_000),
});

/** The server marked the answers as read: the sidebar number and the bell follow. */
export function useRefreshSupportCounts() {
    const qc = useQueryClient();
    return useCallback(() => {
        qc.invalidateQueries({ queryKey: KEY.unread });
        qc.invalidateQueries({ queryKey: ['notifications'] });
    }, [qc]);
}

export function useSendSupportMessage() {
    const qc = useQueryClient();
    return useMutation({
        meta: { quiet: true },
        /** `key` stays the same when the same message is tried again, so it is never saved twice. */
        mutationFn: ({ body, photo, key }: { body: string; photo: File | null; key: string }) => {
            if (!photo) return api.post(`${PATH}/messages`, { body, client_key: key });
            const form = new FormData();
            form.append('body', body);
            form.append('client_key', key);
            form.append('photo', photo);
            return api.post(`${PATH}/messages`, form);
        },
        // Awaited, so the message is on the screen when the box is emptied.
        onSuccess: () => qc.invalidateQueries({ queryKey: KEY.messages }),
    });
}
