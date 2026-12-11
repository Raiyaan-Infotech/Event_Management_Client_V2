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
 */

import { useEffect, useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faCheck, faCircleCheck, faCircleInfo, faEye, faMagnifyingGlass, faRing, faImage, faPalette,
} from '@fortawesome/free-solid-svg-icons';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { mediaUrl } from '@/lib/media-url';
import { useHomeScreenTemplates, type HomeScreenTemplate } from '@/hooks/use-home-screen-templates';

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
    keepId,
    error,
    nextLabel = "Next",
}: {
    categoryId: string;
    categoryName?: string;
    /** Selected theme id as a string; "" = none. */
    value: string;
    onChange: (id: string) => void;
    /** The event's saved theme (edit): kept even if the admin has since hidden it. */
    keepId?: string;
    /** The wizard's "please pick a theme" flag. */
    error?: boolean;
    /** The button the success line points to: Next in Create Event, Save in Edit Event. */
    nextLabel?: string;
}) {
    const { data, isLoading, isError } = useHomeScreenTemplates(categoryId);
    const themes = useMemo(() => data?.templates ?? [], [data]);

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
        if (!themes.some((t) => String(t.id) === value)) onChange('');
    }, [data, themes, value, keepId, onChange]);

    const q = search.trim().toLowerCase();
    const shown = sortThemes(
        themes.filter((t) => !q || t.name.toLowerCase().includes(q) || String(t.theme_code ?? '').toLowerCase().includes(q)),
        sort,
    );
    const selected = themes.find((t) => String(t.id) === value) ?? null;
    const previewed = themes.find((t) => t.id === previewId) ?? null;
    const label = categoryName || 'Event';

    return (
        <section className="min-w-0 border-t border-border pt-4">
            <h3 className="text-[18px] font-bold text-foreground">Select Event Theme <span className="text-destructive">*</span></h3>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">Choose a mobile app home screen theme for your event.</p>

            {isLoading ? (
                <div className="mt-4 grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                    {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-[250px] rounded-xl" />)}
                </div>
            ) : isError ? (
                <p className="mt-4 rounded-md border border-border bg-muted/40 px-4 py-3 text-[12.5px] text-muted-foreground">
                    Could not load the themes. Please try again in a moment.
                </p>
            ) : themes.length === 0 ? (
                <p className="mt-4 rounded-md border border-dashed border-border px-4 py-6 text-center text-[12.5px] text-muted-foreground">
                    No themes for {label} yet. You can carry on — the default home screen will be used.
                </p>
            ) : (
                <div className="mt-3 grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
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
                            <div className="mt-4 grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                                {shown.map((t) => (
                                    <ThemeCard
                                        key={t.id}
                                        theme={t}
                                        selected={String(t.id) === value}
                                        onPreview={() => setPreviewId(t.id)}
                                        onSelect={() => onChange(String(t.id))}
                                    />
                                ))}
                            </div>
                        )}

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

                    {/* Selected Theme panel */}
                    <aside className="min-w-0 self-start rounded-xl border border-primary/20 bg-primary/5 p-4 xl:sticky xl:top-4">
                        <p className="flex items-center gap-2 text-[15px] font-bold text-foreground">
                            <FontAwesomeIcon icon={faPalette} className="!size-[15px] text-primary" />
                            Selected Theme
                        </p>
                        {selected ? (
                            <div className="mt-3 flex gap-3">
                                <PhoneShot src={selected.image_url} width={92} />
                                <div className="min-w-0">
                                    <p className="break-words text-[14px] font-bold">{selected.name}</p>
                                    <CodeChip code={selected.theme_code} />
                                    <ActivePill />
                                    {selected.description ? (
                                        <p className="mt-1.5 break-words text-[12px] leading-4 text-muted-foreground line-clamp-4">{selected.description}</p>
                                    ) : null}
                                </div>
                            </div>
                        ) : (
                            <p className="mt-2 text-[12px] text-muted-foreground">No theme selected yet. Pick one from the list.</p>
                        )}
                    </aside>
                </div>
            )}

            <ThemePreviewDialog
                theme={previewed}
                categoryName={label}
                isSelected={!!previewed && String(previewed.id) === value}
                onClose={() => setPreviewId(null)}
                onChoose={(t) => { onChange(String(t.id)); setPreviewId(null); }}
            />
        </section>
    );
}

/** The theme screenshot in a phone frame. */
function PhoneShot({ src, width }: { src?: string | null; width: number }) {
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

function ThemeCard({
    theme,
    selected,
    onPreview,
    onSelect,
}: {
    theme: HomeScreenTemplate;
    selected: boolean;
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
                <Button type="button" size="sm" onClick={onSelect} className="h-9 text-[12.5px]" aria-pressed={selected}>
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
    categoryName,
    isSelected,
    onClose,
    onChoose,
}: {
    theme: HomeScreenTemplate | null;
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
                            <div className="flex justify-center"><PhoneShot src={theme.image_url} width={210} /></div>
                            <div className="min-w-0">
                                <p className="break-words text-[20px] font-bold">{theme.name}</p>
                                <CodeChip code={theme.theme_code} />
                                <p className="mt-2 flex items-center gap-2 text-[13px]">
                                    <FontAwesomeIcon icon={faRing} className="!size-[13px] text-amber-500" />
                                    {theme.eventCategory?.name ?? categoryName}
                                </p>
                                <ActivePill />
                                {theme.description ? (
                                    <p className="mt-3 break-words text-[13px] leading-5 text-muted-foreground">{theme.description}</p>
                                ) : null}
                            </div>
                        </div>
                        <div className="mt-4 grid grid-cols-2 gap-3">
                            <Button type="button" variant="outline" className="h-10" onClick={onClose}>Close Preview</Button>
                            <Button type="button" className="h-10" onClick={() => onChoose(theme)} disabled={isSelected}>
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
