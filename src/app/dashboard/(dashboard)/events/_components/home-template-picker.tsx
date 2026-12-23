'use client';

/**
 * Create Event → Step 1 → "Select Event Theme" (Organizer theme designs, 2026-12-11).
 *
 * Themes come from the admin's Mobile App → Home Screen Themes (active ones shown
 * to organizers, for the picked event category). Each card is the theme's
 * screenshot in a phone, its Theme ID, category, status and description.
 *
 *   Preview       opens the Theme Preview popup ("Choose This Theme" picks it)
 *   Select Theme  picks it (saved on the event as home_screen_template_id)
 *
 * The wizard requires a theme on this step whenever the category has any.
 *
 * Home Screen Theme Type (Jamal's mockup, 2026-12-12): Single Screen = one home screen
 * for the whole event; Multi Screen = a different home screen for each event day. The
 * list shows only themes of the chosen type; a Multi Day theme card always shows its
 * Day 1 screenshot, and the phone preview on the right switches days with the date
 * dropdown and arrows — only as many days as the event has (a 3-day event: Days 1–3).
 * Multi Screen is off for a one-day event; a Multi Day theme with fewer day designs
 * than the event has days cannot be picked (the server refuses it too).
 *
 * 7-day themes (Jamal, 2026-12-12): every Multi Day theme has 7 day designs and an event
 * runs 1–7 days. A shorter event picks WHICH designs it uses, one per event day, under
 * "Choose Your Day Designs" — a 3-day event can take designs 2, 5 and 7. Saved on the
 * event as `home_day_order` ([2, 5, 7]); the app shows design 2 on Day 1, and so on.
 *
 * The default theme is picked already (2026-12-23): the category's own default, else the one
 * for all categories. Multi Screen is off while there is no Multi Day theme, so an event of
 * several days gets a Single Day theme, shown on every day.
 */

import { useEffect, useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faCheck, faCircleCheck, faCircleInfo, faEye, faMagnifyingGlass, faRing, faImage,
    faChevronLeft, faChevronRight, faCalendarDays,
} from '@fortawesome/free-solid-svg-icons';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { mediaUrl } from '@/lib/media-url';
import { formatDate } from '@/lib/format';
import {
    eventDayCount, themeUnfitReason, useHomeScreenTemplates, type HomeScreenTemplate,
} from '@/hooks/use-home-screen-templates';

type ScreenType = 'single' | 'multi';

