# Implementation plan — custom store

## Stack
- `backend/`: Fastify + TypeScript + grammY + SQLite (`node:sqlite`)
- `web/`: Next.js App Router, RTL Arabic storefront
- `n8n-nodes-autoverse/`: custom n8n node
- `docs/`: setup, Telegram, n8n, backup

## Credentials (only these)
- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_OWNER_IDS`
- `N8N_API_KEY` (we generate; optional)
- `SESSION_SECRET` / `PUBLIC_BASE_URL`

No WooCommerce keys. No WordPress passwords.

## Phases
1. Wipe WooCommerce/WordPress leftovers. Scaffold backend schema + store API + media.
2. Professional storefront: catalog, PDP, cart, COD checkout, confirmation.
3. Telegram control panel: products, orders, inventory, summary, settings.
4. n8n API + custom node + integration docs.
5. Tests, seed demo products, run locally, write Arabic setup docs.

## Out of scope
Online payments, CRM, accounting, WhatsApp AI, multi-tenant SaaS.
