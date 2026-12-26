# AutoVerse Smart Store — agent rules

## Product
Independent Arabic-first COD store built from scratch. Customers browse products and place cash-on-delivery orders. The owner manages the entire shop from Telegram only.

This is **not** WooCommerce, WordPress, Shopify, or any hosted commerce platform. No third-party store APIs. The only external service required to operate the shop is Telegram.

## Architecture (do not change)
- Storefront: custom Next.js (or equivalent) app, RTL, mobile-first, professional catalog UI.
- Backend: Node.js + TypeScript. Owns products, variants, stock, carts, orders, shipping, media, settings.
- Database: SQLite locally (file), documented path to Postgres later. This database is the source of truth.
- Media: files stored on disk under `data/uploads`, served by the backend. No WordPress media.
- Telegram Bot talks only to this backend. Telegram is the store control panel.
- n8n is an optional integration client of `/api/v1`. It is not the store engine.
- Custom n8n node package: `n8n-nodes-autoverse`.

## Hard constraints
- Do not add WooCommerce, WordPress, Shopify, or any commerce SaaS.
- Do not require API keys from any service except Telegram (and an optional n8n API key we generate ourselves).
- Secrets only in environment variables. Never commit `.env` or keys.
- COD only. Never mark an order paid because it was confirmed, shipped, or delivered.
- Restrict Telegram to authorized user IDs.
- Prefer soft-delete / archive over permanent product delete. Confirm destructive actions.
- Arabic (simple Egyptian) Telegram UI. Beautiful RTL storefront suitable for Egyptian customers.
- Do not add online payments, CRM, accounting, AI sales agents, or multi-tenant admin.

## Gates
From repo root after install:
- `npm test` in `backend/`
- `npm run lint` and `npm run typecheck` in `backend/`
- `npm run build` in `web/`
- `npm run build` in `n8n-nodes-autoverse/`
Do not git commit. Leave work uncommitted for review.
