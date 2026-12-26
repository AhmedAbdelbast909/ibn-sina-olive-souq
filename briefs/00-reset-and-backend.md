<task>
Rebuild AutoVerse Smart Store from scratch as a custom independent shop. The current repo still contains leftover WordPress/WooCommerce files. Remove that architecture completely.

Read AGENTS.md, docs/ARCHITECTURE.md, and docs/IMPLEMENTATION_PLAN.md first. Those files are the contract.

Do this in the repo at C:\Users\ahmed\Desktop\New folder:

1. Delete leftover commerce-platform files:
   - wordpress/
   - any WooCommerce/WordPress docs that contradict the new architecture (rewrite README.md, docs/SETUP_AR.md, docs/DEPLOYMENT.md, .env.example, docker-compose.yml)
   Keep Claude.lnk and .vscode untouched.
   Keep n8n-nodes-autoverse/ but it will be updated in a later task; do not spend this task on n8n UI.

2. Create a custom backend in backend/ (replace the old WooCommerce client):
   - TypeScript, Fastify, grammY later is OK to stub, SQLite via node:sqlite (no better-sqlite3 native build)
   - Schema: categories, products, product_images, product_variants, orders, order_items, store_settings, authorized_users, sessions, audit_logs, notification_attempts, api_keys
   - Domain rules:
     - stock never negative
     - placing an order decrements stock atomically
     - cancel restores stock
     - COD orders start as pending and unpaid
     - paid_at is set only by explicit cash-collection action
   - Public store API under /api/store:
     - GET /api/store/settings
     - GET /api/store/categories
     - GET /api/store/products?search&category&page
     - GET /api/store/products/:slug
     - POST /api/store/orders  (checkout, Idempotency-Key header required)
     - GET /api/store/orders/:number?phone=  (confirmation lookup)
   - Serve uploaded images from /uploads/*
   - Health: GET /health
   - Seed script with a few demo Arabic products and placeholder images so the catalog is not empty
   - .env.example with only TELEGRAM_*, N8N_API_KEY, PUBLIC_BASE_URL, DATABASE_PATH, UPLOAD_DIR, PORT
   - Tests for: stock cannot go negative, duplicate Idempotency-Key does not create two orders, cancel restores stock, COD order is unpaid

3. docker-compose.yml should run backend (and later web). No MariaDB/WordPress.

4. README.md in Arabic+English: this is a custom store, Telegram is the admin, no WooCommerce.

Do NOT implement the full Next.js storefront or full Telegram wizard in this task.
Do NOT git commit.
Do NOT read Desktop API key files.
Do NOT add WooCommerce, WordPress, Shopify, or any third-party commerce SDK.
</task>

<verification_loop>
Run and make green before finishing:
  cd backend && npm install && npm test && npm run lint && npm run typecheck
Confirm no wordpress/ directory remains.
Confirm git status shows only intended files.
</verification_loop>

<action_safety>
Scope: architecture reset + backend/store API + seed + tests.
No unrelated refactors outside this repo.
Do NOT git add or git commit.
</action_safety>

<structured_output_contract>
End with:
  1. What changed and why
  2. Files touched
  3. Gate outcomes with counts
  4. Anything left open
</structured_output_contract>
