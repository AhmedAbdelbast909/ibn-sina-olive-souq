<task>
Implement Phase 4 integration for AutoVerse Smart Store.

Read AGENTS.md and docs/ARCHITECTURE.md.

1. WooCommerce webhook receiver at POST /webhooks/woocommerce
   - verify X-WC-Webhook-Signature as base64 HMAC-SHA256 of the RAW body
   - idempotent by X-WC-Webhook-Delivery-ID
   - handle ping with no signature
   - notify owner on new/cancelled orders without duplicates
2. Low-stock and out-of-stock notifications with unique event keys
3. Telegram send retries and logging
4. Versioned REST API /api/v1 for n8n with API key auth:
   - products list/get/create/update/stock
   - orders list/get/update status
   - inventory summary
   - sales summary
5. Custom n8n node package n8n-nodes-autoverse:
   - credentials: base URL + API key
   - resources: Product, Order, Inventory, Sales
   - npm run build must succeed
6. Sample n8n workflow JSON that uses HTTP Request against /api/v1 (no secrets)
7. docs for API, Telegram setup, WooCommerce webhooks, n8n node install

Do not make n8n the store engine.
Do not git commit. Do not write secrets.
</task>

<verification_loop>
From backend/: npm test && npm run lint && npm run typecheck
From n8n-nodes-autoverse/: npm run build
</verification_loop>

<action_safety>
Integration only. Do not git commit.
</action_safety>

<structured_output_contract>
Report: what changed, files, gate outcomes, leftovers.
</structured_output_contract>
