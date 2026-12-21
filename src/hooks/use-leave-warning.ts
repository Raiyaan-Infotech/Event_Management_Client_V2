import { useEffect } from "react";

/**
 * While `active` (a form with unsaved changes is open), reloading, closing the
 * tab or typing another address shows the browser's own "Leave site?" prompt.
 * Removed as soon as `active` turns false (saved, closed) or the form unmounts.
 */
export function useLeaveWarning(active: boolean) {
    useEffect(() => {
        if (!active) return;
        const warn = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            // Older Chrome / Safari only show the prompt when returnValue is set.
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [active]);
}
