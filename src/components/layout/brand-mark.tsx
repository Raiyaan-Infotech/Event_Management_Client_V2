import { cn } from "@/lib/utils";
import { APP_NAME, APP_NAME_PARTS } from "@/lib/brand";

/**
 * The app icon in the sidebar header (main dashboard + event workspace).
 * Same picture as the browser-tab icon (src/app/icon.png, served at /icon.png),
 * so the two always match; it replaced a hard-coded gift icon (2026-12-18).
 * The browser already has the file from the tab icon, so it costs no download.
 */
export function BrandMark({ className }: { className?: string }) {
    return (
        // eslint-disable-next-line @next/next/no-img-element -- a fixed 36px local icon; next/image adds nothing here
        <img
            src="/icon.png"
            alt={APP_NAME}
            width={36}
            height={36}
            className={cn("h-9 w-9 shrink-0 rounded-md object-cover shadow-sm", className)}
        />
    );
}

/** The name beside the icon, in its two colours. */
export function BrandName() {
    return (
        <span className="text-[17px] leading-none font-bold tracking-tight whitespace-nowrap">
            <span className="text-foreground">{APP_NAME_PARTS[0]}</span><span className="text-primary">{APP_NAME_PARTS[1]}</span>
        </span>
    );
}
