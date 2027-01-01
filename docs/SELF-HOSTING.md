# Self-Hosting Guide

LedgerTray can be self-hosted using Node.js 24+ or the included Dockerfiles. Its backend framework (`@corgelabs/corge`) is published publicly on npm under the MIT license.

## Prerequisites

- **Node.js >= 24** and **pnpm 11** (`corepack enable`), or **Docker**
- A **Google Cloud Project** for OAuth sign-in and Drive/Sheets access (`drive.file` only)
- Two HTTPS origins (or one domain with `app.` subdomain, e.g. `ledgertray.example` and `app.ledgertray.example`, plus an API origin)

## 1. Install Dependencies

```bash
git clone <your-repo-url> ledgertray
cd ledgertray
pnpm install --frozen-lockfile
```

## 2. Configure Environment Variables

Copy `.env.example` to `.env` (or configure `apps/api/.env` and `apps/web/.env.local` separately):

```bash
cp .env.example .env
```

Generate strong secrets:

```bash
openssl rand -base64 32   # APP_ENCRYPTION_KEY
openssl rand -base64 32   # APP_SESSION_SECRET
```

Minimum required variables for production:

```env
NODE_ENV=production
NEXT_PUBLIC_SITE_URL=https://ledger.example.com
NEXT_PUBLIC_APP_URL=https://app.ledger.example.com
WEB_ORIGIN=https://ledger.example.com,https://app.ledger.example.com
APP_ORIGIN=https://app.ledger.example.com
API_PUBLIC_URL=https://api.ledger.example.com
LEDGERTRAY_API_URL=http://127.0.0.1:8080
COOKIE_DOMAIN=.ledger.example.com

APP_ENCRYPTION_KEY=<generated-32-byte-secret>
APP_SESSION_SECRET=<generated-32-byte-secret>

GOOGLE_CLIENT_ID=<oauth-client-id>
GOOGLE_CLIENT_SECRET=<oauth-client-secret>
GOOGLE_REDIRECT_URI=https://app.ledger.example.com/api/ledgertray/session/google/callback
```

Leave `LEDGERTRAY_ENABLE_DEMO` unset unless you intentionally want a public interactive `/demo` sandbox.

### Reverse Proxy & Rate-Limit Headers

- **Behind Cloudflare:** set `TRUST_CLOUDFLARE_HEADERS=true` only if direct origin access is blocked.
- **Behind Nginx / Caddy / Cloud Run / ALB:** leave `TRUST_CLOUDFLARE_HEADERS` unset and set `TRUST_PROXY_HOPS` (default `1`) to the number of trusted reverse proxies appending to `X-Forwarded-For`.

## 3. Set Up Google OAuth (`drive.file` only)

1. In Google Cloud Console, enable:
   - **Google Drive API**
   - **Google Sheets API**
2. Configure the **OAuth consent screen**:
   - Scopes: `openid`, `email`, `profile`, `https://www.googleapis.com/auth/drive.file` (all non-sensitive — no Gmail scope, no CASA assessment required).
   - Add your domain under Authorized domains.
3. Create an **OAuth 2.0 Client ID** (Web application):
   - Authorized redirect URI: `https://app.ledger.example.com/api/ledgertray/session/google/callback` (or `http://localhost:3000/api/ledgertray/session/google/callback` for local testing).
4. Copy the Client ID and Client Secret into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

## 4. Build & Run

### Option A — Docker (Recommended for Production)

Build both images from the monorepo root:

```bash
docker build -f apps/api/Dockerfile -t ledgertray-api .
docker build -f apps/web/Dockerfile -t ledgertray-web \
  --build-arg NEXT_PUBLIC_SITE_URL=https://ledger.example.com \
  --build-arg NEXT_PUBLIC_APP_URL=https://app.ledger.example.com \
  --build-arg NEXT_PUBLIC_TURNSTILE_SITE_KEY=<optional> \
  .
```

Run the API (mount a persistent volume for `/app/.corge` if not using Firestore):

```bash
docker run -d --name ledgertray-api -p 8080:8080 \
  --env-file .env \
  -v ledgertray_state:/app/.corge \
  ledgertray-api
```

Run the Web app (pointing `LEDGERTRAY_API_URL` at the internal API address):

