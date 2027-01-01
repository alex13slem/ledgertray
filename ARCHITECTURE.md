# Architecture

LedgerTray is structured as a pnpm TypeScript monorepo separating customer-owned accounting data (Google Drive & Google Sheets) from minimal platform plumbing.

## Monorepo Layout

| Path | Package / Purpose |
| --- | --- |
| `apps/api` | `@ledgertray/api` — HTTP/workflow backend powered by `@corgelabs/corge` (Hono + Node.js 24) |
| `apps/web` | `@ledgertray/web` — Next.js 16 (App Router), React 19, Tailwind CSS v4, `next-intl`, PDF/CSV UI |
| `packages/shared` | `@ledgertray/shared` — Shared types, tax profiles, money helpers (`MILLIS_PER_UNIT`), Sheets schema, demo IDs |
| `packages/ui` | `@ledgertray/ui` — Ark UI design-system primitives & tokens |
| `packages/emails` | `@ledgertray/emails` — Svelte 5 transactional/campaign email templates with dark mode & RTL support |
| `infra/cloudflare-email-worker` | Cloudflare Email Routing Worker (`postal-mime`) forwarding `receipts+<token>@...` via HMAC-SHA256 |

## Storage Architecture

```text
User's Google Account (Primary Ledger DB)
├── Google Drive (drive.file scope only)
│   └── LedgerTray/<Workspace>/YYYY-MM/{In Review | Approved | Returned}/<file>
└── Google Sheets (2-tab English schema)
    ├── Invoices & Expenses  (rows A:R, formula-safe values)
    └── Monthly Summary      (QUERY formula grouped by month & currency)

Platform Store (Firestore on GCP, or .corge/ledgertray-state.json mode 0600 locally)
├── Account profile, locale, country/VAT toggle, optional Business Tax ID
├── AES-256-GCM encrypted Google OAuth tokens & BYOK AI API key
├── AES-256-GCM encrypted outbound webhook secret & last 5 delivery statuses
├── SHA-256 hashed MCP Bearer tokens (never plaintext)
├── Telegram/WhatsApp chat bindings & inbound email subaddress token
├── Deduplication email Message-IDs (capped at 500) & billing state
└── Lightweight workspacePulse signal docs (no vendor names or amounts persisted)
```

Drive folder names, Sheets tab names/headers, and category enums remain in **English** so exports and formulas stay stable across locales; UI labels are translated in `apps/web/src/i18n/messages/{en,he,ar,es,de}.json`.

Live Google workspaces (`mode: "live"`) read and write exclusively through `ledger-repository.ts` to the user's Google Sheet (with a 15-second in-memory RAM cache). Demo receipts are never mixed into live workspaces.

## Authentication & Authorization

All API traffic passes through the unified `ledgertrayAuthResolver` in `apps/api/src/services/session-auth.ts`:

1. **MCP Bearer token (`Authorization: Bearer lt_mcp_...`)** — Allowed **only** on `/api/mcp`. Verified against SHA-256 hashes (constant-time `timingSafeEqual`). Enforces `read` vs `read_write` scopes, Pro entitlement on live workspaces, and per-IP/per-token rate limits. When `LEDGERTRAY_MCP_DEMO_READONLY_TOKEN` is configured, it serves an **immutable seed snapshot** scoped strictly to `invoices:read`.
2. **Signed session cookie (`lt_session`)** — `HttpOnly`, `SameSite=Lax`, `Secure` in deployed envs, HMAC-SHA256 signed with `APP_SESSION_SECRET`. Non-safe methods enforce CSRF protection via `enforceCookieCsrf`.
3. **Interactive demo headers (`x-demo-mode: true`)** — Active only when demo mode is enabled (`LEDGERTRAY_ENABLE_DEMO=true` in deployed envs). Blocked on `/api/mcp`. Next.js proxy strips the `cookie` header on demo requests so live and demo states never mix. In deployed envs, shared base tenants (`tenant-northstar`, `tenant-harbor`) are read-only; browser sessions use isolated ephemeral `tenant-demo-*` sandboxes.

Custom session endpoints live under `/api/session*` because Corge reserves `/api/auth/session` for its built-in session route. Built-in unused Corge routes are explicitly disabled via `corgeRouteOverrides` in `apps/api/src/index.ts`.

