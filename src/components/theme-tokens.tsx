'use client';

import { useEffect } from 'react';
import { useThemeSettings } from '@/hooks/use-theme-settings';
import { themeCss } from '@/lib/theme-css';

/**
 * Keeps the backend's theme CSS variables current in the browser.
 *
 * Renders nothing. Every component keeps reading `var(--primary)` etc., so
 * nothing else in the app needs to know the palette is remote.
 *
 * WHY CSS VARIABLES and not a React context: the tokens are consumed by
 * Tailwind classes (`bg-primary`, `text-muted-foreground`) that compile to
 * `var(--primary)`. A context could only reach components that opt in; a
 * variable reaches everything.
 *
 * The FIRST paint's colours come from the root layout, which puts the same CSS
 * in the page on the server (`#backend-theme-tokens`, see lib/theme-css.ts), so
 * a fresh load no longer flashes the built-in blue. This writes a SECOND
 * <style> after it — same selectors, so the later one wins — only for when the
 * theme changed after the server's copy was cached. It never edits the
 * server's element, which React owns.
 */
const LIVE_STYLE_ID = 'backend-theme-tokens-live';

export function ThemeTokens() {
    const { data } = useThemeSettings();

    useEffect(() => {
        const css = themeCss(data);
        if (!css) return;
        let el = document.getElementById(LIVE_STYLE_ID) as HTMLStyleElement | null;
        if (!el) {
            el = document.createElement('style');
            el.id = LIVE_STYLE_ID;
            document.head.appendChild(el);
        }
        el.textContent = css;
    }, [data]);

    return null;
}
