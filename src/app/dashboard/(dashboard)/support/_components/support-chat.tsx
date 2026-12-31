'use client';

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AlertCircle, Check, CheckCheck, Headset, ImagePlus, Loader2, Send, Smile, X } from 'lucide-react';

import { DayPill, dayStart, timeOf, useFitHeight } from '@/components/common/chat-parts';
import { OfflineSection } from '@/components/common/section-error';
import { initialsOf } from '@/components/module-kit/people';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';
import { useClientProfile } from '@/hooks/use-client-portal';
import { useLeaveWarning } from '@/hooks/use-leave-warning';
import { useOnline } from '@/hooks/use-online';
import { checkConnection, useRefreshSupportCounts, useSendSupportMessage, useSupportMessages, type SupportMessage } from '@/hooks/use-support-chat';
import { ApiError } from '@/lib/api-client';
import { APP_NAME } from '@/lib/brand';
import { mediaUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import { EndChat, EndedNote } from './end-chat';

const MAX_TEXT = 2000;
const MAX_PHOTO = 5 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const EMOJIS = ['🙏', '😊', '❤️', '👍', '🎉', '😂', '🥰', '👏', '🌸', '✨', '📍', '🚗'];
/** This close to the end counts as reading the newest message. */
const NEAR_END = 80;

const dayOf = (iso: string) => dayStart(new Date(iso).getTime());
const wordsOf = (error: unknown) => (error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');

export function SupportChat() {
    const query = useSupportMessages();
    const online = useOnline();
    const me = useClientProfile().data;
    const refreshCounts = useRefreshSupportCounts();
    const [boxRef, height] = useFitHeight();
    const messages = [...(query.data?.pages ?? [])].reverse().flatMap((p) => p.messages);
    // The first page is the newest one.
    const { team, request } = query.data?.pages[0] ?? {};
    const oldestId = messages[0]?.id;
    const newest = messages.at(-1);
    const newestId = newest?.id;
    const newestMine = newest?.mine;

    const list = useRef<HTMLDivElement>(null);
    const atEnd = useRef(true);
    const heightBefore = useRef<number | null>(null);
    const toEnd = () => { if (list.current) list.current.scrollTop = list.current.scrollHeight; };

    // Opened, or a new message: stay at the end, unless somebody is reading further up.
    useLayoutEffect(() => { if (atEnd.current || newestMine) toEnd(); }, [newestId, newestMine, height]);
    // Older messages were put on top: keep the ones on the screen where they are.
    useLayoutEffect(() => {
        if (heightBefore.current !== null && list.current) list.current.scrollTop += list.current.scrollHeight - heightBefore.current;
        heightBefore.current = null;
    }, [oldestId]);
    // The server marked them as read.
    useEffect(() => { if (newestId && !newestMine) refreshCounts(); }, [newestId, newestMine, refreshCounts]);

    const showEarlier = () => {
        heightBefore.current = list.current?.scrollHeight ?? null;
        query.fetchNextPage();
    };
    /** Not an organizer: the server says who to ask, and trying again changes nothing. */
    const refused = query.error instanceof ApiError && query.error.status === 403;

    return (
        <div ref={boxRef} style={{ height }} className="flex min-h-[420px] flex-col">
            {online ? null : <OfflineSection onRetry={checkConnection} />}
            {/* Hidden, not removed, without internet: a message being written is still there afterwards. */}
            <Card className={cn('flex min-h-0 flex-1 flex-col gap-0 overflow-hidden border border-border py-0 shadow-none', !online && 'hidden')}>
                <header className="flex items-center gap-3 border-b border-border px-4 py-2.5">
                    <TeamAvatar className="size-10" />
                    <div className="min-w-0 flex-1">
                        <h1 className="text-[15px] leading-tight font-bold break-words">{APP_NAME} Support Team</h1>
                        {team ? (
                            <p className={cn('flex items-center gap-1.5 text-xs', team.online ? 'font-semibold text-success-ink' : 'text-muted-foreground')}>
                                <span className={cn('size-2 shrink-0 rounded-full', team.online ? 'bg-success' : 'bg-muted-foreground/40')} aria-hidden /> {team.online ? 'Online' : 'Offline'}
                            </p>
                        ) : <p className="truncate text-xs text-muted-foreground">Chat with the {APP_NAME} team</p>}
                    </div>
                    {request?.status === 'open' && messages.length ? <EndChat /> : null}
                </header>

                {query.data && query.isError ? (
                    <p role="status" className="flex items-center gap-2 border-b border-border bg-destructive/10 px-4 py-2 text-[13px]">
                        <AlertCircle className="size-4 shrink-0 text-destructive" aria-hidden /> New messages could not be loaded. Trying again.
                    </p>
                ) : null}

                {query.data ? (
                    <div
                        ref={list} role="log" aria-label={`Messages with ${APP_NAME} Support Team`} tabIndex={0}
                        onScroll={(e) => { const el = e.currentTarget; atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_END; }}
                        className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto bg-primary/[0.03] px-3 py-3 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset sm:px-4"
                    >
                        {query.hasNextPage ? (
                            <Button variant="outline" size="sm" className="shrink-0 self-center" disabled={query.isFetchingNextPage} onClick={showEarlier}>
                                {query.isFetchingNextPage ? <Loader2 className="size-3.5 animate-spin" /> : null} Show earlier messages
                            </Button>
                        ) : null}
                        {messages.length ? null : (
                            <div className="m-auto max-w-sm py-8 text-center">
                                <TeamAvatar className="mx-auto size-14" />
                                <h2 className="mt-3 text-[15px] font-semibold">How can we help you?</h2>
                                <p className="mt-1 text-[13px] text-muted-foreground">
                                    Write to the {APP_NAME} team here. Their answer comes to this chat and to your notifications.
                                </p>
                            </div>
                        )}
                        {messages.map((m, i) => (
                            <Fragment key={m.id}>
                                {!i || dayOf(messages[i - 1].created_at) !== dayOf(m.created_at) ? <DayPill at={new Date(m.created_at).getTime()} /> : null}
                                <Bubble m={m} me={me} onPicture={() => { if (atEnd.current) toEnd(); }} />
                            </Fragment>
                        ))}
                    </div>
                ) : query.isError ? (
                    <div role="alert" className="m-auto flex max-w-sm flex-col items-center gap-2 px-6 py-10 text-center">
                        <AlertCircle className="size-7 text-warning" aria-hidden />
                        <h2 className="text-[15px] font-semibold">{refused ? 'Support chat is not available' : 'We couldn’t load this chat'}</h2>
                        <p className="text-[13px] text-muted-foreground">{wordsOf(query.error)}</p>
                        {refused ? null : <Button size="sm" className="mt-2 h-9" onClick={() => query.refetch()}>Try again</Button>}
                    </div>
                ) : (
                    <div role="status" className="m-auto py-10"><Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden /><span className="sr-only">Loading messages</span></div>
                )}

                {request?.ended ? <EndedNote ended={request.ended} /> : null}
                {query.data ? <Composer /> : null}
            </Card>
        </div>
    );
}

function TeamAvatar({ className }: { className: string }) {
    return <span className={cn('grid shrink-0 place-items-center rounded-full bg-primary/10 text-primary', className)}><Headset className="size-1/2" aria-hidden /></span>;
}

/** The client's own photo, or the initials when there is none or it does not load. */
function MyAvatar({ me }: { me: { name: string; avatar_url: string | null } | null | undefined }) {
    return (
        <Avatar className="size-7">
            {me?.avatar_url ? <AvatarImage key={me.avatar_url} src={mediaUrl(me.avatar_url)} alt="" /> : null}
            <AvatarFallback className="bg-primary/10 text-[10px] font-bold text-primary">{initialsOf(me?.name)}</AvatarFallback>
        </Avatar>
    );
}

function Bubble({ m, me, onPicture }: { m: SupportMessage; me: Parameters<typeof MyAvatar>[0]['me']; onPicture: () => void }) {
    const Tick = m.seen ? CheckCheck : Check;
    return (
        <div className={cn('flex items-end gap-2', m.mine && 'flex-row-reverse')}>
            {m.mine ? <MyAvatar me={me} /> : <TeamAvatar className="size-7" />}
            <div className={cn('max-w-[80%] rounded-lg px-3 py-2 shadow-xs sm:max-w-[70%]', m.mine ? 'rounded-br-sm bg-primary/12' : 'rounded-bl-sm border border-border bg-card')}>
                {m.photo ? (
                    <a href={mediaUrl(m.photo)} target="_blank" rel="noreferrer" className="mb-1 block">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={mediaUrl(m.photo)} alt={`Picture from ${m.mine ? 'you' : `${APP_NAME} Support Team`}`} onLoad={onPicture} className="max-h-60 max-w-full rounded-md object-contain" />
                    </a>
                ) : null}
                {m.body ? <p className="text-[13px] leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line">{m.body}</p> : null}
                <p className={cn('mt-1 flex items-center gap-1 text-[11px] text-muted-foreground', m.mine && 'justify-end')}>
                    {timeOf(m.created_at)}
                    {m.mine ? <><Tick className={cn('size-3.5', m.seen && 'text-primary')} aria-hidden /><span className="sr-only">{m.seen ? 'Seen' : 'Sent'}</span></> : null}
                </p>
            </div>
        </div>
    );
}

function Composer() {
    const send = useSendSupportMessage();
    const [text, setText] = useState('');
    const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
    const [problem, setProblem] = useState<string | null>(null);
    const input = useRef<HTMLInputElement>(null);
    /** Belongs to exactly this text and photo: trying again after a lost answer saves nothing twice. */
    const attempt = useRef<{ text: string; file: File | null; key: string } | null>(null);
    const body = text.trim();
    useLeaveWarning(!!body || !!photo);

    const photoUrl = photo?.url;
    useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl); }, [photoUrl]);

    const choose = (file: File | undefined) => {
        if (!file) return;
        if (!PHOTO_TYPES.includes(file.type)) { setProblem('Please choose a JPG, PNG or WEBP picture.'); return; }
        if (file.size > MAX_PHOTO) { setProblem('Please choose a picture under 5 MB.'); return; }
        setProblem(null);
        setPhoto({ file, url: URL.createObjectURL(file) });
    };
    const submit = () => {
        if ((!body && !photo) || send.isPending) return;
        const file = photo?.file ?? null;
        if (attempt.current?.text !== body || attempt.current.file !== file) attempt.current = { text: body, file, key: crypto.randomUUID() };
        setProblem(null);
        send.mutate({ body, photo: file, key: attempt.current.key }, {
            onSuccess: () => { attempt.current = null; setText(''); setPhoto(null); },
            onError: (error) => setProblem(`Not sent. ${wordsOf(error)}`),
        });
    };

    return (
        <div className="flex flex-col gap-2 border-t border-border p-3">
            {problem ? <p role="alert" className="flex items-center gap-2 text-[13px]"><AlertCircle className="size-4 shrink-0 text-destructive" aria-hidden /> {problem}</p> : null}
            {photo ? (
                <div className="relative w-fit">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.url} alt="Picture to send" className="h-20 rounded-md object-cover" />
                    <button type="button" aria-label="Remove picture" disabled={send.isPending} onClick={() => setPhoto(null)}
                        className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full bg-foreground text-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                        <X className="size-3.5" aria-hidden />
                    </button>
                </div>
            ) : null}
            <div className="flex items-end gap-1.5 sm:gap-2">
                <input ref={input} type="file" accept={PHOTO_TYPES.join(',')} className="hidden" aria-label="Picture" onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ''; }} />
                <Popover>
                    <PopoverTrigger asChild>
                        <Button size="icon" variant="ghost" className="size-9 shrink-0" aria-label="Emoji" disabled={send.isPending}><Smile className="size-4.5" /></Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="grid w-auto grid-cols-6 gap-1 p-2">
                        {EMOJIS.map((e) => (
                            <button key={e} type="button" className="grid size-9 place-items-center rounded-md text-[18px] hover:bg-muted"
                                onClick={() => setText((t) => (t.length + e.length > MAX_TEXT ? t : t + e))}>{e}</button>
                        ))}
                    </PopoverContent>
                </Popover>
                <Button size="icon" variant="ghost" className="size-9 shrink-0" aria-label="Add a picture" disabled={send.isPending} onClick={() => input.current?.click()}><ImagePlus className="size-4.5" /></Button>
                <Textarea
                    value={text} rows={1} maxLength={MAX_TEXT} readOnly={send.isPending} aria-label={`Message to ${APP_NAME} Support Team`} placeholder="Type a message..."
                    className="[field-sizing:content] max-h-36 min-h-9 min-w-0 flex-1 resize-none py-1.5 placeholder:whitespace-nowrap"
                    onChange={(e) => { setText(e.target.value); setProblem(null); }}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }}
                />
                <Button size="icon" className="size-9 shrink-0 rounded-full" aria-label="Send" disabled={(!body && !photo) || send.isPending} onClick={submit}>
                    {send.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                </Button>
            </div>
        </div>
    );
}
