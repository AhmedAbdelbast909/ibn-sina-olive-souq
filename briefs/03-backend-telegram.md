<task>
Implement Phase 3: Node.js + TypeScript backend and Telegram management bot for AutoVerse Smart Store.

Read AGENTS.md and docs/ARCHITECTURE.md.

Create backend/ with:
- typed env config, fail fast if required vars missing in production
- SQLite bot DB with schema from docs/IMPLEMENTATION_PLAN.md
- WooCommerce REST client with timeout and retry
- WordPress media upload via Application Passwords
- Telegram bot (grammY) with long polling for local and webhook for production
- authorize only TELEGRAM_OWNER_IDS; reject everyone else in Egyptian Arabic
- main menu: اضافة منتج، ادارة المنتجات، ادارة الطلبات، المخزون، ملخص المبيعات، اعدادات المتجر
- product wizard with images, preview, confirm, cancel, back to menu
- product list/search/edit/publish/unpublish/trash with confirmation
- orders: notify, confirm, cancel with confirmation, preparing, shipped, delivered, details, search
- inventory, low stock, sales summary that separates order value from collected COD revenue
- store settings
- audit logs
- never mark COD paid on fulfillment
- never print secrets

Add backend package.json scripts: test, lint, typecheck, dev, build.
Write unit tests for: unauthorized telegram user, COD not marked paid, webhook HMAC, negative stock rejected.

Do not git commit. Do not write real secrets; use .env.example.
</task>

<verification_loop>
From backend/:
  npm test
  npm run lint
  npm run typecheck
</verification_loop>

<action_safety>
Backend + Telegram only. Do not replace WooCommerce. Do not git commit.
</action_safety>

<structured_output_contract>
Report: what changed, files, gate outcomes, leftovers.
</structured_output_contract>
