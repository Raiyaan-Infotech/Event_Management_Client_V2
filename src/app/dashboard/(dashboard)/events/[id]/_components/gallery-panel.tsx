"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, ChevronLeft, ChevronRight, Eye, Film, ImagePlus, Loader2, Music, Video, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { mediaUrl } from "@/lib/media-url";
import { useReplaceGalleryCover, useUpdateGalleryItem, useUploadShort, type GalleryCategory, type GalleryItem } from "@/hooks/use-event-modules";
import { SwitchRow } from "./module-ui";

/**
 * Gallery popups used by the Gallery board (gallery-board.tsx): View Full
 * Screen, Edit Media and Upload Short. The old category list screen that
 * used to live here was removed (2026-12-19, unused since the board replaced it).
 */

const mb = (bytes: number) => Math.round((bytes / (1024 * 1024)) * 10) / 10;
const SHORT_MAX_SECONDS = 60;
const SHORT_MAX_BYTES = 10 * 1024 * 1024;
/** A longer video may be sent to be TRIMMED on the server (the cut must fit SHORT_MAX_BYTES). */
const SHORT_SOURCE_MAX_BYTES = 50 * 1024 * 1024;
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

/** View Full Screen: the whole photo, or the video playing; ‹ › and the arrow keys. */
export function MediaViewer({
    items, index, onIndex, onClose,
}: { items: GalleryItem[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
    const item = items[index];
    const go = (by: -1 | 1) => {
        const to = index + by;
        if (to >= 0 && to < items.length) onIndex(to);
    };
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent
                className="max-w-4xl gap-3 p-4 sm:max-w-4xl"
                onKeyDown={(e) => { if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1); }}
            >
                <DialogHeader>
                    <DialogTitle className="text-[13px]">{index + 1} of {items.length}{item.title ? ` · ${item.title}` : ""}</DialogTitle>
                    <DialogDescription className="sr-only">Full-size view of this gallery item.</DialogDescription>
                </DialogHeader>
                <div className="relative grid min-h-[240px] place-items-center overflow-hidden rounded-md bg-black">
                    {item.type === "video"
                        ? <video src={mediaUrl(item.url)} poster={mediaUrl(item.thumbnail_url) ?? undefined} controls autoPlay playsInline className="max-h-[75vh] w-auto max-w-full" />
                        // eslint-disable-next-line @next/next/no-img-element
                        : <img src={mediaUrl(item.url)} alt="" className="max-h-[75vh] w-auto max-w-full object-contain" />}
                    {index > 0 && (
                        <Button size="icon" variant="secondary" className="absolute left-2 top-1/2 size-9 -translate-y-1/2 rounded-full" aria-label="Previous" onClick={() => go(-1)}>
                            <ChevronLeft className="size-5" />
                        </Button>
                    )}
                    {index < items.length - 1 && (
                        <Button size="icon" variant="secondary" className="absolute right-2 top-1/2 size-9 -translate-y-1/2 rounded-full" aria-label="Next" onClick={() => go(1)}>
                            <ChevronRight className="size-5" />
                        </Button>
                    )}
                </div>
                {item.description && <p className="text-[12.5px] text-muted-foreground">{item.description}</p>}
            </DialogContent>
        </Dialog>
    );
}

