<p align="center">
  <a href="https://ledgertray.com">
    <img src="./docs/assets/banner.png" alt="LedgerTray — Your receipts, your Drive, your AI key. Zero lock-in receipt ledger for freelancers and small teams." width="100%" />
  </a>
</p>

# LedgerTray

Open-source, strict **Bring Your Own Key (BYOK)** receipt & invoice ledger built on your own **Google Drive** and **Google Sheets**.

Built with TypeScript, [`@corgelabs/corge`](https://github.com/corgelabs/corge) (MIT), Next.js 16, React 19, Tailwind CSS v4, Ark UI (`@ledgertray/ui`), and `next-intl`.

- **Live site:** https://ledgertray.com
- **Interactive demo (no login):** https://app.ledgertray.com/en/demo
- **License:** [GNU AGPL-3.0](./LICENSE)

## Why LedgerTray

- **Customer-owned database:** Your **Google Drive** stores original receipt photos/PDFs (`LedgerTray/<Workspace>/YYYY-MM/{In Review|Approved|Returned}/`) and your **2-tab English Google Sheet** (`Invoices & Expenses` + `Monthly Summary`) acts as the primary ledger database.
- **Least-privilege OAuth (`drive.file` only):** Requests only `openid`, `email`, `profile`, and `https://www.googleapis.com/auth/drive.file`. LedgerTray cannot read existing Drive files or your Gmail inbox.
- **Strict BYOK AI:** LedgerTray does not host AI models, resell tokens, or fall back to server-side keys. Connect your own **Google Gemini** (free tier or paid), **OpenAI**, **Anthropic**, or **OpenRouter** API key — or enter receipts manually.
- **Exact multi-currency math:** All monetary values use integer **millis** (`MILLIS_PER_UNIT = 1000`), preserving 3-decimal precision for `OMR` and `KWD` alongside VAT/MwSt/IVA/TRN splits.
- **5 UI locales & 11 tax profiles:** `en`, `he` (RTL), `ar` (RTL, Western tabular digits), `es`, and `de`, with accountant summary CSV (formula-safe UTF-8 BOM) and client-side LTR/RTL PDF exports.
- **Multi-channel intake:** Web/PWA camera & PDF upload, personal email forwarding (Cloudflare Email Routing Worker), **Telegram Bot** (`grammy`), and **Meta WhatsApp Cloud API** forwarding.
- **Automations & AI agents:** Native Streamable HTTP **MCP server** (`/api/mcp`) with SHA-256 hashed scoped Bearer tokens (`read` / `read_write`) and SSRF-hardened, DNS-pinned HMAC-signed outbound webhooks (Make, Zapier, n8n).

## Scope & Positioning

LedgerTray is an **incoming receipt/invoice capture and pre-accounting expense organization tool** for freelancers, small businesses, and their accountants.

It is **not**:
- bank cashflow tracking, bank reconciliation, corporate cards, or full ERP/GL accounting;
- in Germany (`DE`), strictly `Beleg-Vorerfassung / Belegablage für den Steuerberater` (never `GoBD-Buchhaltung`);
- in the United Kingdom (`UK`), strictly receipt collection for Self Assessment (never `MTD-certified`);
- in Israel (`IL`), incoming receipt/expense organization (not a certified tax-invoicing system).

## Self-Hosted vs. Hosted Cloud

| Capability | Self-Hosted (AGPL-3.0) | Hosted Free Core (`$0`) | Hosted Pro (`$6/mo`, `$49/yr`, or `$99` Lifetime) |
| --- | :---: | :---: | :---: |
| Web/PWA upload & manual entry | Yes | Yes | Yes |
| Strict BYOK AI OCR | Yes | Yes | Yes |
| Google Drive & 2-tab Sheets sync (`drive.file`) | Yes | Yes | Yes |
| Tax splits & 3-decimal `OMR`/`KWD` precision | Yes | Yes | Yes |
| Personal email forwarding (requires Worker) | Yes | Yes | Yes |
| Telegram forwarding | Yes (own bot) | — | Yes |
| Accountant PDF & formula-safe CSV export | Yes | — | Yes |
| Native MCP server (`/api/mcp`) & HMAC webhooks | Yes | — | Yes |
| Managed Cloud Run hosting & updates | You manage | Managed | Managed (Paddle MoR) |

## Quickstart (Local Development)

Prerequisites: **Node.js >= 24** and **pnpm 11** (`corepack enable`).

```bash
pnpm install
cp .env.example .env
# Start API on http://127.0.0.1:8080 and Web on http://localhost:3000
pnpm dev:api
pnpm dev:web
```

Verify types and tests:

```bash
pnpm typecheck
pnpm --filter @ledgertray/api test
```

## Documentation

- [Architecture & Data Flow](./ARCHITECTURE.md)
- [Self-Hosting Guide](./docs/SELF-HOSTING.md)
- [Security Policy & Threat Model](./SECURITY.md)
- [Contributing Guidelines](./CONTRIBUTING.md)

## Legal & Policies (Hosted Service)

- Privacy Policy: `https://ledgertray.com/en/privacy`
- Terms & Conditions: `https://ledgertray.com/en/terms`
- Refund Policy (14-day, Paddle MoR): `https://ledgertray.com/en/refunds`

## License

Licensed under the [GNU Affero General Public License v3.0 (AGPL-3.0)](./LICENSE).
