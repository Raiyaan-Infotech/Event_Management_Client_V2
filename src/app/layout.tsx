import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import "@fortawesome/fontawesome-svg-core/styles.css";
import { config } from "@fortawesome/fontawesome-svg-core";
config.autoAddCss = false;

import { ThemeProvider } from "@/components/theme-provider";
import { QueryProvider } from "@/lib/query-provider";
import { ThemeTokens } from "@/components/theme-tokens";
import { GlobalLoader } from "@/components/global-loader";
import { fetchThemeCss } from "@/lib/theme-css";
import { APP_NAME } from "@/lib/brand";

/**
 * The font is NOT loaded through next/font here.
 *
 * Inter is self-hosted from /public/fonts/InterVariable.woff2 and declared with
 * an @font-face in globals.css — the same file and the same declaration the
 * Website Builder uses. next/font would fetch a different Inter build from
 * Google and subset it differently, so the two portals would not match.
 */
export const metadata: Metadata = {
  title: { default: `${APP_NAME} Client Portal`, template: `%s · ${APP_NAME}` },
  description: "Manage your events, guests and RSVPs.",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Brand colours + font in the HTML itself, so the first paint is already
  // on-brand (no built-in blue flash). Validated CSS only — see lib/theme-css.ts.
  const themeCss = await fetchThemeCss();
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {themeCss ? <style id="backend-theme-tokens" dangerouslySetInnerHTML={{ __html: themeCss }} /> : null}
      </head>
      <body>
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          <QueryProvider>
            {/* Keeps colours + font current if the theme changed after the server's copy. */}
            <ThemeTokens />
            {/* Global loading rule — see components/global-loader.tsx */}
            <GlobalLoader />
            {children}
            <Toaster position="top-right" offset="80px" richColors />
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