/** Edit Media: Show in Event App; a video's / short's Title, Description and Change Cover. */
export function EditMediaDialog({ eventId, item, onClose }: { eventId: number; item: GalleryItem; onClose: () => void }) {
    const update = useUpdateGalleryItem(eventId);
    const replaceCover = useReplaceGalleryCover(eventId);
    const coverRef = useRef<HTMLInputElement>(null);
    const [show, setShow] = useState(item.show_in_app);
    const [title, setTitle] = useState(item.title ?? "");
    const [description, setDescription] = useState(item.description ?? "");
    const isVideo = item.type === "video";

    const save = () => {
        if (isVideo && item.is_short && !title.trim()) return toast.error("Please enter a title for the short.");
        update.mutate(
            { id: item.id, data: { show_in_app: show, ...(isVideo ? { title: title.trim() || null, description: description.trim() || null } : {}) } },
            { onSuccess: () => { toast.success("Media updated"); onClose(); } },
        );
    };

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Edit Media</DialogTitle>
                    <DialogDescription className="sr-only">Edit</DialogDescription>
                </DialogHeader>
                <div className="relative mx-auto aspect-video w-full max-w-[320px] overflow-hidden rounded-md bg-muted">
                    {item.type === "image" || item.thumbnail_url
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={mediaUrl(item.thumbnail_url || item.url)} alt="" className="h-full w-full object-cover" />
                        : <span className="grid h-full place-items-center text-muted-foreground"><Video className="size-8" /></span>}
                </div>
                {isVideo && (
                    <>
                        <input ref={coverRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) replaceCover.mutate({ id: item.id, file: f }); }} />
                        <Button variant="outline" size="sm" className="mx-auto" disabled={replaceCover.isPending} onClick={() => coverRef.current?.click()}>
                            {replaceCover.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />} Change Cover
                        </Button>
                        <div className="flex flex-col gap-1.5">
                            <Label className="text-[12.5px]">Title {item.is_short && <span className="text-destructive">*</span>}</Label>
                            <Input value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <Label className="text-[12.5px]">Description</Label>
                            <Textarea value={description} maxLength={500} rows={2} onChange={(e) => setDescription(e.target.value)} />
                        </div>
                    </>
                )}
                <div className="rounded-lg border border-border px-3">
                    <SwitchRow id={`media-show-${item.id}`} label="Show in Event App" hint="Off: guests do not see it" checked={show} onChange={setShow} />
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button disabled={update.isPending} onClick={save}>Save</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/* ── Upload Short ───────────────────────────────────────────────────────── */

