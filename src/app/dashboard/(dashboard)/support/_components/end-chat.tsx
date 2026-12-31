'use client';

import { useState } from 'react';
import { AlertCircle, CircleCheck, Loader2, Star } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useEndSupportChat, useSupportFeedback, type SupportEnded } from '@/hooks/use-support-chat';
import { ApiError } from '@/lib/api-client';
import { APP_NAME } from '@/lib/brand';
import { cn } from '@/lib/utils';

const STARS = [1, 2, 3, 4, 5] as const;
const STAR_WORDS = ['', 'Very poor', 'Poor', 'Okay', 'Good', 'Very good'];
const MAX_COMMENT = 500;
const wordsOf = (error: unknown) => (error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');

function Problem({ error }: { error: unknown }) {
    return error ? <p role="alert" className="flex items-center gap-2 text-[13px]"><AlertCircle className="size-4 shrink-0 text-destructive" aria-hidden /> {wordsOf(error)}</p> : null;
}

/** The button at the top right of the chat, with its question. */
export function EndChat() {
    const [open, setOpen] = useState(false);
    const end = useEndSupportChat();
    return (
        <>
            <Button variant="outline" size="sm" className="h-9 shrink-0 max-sm:h-11" onClick={() => { end.reset(); setOpen(true); }}><CircleCheck className="size-4" /> End chat</Button>
            <Dialog open={open} onOpenChange={(o) => { if (!end.isPending) setOpen(o); }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>End this chat?</DialogTitle>
                        <DialogDescription>Your request will be marked as resolved. Your messages stay here, and you can write again at any time.</DialogDescription>
                    </DialogHeader>
                    <Problem error={end.error} />
                    <DialogFooter>
                        <Button variant="outline" className="max-sm:h-11" disabled={end.isPending} onClick={() => setOpen(false)}>Keep chatting</Button>
                        <Button className="max-sm:h-11" disabled={end.isPending} onClick={() => end.mutate(undefined, { onSuccess: () => setOpen(false) })}>
                            {end.isPending ? <Loader2 className="size-3.5 animate-spin" /> : null} End chat
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

/** Above the message box while the chat is ended. The question opens by itself once; closed with X it waits here. */
export function EndedNote({ ended }: { ended: SupportEnded }) {
    const [closed, setClosed] = useState<number | null>(null);
    const asked = ended.feedback === 'pending';
    return (
        <div role="status" className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border bg-muted/50 px-4 py-2.5 text-[13px]">
            <p className="flex min-w-0 items-center gap-2">
                <CircleCheck className="size-4 shrink-0 text-success-ink" aria-hidden />
                <span>{ended.by === 'team' ? `${APP_NAME} Support Team ended this chat.` : 'You ended this chat.'} To start a new request, write a message.</span>
            </p>
            {asked ? <Button variant="outline" size="sm" className="h-9 max-sm:h-11" onClick={() => setClosed(null)}><Star className="size-3.5" /> Give feedback</Button> : null}
            {asked ? <Feedback key={ended.id} id={ended.id} open={closed !== ended.id} onClose={() => setClosed(ended.id)} /> : null}
        </div>
    );
}

function Feedback({ id, open, onClose }: { id: number; open: boolean; onClose: () => void }) {
    const save = useSupportFeedback(id);
    const [rating, setRating] = useState(0);
    const [comment, setComment] = useState('');
    return (
        <Dialog open={open} onOpenChange={(o) => { if (!o && !save.isPending) onClose(); }}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>How was our support?</DialogTitle>
                    <DialogDescription>Your answer helps the {APP_NAME} team do better.</DialogDescription>
                </DialogHeader>
                <fieldset disabled={save.isPending} className="flex flex-col items-center gap-1">
                    <legend className="sr-only">Stars</legend>
                    <div className="flex">
                        {STARS.map((n) => (
                            <label key={n} className="grid size-11 cursor-pointer place-items-center rounded-md has-focus-visible:ring-2 has-focus-visible:ring-ring">
                                <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
                                <Star className={cn('size-7', n <= rating ? 'fill-primary text-primary' : 'text-muted-foreground')} aria-hidden />
                                <span className="sr-only">{n} {n === 1 ? 'star' : 'stars'}, {STAR_WORDS[n]}</span>
                            </label>
                        ))}
                    </div>
                    <p className="min-h-5 text-[13px] text-muted-foreground" aria-hidden>{STAR_WORDS[rating] || 'Choose 1 to 5 stars'}</p>
                </fieldset>
                <Textarea
                    value={comment} maxLength={MAX_COMMENT} rows={3} readOnly={save.isPending} aria-label="Comment (optional)" placeholder="Anything you want to tell us? (optional)"
                    onChange={(e) => setComment(e.target.value)}
                />
                <Problem error={save.error} />
                <DialogFooter>
                    <Button variant="outline" className="max-sm:h-11" disabled={save.isPending} onClick={() => save.mutate({ skip: true })}>Skip</Button>
                    <Button className="max-sm:h-11" disabled={!rating || save.isPending} onClick={() => save.mutate({ rating, comment })}>
                        {save.isPending ? <Loader2 className="size-3.5 animate-spin" /> : null} Send feedback
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
