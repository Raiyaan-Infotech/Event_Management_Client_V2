import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

/**
 * Mobile app home screen THEMES for the Create Event wizard (Step 1).
 * Only active themes the admin shows to organizers come back.
 *
 * Backend: GET /client/home-screen-templates?event_category_id=
 * (homeScreenTemplate.service.listForClient). Only ACTIVE templates come back.
 * `styles` are the style chips — built by the backend from the
 * Home Screen Categories master table (admin Template → Home Screen Categories), so nothing here hardcodes "Classic" / "Royal".
 */

export interface TemplateColor {
    key: 'primary' | 'secondary' | 'accent' | 'background' | 'text';
    label: string;
    hex: string;
}

export interface HomeTemplateStyle {
    id: number;
    name: string;
    slug: string;
}

/** One Multi Day screenshot (Day 1..7, no gaps). */
export interface ThemeDayImage {
    day: number;
    image_url: string;
}

export interface HomeScreenTemplate {
    id: number;
    /** 'single' = one home screen for the event; 'multi' = one per event day (2026-12-12). */
    screen_type: 'single' | 'multi';
    /** Multi only: Day 1..N screenshots; image_url is always Day 1's. */
    day_images: ThemeDayImage[];
    /** Theme ID, e.g. "THM-001" (admin Mobile App → Home Screen Themes). */
    theme_code: string | null;
    name: string;
    is_default?: number;
    created_at?: string;
    description: string | null;
    event_category_id: number | null;
    home_screen_category_id: number | null;
    image_url: string | null;
    color_count: number;
    colors: TemplateColor[];
    eventCategory?: { id: number; name: string } | null;
    style?: (HomeTemplateStyle & { sort_order?: number }) | null;
}

export interface HomeScreenTemplateList {
    templates: HomeScreenTemplate[];
    styles: HomeTemplateStyle[];
}

export function useHomeScreenTemplates(eventCategoryId: string | number | null | undefined) {
    return useQuery({
        queryKey: ['client', 'home-screen-templates', String(eventCategoryId ?? '')],
        queryFn: () =>
            api.get<HomeScreenTemplateList>('/client/home-screen-templates', {
                event_category_id: eventCategoryId ?? undefined,
            }),
        enabled: !!eventCategoryId,
        staleTime: 5 * 60 * 1000,
    });
}

/** Days an event runs, start to end inclusive (1 when a date is missing). Mirrors the backend. */
export function eventDayCount(start?: string | null, end?: string | null): number {
    if (!start) return 1;
    const a = Date.parse(`${start.slice(0, 10)}T00:00:00Z`);
    const b = Date.parse(`${(end || start).slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(a) || Number.isNaN(b) || b < a) return 1;
    return Math.round((b - a) / 86400000) + 1;
}

/**
 * Why a theme cannot be used for an event of `days` days, or null when it can.
 * Single Day fits any event; Multi Day needs a multi-day event and a design for
 * every day of it (the server checks the same).
 */
export function themeUnfitReason(theme: Pick<HomeScreenTemplate, 'screen_type' | 'day_images'>, days: number): string | null {
    if (theme.screen_type !== 'multi') return null;
    if (days < 2) return 'For events of more than one day';
    const have = theme.day_images?.length ?? 0;
    if (have < days) return `Has designs for ${have} days — your event has ${days}`;
    return null;
}
