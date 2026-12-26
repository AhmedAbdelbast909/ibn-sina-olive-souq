<task>
Implement Phase 2 storefront for AutoVerse Smart Store.

Read AGENTS.md, docs/ARCHITECTURE.md, docs/IMPLEMENTATION_PLAN.md, and the existing WordPress theme/plugin from Phase 1.

Flesh out wordpress/themes/autoverse-store into a professional, mobile-first, Arabic RTL WooCommerce theme:

Homepage:
- store logo and name
- navigation
- product search
- categories
- featured products
- latest products
- product grid
- contact info
- WhatsApp button
- footer

Also:
- category archive
- product details with gallery, price, sale price, SKU, availability, variations
- variable products require option selection; unavailable variations cannot be ordered
- cart: add/remove/qty, subtotal, shipping, total
- simplified COD checkout: name, mobile, governorate, city/area, detailed address; optional notes and delivery instructions
- review before submit
- confirmation page with order number and summary
- duplicate-submit protection
- stock validation
- store closed state if availability option is off

Keep WooCommerce as the commerce engine. Do not build a custom cart engine.
Do not implement Telegram or n8n in this phase.
Do not git commit. Do not write secrets.
</task>

<verification_loop>
Confirm theme files exist and PHP has no obvious syntax errors.
If WordPress is running, load homepage/cart/checkout and report HTTP status.
</verification_loop>

<action_safety>
Only storefront/theme/checkout UX. Do not change backend architecture.
Do NOT git add or commit.
</action_safety>

<structured_output_contract>
Report: what changed, files touched, verification, leftovers.
</structured_output_contract>
