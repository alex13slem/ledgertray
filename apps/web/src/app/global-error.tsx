"use client";

import { useEffect } from "react";
import "./globals.css";
import { ErrorStatePage } from "@/components/ErrorStatePage";
import { THEME_INIT_SCRIPT } from "@/features/theme/theme-script";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[global-error-boundary]", error);
  }, [error]);

  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="bg-canvas text-ink font-sans antialiased">
        <ErrorStatePage
          statusCode="500"
          title="Something went wrong"
          description="We could not load this page right now. Please try again in a moment."
          homeLabel="Back to home"
          homeHref="/en"
          retryLabel="Try again"
          onRetry={reset}
        />
      </body>
    </html>
  );
}