/** The date of event day `day` (1-based), as YYYY-MM-DD. */
const dayDate = (start: string | undefined, day: number) => {
    if (!start) return '';
    const d = new Date(`${start.slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return '';
    d.setUTCDate(d.getUTCDate() + day - 1);
    return d.toISOString().slice(0, 10);
};

type SortKey = 'order' | 'newest' | 'oldest' | 'name';

const SORTS: { value: SortKey; label: string }[] = [
    { value: 'order', label: 'Recommended' },
    { value: 'newest', label: 'Newest First' },
    { value: 'oldest', label: 'Oldest First' },
    { value: 'name', label: 'Name (A–Z)' },
];

const sortThemes = (list: HomeScreenTemplate[], key: SortKey) => {
    const copy = [...list];
    if (key === 'newest') copy.sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')));
    else if (key === 'oldest') copy.sort((a, b) => String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')));
    else if (key === 'name') copy.sort((a, b) => a.name.localeCompare(b.name));
    return copy; // 'order' = the admin's display order, as served
};

export function HomeTemplatePicker({
    categoryId,
    categoryName,
    value,
    onChange,
    onPreselect,
    keepId,
    error,
    nextLabel = "Next",
    startDate,
    endDate,
    dayOrder,
    onDayOrderChange,
}: {
    categoryId: string;
    categoryName?: string;
    /** Selected theme id as a string; "" = none. */
    value: string;
    onChange: (id: string) => void;
    /** The default theme, picked for an event that has none yet. */
    onPreselect: (id: string) => void;
    /** The event's saved theme (edit): kept even if the admin has since hidden it. */
    keepId?: string;
    /** The wizard's "please pick a theme" flag. */
    error?: boolean;
    /** The button the success line points to: Next in Create Event, Save in Edit Event. */
    nextLabel?: string;
    /** The event's dates (YYYY-MM-DD): how many days it runs decides Single / Multi. */
    startDate?: string;
    endDate?: string;
    /** Multi Day: the design day (1–7) each event day uses, in order; null = 1, 2, 3… */
    dayOrder?: number[] | null;
    onDayOrderChange?: (order: number[] | null) => void;
}) {
    const { data, isLoading, isError } = useHomeScreenTemplates(categoryId);
    const allThemes = useMemo(() => data?.templates ?? [], [data]);
    const days = eventDayCount(startDate, endDate);
    const hasMulti = allThemes.some((t) => t.screen_type === 'multi');
    const multiAllowed = days >= 2 && hasMulti;

    // Theme type: the picked theme's own type; else Multi for a multi-day event.
    const [screenType, setScreenType] = useState<ScreenType | null>(null);
    const pickedType = allThemes.find((t) => String(t.id) === value)?.screen_type;
    const type: ScreenType = screenType ?? pickedType ?? (multiAllowed ? 'multi' : 'single');
    const themes = useMemo(() => allThemes.filter((t) => (t.screen_type || 'single') === type), [allThemes, type]);
    const chooseType = (next: ScreenType) => {
        if (next === 'multi' && !multiAllowed) return;
        setScreenType(next);
        setPreviewId(null);
        // A theme of the other type no longer applies.
        const cur = allThemes.find((t) => String(t.id) === value);
        if (cur && (cur.screen_type || 'single') !== next) onChange('');
    };

    const [search, setSearch] = useState('');
    const [sort, setSort] = useState<SortKey>('order');
    const [previewId, setPreviewId] = useState<number | null>(null);

    // A new category brings a new list: clear the search and the preview.
    const [lastCategoryId, setLastCategoryId] = useState(categoryId);
    if (lastCategoryId !== categoryId) {
        setLastCategoryId(categoryId);
        setSearch('');
        setPreviewId(null);
    }

    // A selection not in this category's list (category changed, theme switched off)
    // is cleared — except the event's own saved theme, which it keeps.
    useEffect(() => {
        if (!data || !value || value === keepId) return;
        if (!allThemes.some((t) => String(t.id) === value)) onChange('');
    }, [data, allThemes, value, keepId, onChange]);

    // Nothing picked yet: start with the default theme, unless the host chose a type it is not.
    const defaults = allThemes.filter((t) => Number(t.is_default) === 1 && !themeUnfitReason(t, days)
        && (!screenType || (t.screen_type || 'single') === screenType));
    const defaultId = (defaults.find((t) => t.event_category_id) ?? defaults[0])?.id;
    useEffect(() => {
        if (!value && defaultId) onPreselect(String(defaultId));
    }, [value, defaultId, onPreselect]);

    // Multi Day: keep one distinct design per event day. A missing or stale pick (the
    // theme or the dates changed) goes back to designs 1, 2, 3…; a Single theme has none.
    const selectedTheme = allThemes.find((t) => String(t.id) === value) ?? null;
    const designCount = selectedTheme?.screen_type === 'multi' ? (selectedTheme.day_images?.length ?? 0) : 0;
    const order = useMemo(() => validOrder(dayOrder, days, designCount), [dayOrder, days, designCount]);
    useEffect(() => {
        if (!onDayOrderChange || !data) return;
        if (!order) {
            if (dayOrder != null) onDayOrderChange(null);
        } else if (!sameList(order, dayOrder)) {
            onDayOrderChange(order);
        }
    }, [order, dayOrder, onDayOrderChange, data]);

    // The event day shown — shared by the "Choose Your Day Designs" tabs and the phone
    // preview, so picking Day 3 (or a design for it) shows Day 3 in the preview too.
    const [eventDay, setEventDay] = useState(1);

    const q = search.trim().toLowerCase();
    const shown = sortThemes(
        themes.filter((t) => !q || t.name.toLowerCase().includes(q) || String(t.theme_code ?? '').toLowerCase().includes(q)),
        sort,
    );
    const selected = selectedTheme;
    const previewed = allThemes.find((t) => t.id === previewId) ?? null;
    const label = categoryName || 'Event';

    return (
        <section className="min-w-0 border-t border-border pt-4">
            <h3 className="text-[18px] font-bold text-foreground">Home Screen Theme Type</h3>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">Choose how the app home screen will appear for your event.</p>

            <div className="mt-3 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Home Screen Theme Type">
                {([
                    ['single', 'Single Screen', 'One home screen for the entire event.'],
                    ['multi', 'Multi Screen', multiAllowed
                        ? `A different home screen for each event date, changing automatically. Your event has ${days} days.`
                        : days >= 2
                            ? 'Separate home screens for each event date. No theme has this yet.'
                            : 'Separate home screens for each event date. Your event is on one day, so this is not available.'],
                ] as const).map(([v, title, hint]) => {
                    const on = type === v;
                    const off = v === 'multi' && !multiAllowed;
                    return (
                        <button
                            key={v}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            disabled={off}
                            onClick={() => chooseType(v)}
                            className={cn(
                                'flex items-start gap-3 rounded-xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-55',
                                on ? 'border-2 border-primary bg-primary/5' : 'border-border bg-card hover:border-primary/50',
                            )}
                        >
                            <span className={cn('mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2', on ? 'border-primary' : 'border-muted-foreground/50')}>
                                {on ? <span className="h-2.5 w-2.5 rounded-full bg-primary" /> : null}
                            </span>
                            <span className="min-w-0">
                                <span className={cn('block text-[15px] font-bold', on ? 'text-primary' : 'text-foreground')}>{title}</span>
                                <span className="mt-0.5 block text-[12.5px] text-muted-foreground">{hint}</span>
                            </span>
                        </button>
                    );
                })}
            </div>

            <div className="mt-5 flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-[17px] font-bold text-foreground">Select a Theme <span className="text-destructive">*</span></h3>
                {!isLoading && !isError ? (
                    <span className="text-[12.5px] text-muted-foreground">{themes.length} Theme{themes.length === 1 ? '' : 's'} Found</span>
                ) : null}
            </div>

            {isLoading ? (
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                    {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-[250px] rounded-xl" />)}
                </div>
            ) : isError ? (
                <p className="mt-4 rounded-md border border-border bg-muted/40 px-4 py-3 text-[12.5px] text-muted-foreground">
                    Could not load the themes. Please try again in a moment.
                </p>
            ) : allThemes.length === 0 ? (
                <p className="mt-4 rounded-md border border-dashed border-border px-4 py-6 text-center text-[12.5px] text-muted-foreground">
                    No themes for {label} yet. You can carry on — the default home screen will be used.
                </p>
            ) : themes.length === 0 ? (
                <p className="mt-4 rounded-md border border-dashed border-border px-4 py-6 text-center text-[12.5px] text-muted-foreground">
                    {type === 'multi'
                        ? `No Multi Screen themes for ${label} yet. Please choose Single Screen.`
                        : hasMulti && multiAllowed
                            ? `No Single Screen themes for ${label} yet. Please choose Multi Screen.`
                            : `No Single Screen themes for ${label} yet. You can carry on — the default home screen will be used.`}
                </p>
            ) : (
                <div className="mt-3 grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="relative min-w-[220px] flex-1">
                                <FontAwesomeIcon icon={faMagnifyingGlass} className="absolute left-3 top-1/2 !size-[13px] -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search theme by name or ID..."
                                    className="h-10 pl-9"
                                />
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-[12.5px] text-muted-foreground">Sort by</span>
                                <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
                                    <SelectTrigger className="h-10 w-[170px]"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        {SORTS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        {shown.length === 0 ? (
                            <p className="mt-4 text-[12.5px] text-muted-foreground">No theme matches “{search}”.</p>
                        ) : (
                            <div className="mt-4 grid gap-3 md:grid-cols-2">
                                {shown.map((t) => (
                                    <ThemeCard
                                        key={t.id}
                                        theme={t}
                                        selected={String(t.id) === value}
                                        unfit={String(t.id) === keepId ? null : themeUnfitReason(t, days)}
                                        onPreview={() => setPreviewId(t.id)}
                                        onSelect={() => onChange(String(t.id))}
                                    />
                                ))}
                            </div>
                        )}

                        {selected && order ? (
                            <DayDesignPicker
                                theme={selected}
                                order={order}
                                startDate={startDate}
                                day={eventDay}
                                onDayChange={setEventDay}
                                onChange={(next) => onDayOrderChange?.(next)}
                            />
                        ) : null}

                        <div
                            className={cn(
                                'mt-4 flex items-center gap-2.5 rounded-lg px-4 py-3 text-[13px]',
                                selected ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : error ? 'bg-destructive/10 text-destructive' : 'bg-primary/5 text-foreground',
                            )}
                        >
                            <FontAwesomeIcon icon={selected ? faCircleCheck : faCircleInfo} className={cn('!size-[16px]', !selected && !error && 'text-primary')} />
                            {selected ? <span>Theme selected successfully. Click <b>{nextLabel}</b> to continue.</span> : <span>Please select a theme to continue.</span>}
                        </div>
                    </div>

                    {/* Phone preview of the selected theme (Multi: one screen per event day). */}
                    <aside className="min-w-0 self-start rounded-2xl bg-primary/5 p-5 xl:sticky xl:top-4">
                        {selected ? (
                            <ThemeDays key={selected.id} theme={selected} days={days} startDate={startDate} order={order ?? undefined} day={order ? eventDay : undefined} onDayChange={order ? setEventDay : undefined} width={280} />
                        ) : (
                            <div className="flex flex-col items-center gap-3 py-4 text-center">
                                <PhoneShot src={null} width={200} />
                                <p className="text-[12px] text-muted-foreground">No theme selected yet. Pick one from the list to preview it here.</p>
                            </div>
                        )}
                    </aside>
                </div>
            )}

            <ThemePreviewDialog
                theme={previewed}
                days={days}
                startDate={startDate}
                unfit={previewed && String(previewed.id) !== keepId ? themeUnfitReason(previewed, days) : null}
                categoryName={label}
                isSelected={!!previewed && String(previewed.id) === value}
                onClose={() => setPreviewId(null)}
                onChoose={(t) => { onChange(String(t.id)); setPreviewId(null); }}
            />
        </section>
    );
}

/** The theme screenshot in a phone frame. */
export function PhoneShot({ src, width, children }: { src?: string | null; width: number; children?: React.ReactNode }) {
    const url = mediaUrl(src);
    const r = Math.round(width * 0.14);
    const pad = Math.max(3, Math.round(width * 0.04));
    return (
        <div className="shrink-0 bg-neutral-900 shadow-md" style={{ width, padding: pad, borderRadius: r }}>
            <div className="relative aspect-[9/19] w-full overflow-hidden bg-muted" style={{ borderRadius: r - pad }}>
                {url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt="" className="h-full w-full object-cover object-top" />
                ) : (
                    <span className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <FontAwesomeIcon icon={faImage} className="!size-[16px]" />
                    </span>
                )}
                {children}
            </div>
        </div>
    );
}

function CodeChip({ code }: { code?: string | null }) {
    if (!code) return null;
    return <span className="mt-1 inline-flex rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">{code}</span>;
}

function ActivePill() {
    return (
        <span className="mt-1.5 flex w-fit items-center gap-1.5 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-600">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Active
        </span>
    );
}

/**
 * The theme in a phone. Multi Day with `order` (the selected theme): the event's days,
 * each showing the design picked for it — the date dropdown ("18 Nov 2026 (Day 1 of 3)
 * · Design 5") above, arrows and dots below. Without `order` (the preview popup): all
 * of the theme's day designs, "Design 1 of 7".
 */
function ThemeDays({ theme, startDate, order, day: shownDay, onDayChange, width }: {
    theme: HomeScreenTemplate;
    days?: number;
    startDate?: string;
    order?: number[];
    /** Controlled event day (1-based), shared with the day design tabs. */
    day?: number;
    onDayChange?: (day: number) => void;
    width: number;
}) {
    const [ownDay, setOwnDay] = useState(1);
    const day = shownDay ?? ownDay;
    const setDay = onDayChange ?? setOwnDay;
    const multi = theme.screen_type === 'multi';
    const designs = theme.day_images?.length ?? 0;
    const byEventDay = multi && !!order?.length;
    const count = !multi ? 1 : byEventDay ? order!.length : Math.max(1, designs);
    const current = Math.min(day, count);
    const design = byEventDay ? order![current - 1] : current;
    const src = multi ? (theme.day_images.find((d) => d.day === design)?.image_url ?? theme.image_url) : theme.image_url;
    const dateText = (n: number) => {
        if (!byEventDay) return `Design ${n} of ${count}`;
        const iso = dayDate(startDate, n);
        return iso ? `${formatDate(iso)} (Day ${n} of ${count})` : `Day ${n} of ${count}`;
    };
    const controls = multi && count > 1;
    return (
        <div className="flex flex-col items-center">
            <PhoneShot src={src} width={width}>
                {controls ? (
                    <>
                        <div className="absolute inset-x-0 top-[9%] flex justify-center px-[8%]">
                            <Select value={String(current)} onValueChange={(v) => setDay(Number(v))}>
                                <SelectTrigger className="h-9 w-full rounded-xl border-0 bg-white/95 text-[12px] font-semibold text-neutral-900 shadow-md" aria-label="Event day">
                                    <FontAwesomeIcon icon={faCalendarDays} className="!size-[13px] text-primary" />
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {Array.from({ length: count }, (_, i) => i + 1).map((n) => (
                                        <SelectItem key={n} value={String(n)}>{dateText(n)}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="absolute inset-x-0 bottom-[3%] flex items-center justify-center gap-4">
                            <button
                                type="button"
                                onClick={() => setDay(Math.max(1, current - 1))}
                                disabled={current <= 1}
                                aria-label="Previous day"
                                className="grid h-9 w-9 place-items-center rounded-full bg-white/95 text-neutral-900 shadow-md disabled:opacity-50"
                            >
                                <FontAwesomeIcon icon={faChevronLeft} className="!size-[12px]" />
                            </button>
                            <div className="flex gap-1.5 rounded-full bg-black/20 px-2 py-1.5">
                                {Array.from({ length: count }, (_, i) => i + 1).map((n) => (
                                    <button
                                        key={n}
                                        type="button"
                                        onClick={() => setDay(n)}
                                        aria-label={`Day ${n}`}
                                        className={cn('h-2 w-2 rounded-full', n === current ? 'bg-primary' : 'bg-white/80')}
                                    />
                                ))}
                            </div>
                            <button
                                type="button"
                                onClick={() => setDay(Math.min(count, current + 1))}
                                disabled={current >= count}
                                aria-label="Next day"
                                className="grid h-9 w-9 place-items-center rounded-full bg-white/95 text-neutral-900 shadow-md disabled:opacity-50"
                            >
                                <FontAwesomeIcon icon={faChevronRight} className="!size-[12px]" />
                            </button>
                        </div>
                    </>
                ) : null}
            </PhoneShot>
        </div>
    );
}

function ThemeCard({
    theme,
    selected,
    unfit,
    onPreview,
    onSelect,
}: {
    theme: HomeScreenTemplate;
    selected: boolean;
    /** Why this theme cannot be used for the event (Multi Day with too few days), or null. */
    unfit: string | null;
    onPreview: () => void;
    onSelect: () => void;
}) {
    return (
        <div
            className={cn(
                'relative flex min-w-0 flex-col rounded-xl border bg-card p-3 transition',
                selected ? 'border-2 border-primary bg-primary/5' : 'border-border',
            )}
        >
            {selected ? (
                <span className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground">
                    <FontAwesomeIcon icon={faCheck} className="!size-[11px]" />
                </span>
            ) : null}
            <div className="flex min-w-0 gap-3">
                <button type="button" onClick={onPreview} aria-label={`Preview ${theme.name}`}>
                    <PhoneShot src={theme.image_url} width={104} />
                </button>
                <div className="min-w-0 flex-1 pr-5">
                    <p className="break-words text-[14px] font-bold leading-5 line-clamp-2" title={theme.name}>{theme.name}</p>
                    <CodeChip code={theme.theme_code} />
                    {theme.eventCategory?.name ? (
                        <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-muted-foreground">
                            <FontAwesomeIcon icon={faRing} className="!size-[11px] text-amber-500" />
                            {theme.eventCategory.name}
                        </p>
                    ) : null}
                    <ActivePill />
                    {unfit ? <p className="mt-1.5 text-[11.5px] font-medium leading-4 text-amber-600">{unfit}</p> : null}
                    {theme.description ? (
                        <p className="mt-1.5 break-words text-[11.5px] leading-4 text-muted-foreground line-clamp-4" title={theme.description}>
                            {theme.description}
                        </p>
                    ) : null}
                </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
                <Button type="button" variant="outline" size="sm" onClick={onPreview} className="h-9 text-[12.5px]">
                    <FontAwesomeIcon icon={faEye} className="!size-[12px]" />
                    Preview
                </Button>
                <Button type="button" size="sm" onClick={onSelect} disabled={!!unfit && !selected} className="h-9 text-[12.5px]" aria-pressed={selected}>
                    {selected ? (
                        <>
                            Selected
                            <FontAwesomeIcon icon={faCheck} className="!size-[11px]" />
                        </>
                    ) : 'Select Theme'}
                </Button>
            </div>
        </div>
    );
}

function ThemePreviewDialog({
    theme,
    days,
    startDate,
    unfit,
    categoryName,
    isSelected,
    onClose,
    onChoose,
}: {
    theme: HomeScreenTemplate | null;
    days: number;
    startDate?: string;
    unfit: string | null;
    categoryName: string;
    isSelected: boolean;
    onClose: () => void;
    onChoose: (t: HomeScreenTemplate) => void;
}) {
    return (
        <Dialog open={!!theme} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-[640px]">
                <DialogTitle className="text-[18px] font-bold">Theme Preview</DialogTitle>
                {theme ? (
                    <>
                        <div className="mt-2 grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)]">
                            <div className="flex justify-center"><ThemeDays key={theme.id} theme={theme} days={days} startDate={startDate} width={210} /></div>
                            <div className="min-w-0">
                                <p className="break-words text-[20px] font-bold">{theme.name}</p>
                                <CodeChip code={theme.theme_code} />
                                <p className="mt-2 flex items-center gap-2 text-[13px]">
                                    <FontAwesomeIcon icon={faRing} className="!size-[13px] text-amber-500" />
                                    {theme.eventCategory?.name ?? categoryName}
                                </p>
                                <ActivePill />
                                <p className="mt-2 text-[13px] font-medium">
                                    {theme.screen_type === 'multi' ? `Multi Screen · ${theme.day_images?.length ?? 0} day designs — you choose which ones your event days use` : 'Single Screen'}
                                </p>
                                {unfit ? <p className="mt-1 text-[12.5px] font-medium text-amber-600">{unfit}</p> : null}
                                {theme.description ? (
                                    <p className="mt-3 break-words text-[13px] leading-5 text-muted-foreground">{theme.description}</p>
                                ) : null}
                            </div>
                        </div>
                        <div className="mt-4 grid grid-cols-2 gap-3">
                            <Button type="button" variant="outline" className="h-10" onClick={onClose}>Close Preview</Button>
                            <Button type="button" className="h-10" onClick={() => onChoose(theme)} disabled={isSelected || !!unfit}>
                                <FontAwesomeIcon icon={faCheck} className="!size-[12px]" />
                                {isSelected ? 'Selected' : 'Choose This Theme'}
                            </Button>
                        </div>
                    </>
                ) : null}
            </DialogContent>
        </Dialog>
    );
}

/** `order` when it is one distinct design (1..designs) per event day, else designs 1, 2, 3…; null when there are no day designs. */
function validOrder(order: number[] | null | undefined, days: number, designs: number): number[] | null {
    if (designs < 1 || days < 2) return null;
    const ok = Array.isArray(order) && order.length === days
        && order.every((n) => Number.isInteger(n) && n >= 1 && n <= designs)
        && new Set(order).size === order.length;
    if (ok) return order!;
    return Array.from({ length: days }, (_, i) => Math.min(i + 1, designs));
}

function sameList(a: number[] | null | undefined, b: number[] | null | undefined) {
    if (!a || !b) return a == b;
    return a.length === b.length && a.every((n, i) => n === b[i]);
}

/**
 * "Choose Your Day Designs" (Jamal's mockup, 2026-12-12): Day 1 / Day 2 / … tabs, then
 * "Select a design for Day N" and the theme's day designs as a grid of large cards —
 * the chosen one outlined with a "Selected" badge. Every day keeps a different design:
 * picking one another day already uses swaps the two days.
 */
function DayDesignPicker({ theme, order, startDate, day, onDayChange, onChange }: {
    theme: HomeScreenTemplate;
    order: number[];
    startDate?: string;
    /** The event day shown (1-based), shared with the phone preview. */
    day: number;
    onDayChange: (day: number) => void;
    onChange: (order: number[]) => void;
}) {
    const designs = [...(theme.day_images ?? [])].sort((a, b) => a.day - b.day);
    const active = Math.max(0, Math.min(day, order.length) - 1);
    const setTab = (i: number) => onDayChange(i + 1);
    const chosen = order[active];
    const pick = (design: number) => {
        const next = [...order];
        const other = next.indexOf(design);
        if (other >= 0 && other !== active) next[other] = next[active];
        next[active] = design;
        onChange(next);
        onDayChange(active + 1);
    };
    const iso = dayDate(startDate, active + 1);
    return (
        <div className="mt-5 rounded-xl border border-border bg-card p-4">
            <h4 className="text-[16px] font-bold text-foreground">Choose Your Day Designs</h4>
            <div className="mt-3 flex flex-wrap gap-2" role="tablist" aria-label="Event days">
                {order.map((_, i) => (
                    <button
                        key={i}
                        type="button"
                        role="tab"
                        aria-selected={i === active}
                        onClick={() => setTab(i)}
                        className={cn(
                            'rounded-full border px-4 py-1.5 text-[13px] font-semibold transition-colors',
                            i === active
                                ? 'border-foreground bg-foreground text-background'
                                : 'border-border text-foreground hover:border-foreground/50',
                        )}
                    >
                        Day {i + 1}
                    </button>
                ))}
            </div>
            <p className="mt-2.5 text-[12.5px] text-muted-foreground">
                Select a design for Day {active + 1}{iso ? ` (${formatDate(iso)})` : ''}
            </p>
            <div className="mt-3 grid grid-cols-4 gap-2.5 sm:grid-cols-7" role="radiogroup" aria-label={`Design for Day ${active + 1}`}>
                {designs.map((d) => {
                    const on = d.day === chosen;
                    const url = mediaUrl(d.image_url);
                    return (
                        <button
                            key={d.day}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            onClick={() => pick(d.day)}
                            className={cn(
                                'flex min-w-0 flex-col items-stretch rounded-lg border bg-card p-1 text-center transition',
                                on ? 'border-2 border-primary' : 'border-border hover:border-primary/50',
                            )}
                        >
                            <span className="block aspect-[9/16] w-full overflow-hidden rounded-md bg-muted">
                                {url ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={url} alt={`Design ${d.day}`} className="h-full w-full object-cover object-top" />
                                ) : (
                                    <span className="flex h-full w-full items-center justify-center text-muted-foreground">
                                        <FontAwesomeIcon icon={faImage} className="!size-[16px]" />
                                    </span>
                                )}
                            </span>
                            <span className={cn('mt-1 text-[12px] font-medium', on ? 'text-primary' : 'text-foreground')}>
                                Design {d.day}
                            </span>
                            {on ? (
                                <span className="mb-0.5 mt-0.5 self-center rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                                    Selected
                                </span>
                            ) : null}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
