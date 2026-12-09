'use client';

/**
 * The mobile app home screen, drawn from a Home Screen Template: the template's
 * image on top, then names, date, countdown and the menu grid in the
 * template's OWN colours. Same drawing as the admin's live preview, so what the
 * admin designs and what the client picks look the same.
 *
 * `size="sm"` is the card thumbnail; `"md"` is the side panel.
 */

import {
    BookOpen, CalendarDays, Images, MailCheck, MapPin, Users, MessageCircle, Phone, ImageOff,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { DynamicIcon } from '@/components/common/dynamic-icon';
import { mediaUrl } from '@/lib/media-url';
import type { TemplateColor } from '@/hooks/use-home-screen-templates';

const MENUS = [
    { label: 'Our Story', Icon: BookOpen },
    { label: 'Events', Icon: CalendarDays },
    { label: 'Media', Icon: Images },
    { label: 'RSVP', Icon: MailCheck },
    { label: 'Venue', Icon: MapPin },
    { label: 'Family', Icon: Users },
    { label: 'Messages', Icon: MessageCircle },
    { label: 'Contact', Icon: Phone },
];

/** One menu tile on the home screen: the event's real menu, with its admin icon. */
export interface PreviewMenu {
    id: number | string;
    name: string;
    icon?: string | null;
}

/**
 * How the screen is split so EVERY menu fits without scrolling: more menus →
 * a shorter image, smaller tiles, and 5 columns past 16.
 */
const fitFor = (count: number) =>
    count <= 8 ? { image: '50%', cols: 4, tile: 'h-7 w-7', icon: 'size-3.5', label: 'text-[7px]', gapY: 'gap-y-1.5' }
        : count <= 12 ? { image: '40%', cols: 4, tile: 'h-6 w-6', icon: 'size-3', label: 'text-[6.5px]', gapY: 'gap-y-1' }
            : count <= 16 ? { image: '32%', cols: 4, tile: 'h-6 w-6', icon: 'size-3', label: 'text-[6px]', gapY: 'gap-y-1' }
                : { image: '28%', cols: 5, tile: 'h-5 w-5', icon: 'size-2.5', label: 'text-[5.5px]', gapY: 'gap-y-0.5' };

const COUNTDOWN = [
    { value: '25', label: 'Days' },
    { value: '12', label: 'Hrs' },
    { value: '30', label: 'Mins' },
    { value: '15', label: 'Secs' },
];

/**
 * The real time left to `eventAt` ("YYYY-MM-DD" or "YYYY-MM-DDTHH:MM"), as the
 * app shows it. Without a date (template pickers) the sample numbers stay —
 * before, the wizard also showed the sample "25 Days" for any date (2026-12-09).
 */
const countdownTo = (eventAt?: string) => {
    if (!eventAt) return COUNTDOWN;
    const at = new Date(eventAt.length <= 10 ? `${eventAt}T00:00` : eventAt).getTime();
    if (Number.isNaN(at)) return COUNTDOWN;
    let s = Math.max(0, Math.floor((at - Date.now()) / 1000));
    const d = Math.floor(s / 86400); s -= d * 86400;
    const h = Math.floor(s / 3600); s -= h * 3600;
    const m = Math.floor(s / 60); s -= m * 60;
    const two = (n: number) => String(n).padStart(2, '0');
    return [
        { value: String(d), label: 'Days' },
        { value: two(h), label: 'Hrs' },
        { value: two(m), label: 'Mins' },
        { value: two(s), label: 'Secs' },
    ];
};

export function HomeScreenPreview({
    imageUrl,
    colors,
    title = 'Emma & David',
    subtitle = 'Are getting married',
    date = '25 Jan 2026',
    eventAt,
    size = 'md',
    menus,
    className,
}: {
    imageUrl: string | null | undefined;
    colors: TemplateColor[];
    title?: string;
    subtitle?: string;
    date?: string;
    /** Event start for the countdown; omitted = sample numbers. */
    eventAt?: string;
    size?: 'sm' | 'md';
    /** The event's menus in their order; omitted → a sample set. */
    menus?: PreviewMenu[];
    className?: string;
}) {
    const has = (key: TemplateColor['key']) => colors.some((c) => c.key === key);
    const pick = (key: TemplateColor['key']) => colors.find((c) => c.key === key)?.hex;
    const primary = pick('primary') || '#4F46E5';
    // A role the template doesn't define falls back to its own palette.
    const secondary = has('secondary') ? pick('secondary')! : `${primary}22`;
    const accent = has('accent') ? pick('accent')! : primary;
    const background = has('background') ? pick('background')! : '#FFFFFF';
    const text = has('text') ? pick('text')! : '#1F2937';
    const src = mediaUrl(imageUrl);
    const sm = size === 'sm';
    const list: PreviewMenu[] = menus?.length
        ? menus
        : MENUS.map((m) => ({ id: m.label, name: m.label, icon: null }));
    const fit = fitFor(list.length);
    const sampleIcon = (name: string) => MENUS.find((m) => m.label === name)?.Icon;

    return (
        <div
            className={cn(
                'shrink-0 bg-neutral-900 shadow-lg',
                sm ? 'w-[120px] rounded-[1.3rem] border-[5px] border-neutral-900' : 'w-[210px] rounded-[2rem] border-[8px] border-neutral-900',
                className,
            )}
        >
            <div
                className={cn('relative flex aspect-[9/19] flex-col overflow-hidden', sm ? 'rounded-[0.95rem]' : 'rounded-[1.5rem]')}
                style={{ backgroundColor: background }}
            >
                <span
                    className={cn(
                        'absolute left-1/2 z-10 -translate-x-1/2 rounded-full bg-neutral-900',
                        sm ? 'top-1 h-2 w-10' : 'top-1.5 h-3.5 w-16',
                    )}
                />

                {/* image */}
                <div className="relative w-full shrink-0" style={{ height: fit.image }}>
                    {src ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                        <div className="flex h-full w-full items-center justify-center" style={{ backgroundColor: secondary }}>
                            <ImageOff className={sm ? 'h-4 w-4' : 'h-6 w-6'} style={{ color: primary }} />
                        </div>
                    )}
                    <div
                        className="absolute inset-x-0 bottom-0 h-1/3"
                        style={{ backgroundImage: `linear-gradient(to bottom, transparent, ${background})` }}
                    />
                </div>

                {/* content */}
                <div className={cn('flex min-h-0 flex-1 flex-col items-center text-center', sm ? '-mt-3 px-1.5' : '-mt-5 px-3')}>
                    <p
                        className={cn('relative w-full break-words font-serif font-bold leading-tight', sm ? 'text-[9.5px]' : 'text-[15px]')}
                        style={{ color: primary }}
                    >
                        {title}
                    </p>
                    <p className={cn('uppercase tracking-wide', sm ? 'text-[5px]' : 'text-[8px]')} style={{ color: text }}>
                        {subtitle}
                    </p>
                    <span
                        className={cn('rounded-full border font-semibold', sm ? 'mt-0.5 px-1.5 text-[5.5px]' : 'mt-1.5 px-3 py-0.5 text-[9px]')}
                        style={{ borderColor: accent, color: text }}
                    >
                        {date}
                    </span>

                    <div className={cn('grid w-full grid-cols-4', sm ? 'mt-1 gap-0.5' : 'mt-2 gap-1')}>
                        {countdownTo(eventAt).map((c) => (
                            <div key={c.label} className="flex flex-col items-center">
                                <span className={cn('font-bold leading-none', sm ? 'text-[7.5px]' : 'text-[12px]')} style={{ color: text }}>
                                    {c.value}
                                </span>
                                <span className={sm ? 'text-[4.5px]' : 'text-[7.5px]'} style={{ color: text, opacity: 0.7 }}>
                                    {c.label}
                                </span>
                            </div>
                        ))}
                    </div>

                    <span className={cn('h-px w-3/4', sm ? 'my-1' : 'my-2')} style={{ backgroundColor: accent, opacity: 0.5 }} />

                    <div
                        className={cn('grid w-full', sm ? 'gap-x-0.5 gap-y-0.5' : cn('gap-x-1', fit.gapY))}
                        style={{ gridTemplateColumns: `repeat(${fit.cols}, minmax(0, 1fr))` }}
                    >
                        {list.map((m) => {
                            const Sample = sampleIcon(m.name);
                            return (
                                <div key={m.id} className="flex min-w-0 flex-col items-center" title={m.name}>
                                    <span
                                        className={cn('flex items-center justify-center', sm ? 'h-4 w-4 rounded' : cn(fit.tile, 'rounded-lg'))}
                                        style={{ backgroundColor: secondary, border: `1px solid ${accent}55` }}
                                    >
                                        {m.icon ? (
                                            <DynamicIcon name={m.icon} color={primary} className={sm ? 'size-2' : fit.icon} />
                                        ) : Sample ? (
                                            <Sample className={sm ? 'h-2 w-2' : fit.icon} style={{ color: primary }} />
                                        ) : (
                                            <span className={cn('font-bold leading-none', sm ? 'text-[5px]' : 'text-[8px]')} style={{ color: primary }}>
                                                {m.name.slice(0, 1).toUpperCase()}
                                            </span>
                                        )}
                                    </span>
                                    <span className={cn('w-full truncate', sm ? 'text-[4px]' : fit.label)} style={{ color: text }}>
                                        {m.name}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
}