export function ShortDialog({
    eventId, category, categories, onClose, onViewGallery,
}: {
    eventId: number; category: GalleryCategory; categories: GalleryCategory[];
    onClose: () => void; onViewGallery: (c: GalleryCategory | null) => void;
}) {
    const upload = useUploadShort(eventId);
    const videoRef = useRef<HTMLInputElement>(null);
    const musicRef = useRef<HTMLInputElement>(null);
    const coverRef = useRef<HTMLInputElement>(null);
    const [video, setVideo] = useState<{ file: File; url: string; seconds: number } | null>(null);
    /** The part kept, in seconds of the original (as the app's Trim Short). */
    const [trim, setTrim] = useState<[number, number]>([0, 0]);
    const previewRef = useRef<HTMLVideoElement>(null);
    const [mute, setMute] = useState(false);
    const [music, setMusic] = useState<File | null>(null);
    const [musicStart, setMusicStart] = useState("0");
    const [cover, setCover] = useState<{ file: File; url: string } | null>(null);
    const [albumId, setAlbumId] = useState(String(category.id));
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [tried, setTried] = useState(false);
    const [done, setDone] = useState(false);

    const pickVideo = (file: File | undefined) => {
        if (!file) return;
        if (file.size > SHORT_SOURCE_MAX_BYTES) return toast.error(`Please choose a video of ${mb(SHORT_SOURCE_MAX_BYTES)} MB or smaller. This file is ${mb(file.size)} MB.`);
        const url = URL.createObjectURL(file);
        const probe = document.createElement("video");
        probe.preload = "metadata";
        probe.onloadedmetadata = () => {
            // Shorts are vertical, as the server checks.
            if (probe.videoWidth && probe.videoHeight && probe.videoWidth > probe.videoHeight) {
                URL.revokeObjectURL(url);
                toast.error("Shorts must be a vertical (portrait) video.");
                return;
            }
            const seconds = Math.round(probe.duration || 0);
            setVideo({ file, url, seconds });
            // Up to a minute is kept; a longer video starts with its first minute.
            setTrim([0, Math.min(seconds, SHORT_MAX_SECONDS)]);
        };
        probe.onerror = () => toast.error("That video could not be read. Please choose an MP4, WebM or MOV video.");
        probe.src = url;
    };

    const reset = () => {
        setVideo(null); setTrim([0, 0]); setMute(false); setMusic(null); setMusicStart("0"); setCover(null);
        setTitle(""); setDescription(""); setTried(false); setDone(false);
    };

    const submit = () => {
        setTried(true);
        if (!video || !title.trim()) return toast.error("Please choose a video and enter a title.");
        const album = categories.find((c) => String(c.id) === albumId);
        const [from, to] = trim;
        if (to - from > SHORT_MAX_SECONDS + 0.5) return toast.error("A short can be up to 1 minute. Please choose a shorter part.");
        const trimmed = from > 0 || to < video.seconds;
        if (!trimmed && video.file.size > SHORT_MAX_BYTES) {
            return toast.error(`Shorts must be ${mb(SHORT_MAX_BYTES)} MB or smaller. Trim it to a shorter part.`);
        }
        upload.mutate({
            file: video.file, music, musicStart: Number(musicStart) || 0, mute, cover: cover?.file ?? null,
            trimStart: trimmed ? from : undefined, trimEnd: trimmed ? to : undefined,
            title: title.trim(), description: description.trim() || undefined,
            categoryId: album && !album.is_default ? album.id : undefined,
        }, { onSuccess: () => setDone(true) });
    };

    if (done) {
        const album = categories.find((c) => String(c.id) === albumId) ?? null;
        return (
            <Dialog open onOpenChange={(o) => !o && onClose()}>
                <DialogContent className="sm:max-w-md">
                    <div className="flex flex-col items-center gap-3 py-4 text-center">
                        <CheckCircle2 className="size-16 text-success" />
                        <DialogTitle className="text-[18px]">Upload Successful</DialogTitle>
                        <DialogDescription>Your short has been added to {album?.name ?? "the gallery"}.</DialogDescription>
                        <div className="mt-2 grid w-full gap-2">
                            <Button onClick={() => onViewGallery(album)}>View Media</Button>
                            <Button variant="outline" onClick={reset}>Upload More</Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        );
    }

    return (
        <Dialog open onOpenChange={(o) => !o && !upload.isPending && onClose()}>
            <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Upload Short</DialogTitle>
                    <DialogDescription>A video of up to 1 minute ({mb(SHORT_MAX_BYTES)} MB).</DialogDescription>
                </DialogHeader>
                <input ref={videoRef} type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden"
                    onChange={(e) => { pickVideo(e.target.files?.[0]); e.target.value = ""; }} />
                {video ? (
                    <div className="flex flex-col gap-2">
                        <video
                            ref={previewRef} src={video.url} controls muted={mute || !!music}
                            className="mx-auto max-h-[300px] rounded-lg bg-black"
                            // The preview plays only the kept part, in a loop.
                            onLoadedMetadata={(e) => { e.currentTarget.currentTime = trim[0]; }}
                            onTimeUpdate={(e) => {
                                const v = e.currentTarget;
                                if (v.currentTime < trim[0] || v.currentTime > trim[1]) v.currentTime = trim[0];
                            }}
                        />
                        <div className="flex items-center justify-between text-[12px] text-muted-foreground">
                            <span>{clock(video.seconds)} · {mb(video.file.size)} MB</span>
                            <button type="button" className="text-primary" onClick={() => videoRef.current?.click()}>Change Video</button>
                        </div>
                        <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
                            <div className="flex items-center justify-between">
                                <p className="text-[13px] font-medium">Trim Short</p>
                                <span className={cn("text-[12px] font-semibold", trim[1] - trim[0] > SHORT_MAX_SECONDS ? "text-destructive" : "text-primary")}>
                                    {clock(trim[0])} – {clock(trim[1])} · {Math.round(trim[1] - trim[0])}s kept
                                </span>
                            </div>
                            <TrimBar
                                duration={video.seconds} value={trim} maxLen={SHORT_MAX_SECONDS}
                                onChange={(v) => { setTrim(v); if (previewRef.current) previewRef.current.currentTime = v[0]; }}
                            />
                            <p className="text-[11.5px] text-muted-foreground">Up to 1 minute. Drag the handles to choose the part to keep.</p>
                        </div>
                        <label className="flex items-center gap-2 text-[12.5px]">
                            <Checkbox checked={mute} disabled={!!music} onCheckedChange={(v) => setMute(v === true)} /> Remove Audio
                        </label>
                    </div>
                ) : (
                    <button type="button" onClick={() => videoRef.current?.click()}
                        className={cn("flex h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border text-muted-foreground hover:bg-muted", tried && !video && "border-destructive")}>
                        <Film className="size-6" /> <span className="text-[12.5px]">Pick a video</span>
                    </button>
                )}

                <div className="flex flex-col gap-1.5 rounded-lg border border-border p-3">
                    <p className="text-[13px] font-medium">Add Background Music</p>
                    <p className="text-[11.5px] text-muted-foreground">Optional. It replaces the clip&apos;s own sound.</p>
                    <input ref={musicRef} type="file" accept="audio/*" className="hidden"
                        onChange={(e) => { setMusic(e.target.files?.[0] ?? null); e.target.value = ""; }} />
                    <div className="flex items-center gap-2">
                        <Button type="button" size="sm" variant="outline" onClick={() => musicRef.current?.click()}><Music className="size-3.5" /> {music ? "Change Music" : "Choose Music"}</Button>
                        {music && <span className="min-w-0 flex-1 truncate text-[12px]">{music.name}</span>}
                        {music && <Button size="icon" variant="ghost" className="relative size-9 tap-area sm:size-7" aria-label="Remove music" onClick={() => setMusic(null)}><X className="size-3.5" /></Button>}
                    </div>
                    {music && (
                        <div className="flex items-center gap-2 text-[12px]">
                            <Label className="text-[12px]">Music starts at (seconds)</Label>
                            <Input type="number" min={0} max={3600} value={musicStart} onChange={(e) => setMusicStart(e.target.value)} className="h-8 w-24" />
                        </div>
                    )}
                </div>

                <div className="flex flex-col gap-1.5">
                    <Label className="text-[12.5px]">Cover</Label>
                    <input ref={coverRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setCover({ file: f, url: URL.createObjectURL(f) }); }} />
                    <div className="flex items-center gap-3">
                        <div className="grid h-16 w-12 place-items-center overflow-hidden rounded-md border border-border bg-muted text-muted-foreground">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            {cover ? <img src={cover.url} alt="" className="h-full w-full object-cover" /> : <Eye className="size-4" />}
                        </div>
                        <Button type="button" size="sm" variant="outline" onClick={() => coverRef.current?.click()}>{cover ? "Edit Cover" : "Choose Cover"}</Button>
                        {cover && <Button type="button" size="sm" variant="ghost" onClick={() => setCover(null)}>Use first frame</Button>}
                    </div>
                </div>
                <div className="flex flex-col gap-1.5">
                    <Label className="text-[12.5px]">Album</Label>
                    <Select value={albumId} onValueChange={setAlbumId}>
                        <SelectTrigger className="h-9 text-[13px]"><SelectValue /></SelectTrigger>
                        <SelectContent>{categories.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
                    </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                    <Label className="text-[12.5px]">Title <span className="text-destructive">*</span></Label>
                    <Input value={title} maxLength={150} placeholder="Enter a title" onChange={(e) => setTitle(e.target.value)} className={cn(tried && !title.trim() && "border-destructive")} />
                </div>
                <div className="flex flex-col gap-1.5">
                    <Label className="text-[12.5px]">Description</Label>
                    <Textarea value={description} maxLength={500} rows={2} placeholder="Say something about this short" onChange={(e) => setDescription(e.target.value)} />
                </div>
                <DialogFooter>
                    <Button variant="outline" disabled={upload.isPending} onClick={onClose}>Cancel</Button>
                    <Button disabled={upload.isPending} onClick={submit}>
                        {upload.isPending ? <><Loader2 className="size-3.5 animate-spin" /> Uploading…</> : "Upload Short"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/**
 * The trim bar: a strip over the whole video with the kept part marked; drag
 * either handle (at most `maxLen` seconds — moving one end past it pulls the
 * other along, as the app's trim).
 */
function TrimBar({
    duration, value, maxLen, onChange,
}: { duration: number; value: [number, number]; maxLen: number; onChange: (v: [number, number]) => void }) {
    const [from, to] = value;
    const pct = (s: number) => (duration > 0 ? (s / duration) * 100 : 0);
    const setFrom = (v: number) => {
        const f = Math.min(Math.max(0, v), to - 1);
        onChange([f, to - f > maxLen ? f + maxLen : to]);
    };
    const setTo = (v: number) => {
        const t = Math.max(Math.min(duration, v), from + 1);
        onChange([t - from > maxLen ? t - maxLen : from, t]);
    };
    return (
        <div className="relative h-10">
            <div className="absolute inset-x-0 top-1/2 h-8 -translate-y-1/2 rounded-md bg-muted" />
            <div
                className="absolute top-1/2 h-8 -translate-y-1/2 rounded-md border-2 border-primary bg-primary/15"
                style={{ left: `${pct(from)}%`, width: `${pct(to) - pct(from)}%` }}
            />
            <input
                type="range" min={0} max={duration} step={1} value={from} aria-label="Trim start"
                onChange={(e) => setFrom(Number(e.target.value))}
                className="trim-handle pointer-events-none absolute inset-0 h-10 w-full appearance-none bg-transparent"
            />
            <input
                type="range" min={0} max={duration} step={1} value={to} aria-label="Trim end"
                onChange={(e) => setTo(Number(e.target.value))}
                className="trim-handle pointer-events-none absolute inset-0 h-10 w-full appearance-none bg-transparent"
            />
        </div>
    );
}
