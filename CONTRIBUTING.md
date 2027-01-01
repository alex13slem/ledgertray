# Contributing to LedgerTray

Thanks for your interest in contributing! LedgerTray is licensed under the [GNU AGPL-3.0](./LICENSE).

## Prerequisites

- **Node.js >= 24**
- **pnpm 11** (`corepack enable`)

## Local Setup

```bash
pnpm install
cp .env.example .env
pnpm dev:api   # http://127.0.0.1:8080
pnpm dev:web   # http://localhost:3000
```

Before opening a pull request, run:

```bash
pnpm typecheck
pnpm --filter @ledgertray/api test
```

## Core Invariants (Please Preserve)

1. **Strict BYOK AI:** Never add server-side fallback AI API keys or route customer documents through operator-owned AI accounts.
2. **No demo/live mixing:** Live Google-authenticated workspaces (`mode: "live"`) must read and write exclusively via `ledger-repository.ts` to the user's Google Sheet.
3. **English storage schema:** Keep Google Drive folder names, Google Sheets tab names/headers, and category enums in English. Translate UI labels only in `apps/web/src/i18n/messages/{en,he,ar,es,de}.json`.
4. **Integer millis for money:** Represent all monetary values as integer millis (`MILLIS_PER_UNIT = 1000`) to preserve 3-decimal `OMR` & `KWD` precision and avoid floating-point drift.
5. **Corge reserved routes:** Do not register custom routes on `/api/auth/session` (reserved by `@corgelabs/corge`). LedgerTray session routes live under `/api/session*`.
6. **Least-privilege Google OAuth:** Do not add restricted/sensitive Google scopes (`gmail.*`, full `drive`, broad `spreadsheets`) — keep OAuth strictly limited to `drive.file`.
7. **Never commit secrets or `.env*` files:** Use `.env.example` for configuration shape only.
8. **Positioning accuracy:** Keep copy focused on incoming receipt/invoice capture and pre-accounting organization (never claim `GoBD-Buchhaltung`, `MTD-certified`, or certified tax-invoicing status).

## Testing Expectations

Add automated tests (`apps/api/tests/*.test.ts`) for changes affecting:
- authentication, permissions, CSRF, or tenant isolation;
- money, VAT/tax splits, or rounding invariants;
- webhook signature verification, SSRF checks, or rate limits;
- multi-step workflows, rollback behavior, or data-shape invariants.

## Pull Request Checklist

- Keep changes focused and modular.
- Update relevant documentation or `.env.example` templates when adding configuration.
- Confirm `pnpm typecheck` and `pnpm --filter @ledgertray/api test` pass.
- Sign off your commits if possible (`git commit -s`) to certify the Developer Certificate of Origin (DCO). By submitting a contribution, you agree that it is licensed under [GNU AGPL-3.0](./LICENSE).
