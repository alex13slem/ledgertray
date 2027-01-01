import "./globals.css";
import { ErrorStatePage } from "@/components/ErrorStatePage";
import { THEME_INIT_SCRIPT } from "@/features/theme/theme-script";

export default function RootNotFound() {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="bg-canvas text-ink font-sans antialiased">
        <ErrorStatePage
          statusCode="404"
          title="Page not found"
          description="This page may have moved or the link may be incorrect."
          homeLabel="Back to home"
          homeHref="/en"
          secondaryLabel="Try demo"
          secondaryHref="/en/demo"
        />
      </body>
    </html>
  );
}
