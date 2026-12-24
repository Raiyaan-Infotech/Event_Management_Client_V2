'use client';

import { lazy, Suspense } from 'react';
import { cn } from '@/lib/utils';

/**
 * Renders whatever the admin panel's icon picker stored on a category: a Lucide
 * name ("Bell") or an Iconify id ("mdi:star"). The real work is in
 * ./dynamic-icon-impl.
 *
 * Why the split (vercel-optimize, 2026-12-21): the icon name comes from the
 * API, so the implementation has to carry EVERY Lucide icon plus Iconify —
 * a ~270 KB script that the production build put straight into the Create
 * Event, Edit Event and notification-templates pages. Loading it on demand
 * takes it off those pages' first load; it arrives with the first icon that
 * needs it and is cached after that.
 *
 * Until it arrives, an empty box with the same classes holds the icon's place,
 * so nothing around it moves.
 */
const DynamicIconImpl = lazy(() =>
    import('./dynamic-icon-impl')
        .then((m) => ({ default: m.DynamicIcon }))
        // The file did not arrive (weak connection): a plain box, never a broken page.
        .catch(() => ({ default: PlainBox })),
);

/** Holds the icon's place, so nothing around it moves. */
function PlainBox({ className }: DynamicIconProps) {
    return <span aria-hidden="true" className={cn('inline-block', className ?? 'size-4')} />;
}

interface DynamicIconProps {
    name?: string | null;
    color?: string | null;
    className?: string;
}

export function DynamicIcon(props: DynamicIconProps) {
    return (
        <Suspense fallback={<PlainBox {...props} />}>
            <DynamicIconImpl {...props} />
        </Suspense>
    );
}
