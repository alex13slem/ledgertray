# LedgerTray Agent Notes

- Stack: `@corgelabs/corge` v5.3.0 (unified app-level `authResolver`, `corge.webhooks.verifyHmac`, `corge.payments` Paddle, `tasks.inMemory`), Next.js 16, React 19, Tailwind CSS v4, Ark UI (`@ledgertray/ui`), `next-intl` (`en`, `he`, `ar`, `es`, `de`).
- Never mix demo receipts into live Google-authenticated workspaces (`mode: "live"` reads/writes the user's Google Sheet via `ledger-repository.ts`).
- Do NOT register custom routes on `/api/auth/session` — Corge reserves that for built-in `auth.session.get`. LedgerTray session routes live at `/api/session*`.
- All monetary values use integer millis (`MILLIS_PER_UNIT = 1000`) to preserve 3-decimal `OMR` & `KWD` precision.
- Never read or commit `.env*` files; use `.env.example`.
- Keep Google Drive folder names, Google Sheets tabs/headers, and category enums in English; translate labels in UI catalogs (`apps/web/src/i18n/messages/{en,he,ar,es,de}.json`).
- Strict BYOK: never add server-side fallback AI keys.