```bash
docker run -d --name ledgertray-web -p 3000:8080 \
  -e LEDGERTRAY_API_URL=http://ledgertray-api:8080 \
  -e NEXT_PUBLIC_SITE_URL=https://ledger.example.com \
  -e NEXT_PUBLIC_APP_URL=https://app.ledger.example.com \
  ledgertray-web
```

Health checks:
- API: `GET /health` -> `{"ok":true}`
- Web: `GET /en` -> HTTP `200`

### Option B — Direct Node.js

```bash
pnpm build
pnpm --filter @ledgertray/api build:server
NODE_ENV=production node apps/api/dist/server.mjs
NODE_ENV=production pnpm --filter @ledgertray/web start
```

## 5. Optional Integrations

- **Inbound Email Forwarding (`infra/cloudflare-email-worker/`):**
  1. Generate `INBOUND_EMAIL_WEBHOOK_SECRET` and set it on the API and worker (`wrangler secret put INBOUND_EMAIL_WEBHOOK_SECRET`).
  2. Update `LEDGERTRAY_INBOUND_WEBHOOK_URL` in `infra/cloudflare-email-worker/wrangler.toml`.
  3. Deploy with `cd infra/cloudflare-email-worker && npm install && npx wrangler deploy`.
  4. Route `receipts+*@yourdomain.com` (subaddressing) to the worker in Cloudflare Email Routing.
- **Telegram Bot:** Create a bot via `@BotFather`, set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, and a random `TELEGRAM_WEBHOOK_SECRET`, then register webhook `https://api.yourdomain.com/api/webhooks/telegram` with `secret_token`.
- **Meta WhatsApp Cloud API:** Set `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, and `WHATSAPP_PUBLIC_NUMBER`. Webhook URL: `https://api.yourdomain.com/api/webhooks/whatsapp`.
- **Outbound Email (Resend or Cloudflare):** Set `EMAIL_TRANSPORT=resend`, `RESEND_API_KEY`, `EMAIL_FROM_TRANSACTIONAL`, `EMAIL_FROM_MARKETING`, `EMAIL_REPLY_TO`, and `EMAIL_OPERATOR_LINE`.
- **Legal Operator Disclosure (GDPR / Impressum / CAN-SPAM):** For commercial deployments, set `NEXT_PUBLIC_OPERATOR_NAME`, `NEXT_PUBLIC_OPERATOR_EMAIL`, `NEXT_PUBLIC_OPERATOR_TAX_ID`, `NEXT_PUBLIC_OPERATOR_REGISTRY`, `NEXT_PUBLIC_OPERATOR_ADDRESS`, and `NEXT_PUBLIC_OPERATOR_JURISDICTION` as web build args, plus `EMAIL_OPERATOR_LINE` on the API container.
- **Cloudflare Turnstile:** Required in production if public `/contact` or `/emails/newsletter/subscribe` endpoints are enabled. Set `TURNSTILE_SECRET_KEY` (API) and `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (Web build arg).
- **Firestore Persistence & Realtime Pulse (GCP):** Set `GCP_PROJECT`, `CORGE_PROJECT_ID`, `CORGE_FIRESTORE_DB`, `FIREBASE_WEB_API_KEY`, and `NEXT_PUBLIC_FIREBASE_*` build args, and deploy `apps/api/firestore.rules`. Without Firebase config, the API automatically falls back to local file storage (`.corge/ledgertray-state.json`, mode `0600`) and SSE realtime updates.
- **Billing (Paddle):** Only needed if operating a SaaS instance. Set `PADDLE_*` variables and register webhook `https://api.yourdomain.com/api/billing/webhooks/paddle`.
- **Admin Analytics / Campaigns:** Set `ADMIN_ANALYTICS_KEY` to enable `GET /analytics/summary` and `POST /emails/admin/campaign` (returns `404` when unset in production).

## 6. Production Hardening Checklist

- Confirm `NODE_ENV=production` is set on both containers.
- Confirm `APP_ENCRYPTION_KEY` and `APP_SESSION_SECRET` are unique random 32+ byte values and backed up securely.
- Terminate TLS at your reverse proxy/load balancer with HTTP -> HTTPS redirect.
- Apply edge rate limiting at your CDN/WAF in front of `/api/*`, especially if running multiple API replicas.
- Leave `LEDGERTRAY_ENABLE_DEMO` unset unless intentionally running a public demo.
- Users connect their own AI provider keys (strict BYOK) inside the app under **Connections → AI Extraction**.
