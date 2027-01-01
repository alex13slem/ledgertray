# Security Policy

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately via:
1. **GitHub Private Vulnerability Reporting** (Security tab -> *Report a vulnerability*), or
2. Email: **`support@ledgertray.com`** with `[SECURITY]` in the subject line.

Please include reproduction steps, affected endpoint/file, and expected impact. We aim to acknowledge reports within **48 hours** and provide an initial remediation plan within **7 days**.

## Security Architecture Summary

- **Strict BYOK AI:** LedgerTray never stores or falls back to server-side AI API keys. Requests go directly to hardcoded HTTPS provider endpoints (`generativelanguage.googleapis.com`, `api.openai.com`, `api.anthropic.com`, `openrouter.ai`).
- **Least-privilege Google OAuth:** Uses only `openid`, `email`, `profile`, and `https://www.googleapis.com/auth/drive.file`.
- **Encryption at rest:** User OAuth tokens, BYOK AI keys, and outbound webhook secrets are encrypted using AES-256-GCM with domain-separated keys (`APP_ENCRYPTION_KEY`) and random 12-byte IVs.
- **Hashed tokens:** Personal MCP Bearer tokens (`lt_mcp_...`) are stored strictly as SHA-256 hashes and verified with constant-time comparison.
- **Webhook integrity:** Incoming Paddle, Telegram, WhatsApp, and Cloudflare Email Worker webhooks fail closed when secrets are unset and verify signatures using `timingSafeEqual` (with timestamp tolerance windows for HMAC webhooks).
- **SSRF defense:** Outbound webhooks enforce HTTPS, restrict ports to `443`/`8443`, reject redirects, validate resolved IPs with `ipaddr.js` (blocking private, loopback, link-local, CGNAT, NAT64, IPv4-mapped, and metadata addresses), and pin the validated IP during TLS connection setup.
- **Demo isolation:** Demo requests never share live session cookies. In deployed environments, shared base demo tenants are read-only, the static demo MCP token reads an immutable seed snapshot, outbound webhooks are simulated only, and write-scoped MCP tokens and messaging channel mutations are disabled in demo mode.
- **Formula-injection defense:** User/OCR text written to Google Sheets and CSV exports is neutralized against spreadsheet formula execution.

## Production Self-Hosting Requirements

If you deploy LedgerTray to a public server:

1. **Always set `NODE_ENV=production`** (or run on a managed GCP runtime that sets `K_SERVICE`/`GCP_PROJECT`). Outside deployed environments, local-development fallbacks are used for secrets, Turnstile checks, and `ADMIN_ANALYTICS_KEY`.
2. **Generate strong random secrets** (32+ bytes each) for `APP_ENCRYPTION_KEY` and `APP_SESSION_SECRET`. Never reuse example values.
3. **Keep demo mode off unless intended:** Leave `LEDGERTRAY_ENABLE_DEMO` unset (`false`).
4. **Configure proxy IP handling correctly:** Only set `TRUST_CLOUDFLARE_HEADERS=true` if your origin is strictly reachable through Cloudflare. Otherwise leave it unset and set `TRUST_PROXY_HOPS` to match your trusted reverse-proxy count so IP rate limits cannot be spoofed.
5. **Configure `TURNSTILE_SECRET_KEY`** if you expose public contact or newsletter forms (deployed environments fail closed without it).
6. **Local state file permissions:** When not using Firestore, the API stores encrypted state in `.corge/ledgertray-state.json` with mode `0600`. Run behind a restricted user account and back up encrypted state securely.

## Known Architectural Limits

- Single-instance in-memory caches hold OAuth `consumedNonces` (mitigated by single-use Google authorization codes and `lt_oauth_nonce` cookie binding), Telegram/WhatsApp dedup maps, and IP/token rate-limit buckets. Multi-instance deployments behind a load balancer should enforce edge rate limits at the CDN/WAF layer as well.

## Out of Scope

- Data modifications inside your own browser's ephemeral `/demo` sandbox.
- Terms, retention, or training policies of third-party BYOK AI providers you choose to connect (use paid/zero-retention API tiers for confidential receipts).
- Social engineering, physical attacks, or vulnerabilities in unpatched third-party platforms outside LedgerTray's code.
