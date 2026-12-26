<task>
Add n8n integration for the custom AutoVerse store.

1. Backend /api/v1 protected by Authorization: Bearer N8N_API_KEY
   - GET/POST/PATCH /api/v1/products
   - GET /api/v1/orders and PATCH status
   - GET /api/v1/inventory
   - GET /api/v1/summary
   - GET /api/v1/health
2. Update n8n-nodes-autoverse to call this API (products, orders, inventory, summary). Credentials: baseUrl + apiKey.
3. Write docs/N8N.md in Arabic+English: how to install the node, credentials, example workflows (new order webhook optional later; polling orders is enough for MVP), and that n8n is not the store engine.
4. Rewrite docs/SETUP_AR.md and docs/DEPLOYMENT.md for the custom stack (no WordPress).

Do not git commit. Do not add WooCommerce.
</task>

<verification_loop>
cd backend && npm test && npm run lint && npm run typecheck
cd n8n-nodes-autoverse && npm run build
</verification_loop>

<action_safety>
Do NOT git commit.
</action_safety>

<structured_output_contract>
Report API routes, node operations, docs written, gates.
</structured_output_contract>