### Google OAuth (`drive.file` only)

- Requests only `openid`, `email`, `profile`, and `https://www.googleapis.com/auth/drive.file`.
- Uses signed state tokens paired with an `HttpOnly` `lt_oauth_nonce` cookie and in-memory single-use nonce consumption.
- On GDPR account deletion (`POST /api/account/delete`), LedgerTray revokes OAuth tokens best-effort and removes platform records while leaving the user's Drive files and Sheet untouched.

## Encryption & Secrets

- Vault encryption (`apps/api/src/services/account-types.ts`): AES-256-GCM with random 12-byte IVs and authentication tags.
- Domain-separated keys derived from `APP_ENCRYPTION_KEY` (vault & OAuth state) and `APP_SESSION_SECRET` (session cookies & email action tokens).
- In deployed environments (`isDeployedEnv()`), missing `APP_ENCRYPTION_KEY`, `APP_SESSION_SECRET`, or `TURNSTILE_SECRET_KEY` fail closed.

## Ingestion, OCR & Money Precision

1. **Strict BYOK extraction (`ai-ocr-providers.ts`, `ocr-provider.ts`):** Calls hardcoded HTTPS endpoints for Gemini (`x-goog-api-key` header), OpenAI, Anthropic, or OpenRouter using only the user's encrypted key. Server-side fallback AI keys are prohibited.
2. **Integer millis (`MILLIS_PER_UNIT = 1000`):** All subtotals, tax amounts, and totals are stored and validated as integer millis (`subtotalMillis + taxMillis === amountMillis`, preserving negative signs for credit notes and 3 decimals for `OMR`/`KWD`).
3. **Spreadsheet safety:** `neutralizeSpreadsheetFormula` prefixes dangerous leading formula characters before writing to Google Sheets or CSV exports (UTF-8 BOM).
4. **Duplicate detection:** Normalized vendor/tax-ID + invoice number checks (ignoring leading `#` drift) run on upload, update, and messaging intake.

## Webhooks & Realtime

| Channel | Verification |
| --- | --- |
| **Paddle** (`/api/billing/webhooks/paddle`) | `Paddle-Signature` HMAC-SHA256 over `ts:rawBody`, 300s skew check, `timingSafeEqual`, transactional `eventId` dedup |
| **Telegram** (`/api/webhooks/telegram`) | `x-telegram-bot-api-secret-token` with `timingSafeEqual`, private chats only, Pro check on operations |
| **WhatsApp** (`/api/webhooks/whatsapp`) | `hub.verify_token` challenge + `x-hub-signature-256` HMAC-SHA256 over `rawBody`, Meta media host allowlist, `redirect: "error"`, 5 MB stream cap |
| **Cloudflare Email Worker** (`/api/webhooks/inbound-email`) | `x-ledgertray-signature` HMAC-SHA256 over `${timestamp}.${rawBody}`, 300s skew check, max 5 attachments / 5 MB each / 256 KB text |

**Outbound webhooks (`outbound-webhooks.ts`):**
- HTTPS only, ports restricted to `443` and `8443`, no embedded credentials, redirects blocked.
- DNS resolution verified via `ipaddr.js` (blocks non-unicast IPv4/IPv6, loopback, private, link-local, CGNAT, NAT64, 6to4, SIIT, IPv4-mapped private addresses) and pinned directly into `https.request({ lookup })` to prevent DNS rebinding.
- Demo mode allows only the simulated `DEMO_WEBHOOK_URL` placeholder with zero real outbound network calls.

**Realtime pulse (`workspace-pulse.ts`, `realtime.ts`):**
- On live GCP with Firebase configured, emits minimal sequence updates to `workspacePulse/{docId}` (Firestore rules restrict `get` to matching `request.auth.uid`; client writes denied).
- Locally and in demo mode, falls back to authenticated Server-Sent Events (`/api/workspace/events`).

## Next.js API Proxy

`apps/web/src/app/api/ledgertray/[...path]/route.ts` enforces a strict method + path allowlist, rejects path traversal/percent-encoded segments, caps request bodies at 8 MB, validates redirect destinations (`accounts.google.com`, `*.paddle.com`, configured app/site origins), and forwards `cf-connecting-ip` only when `TRUST_CLOUDFLARE_HEADERS=true` or outside production.
