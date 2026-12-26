<task>
Implement the Telegram store control panel in backend/ for AutoVerse Smart Store.

Read AGENTS.md and docs/ARCHITECTURE.md. Telegram is the only admin UI. Egyptian Arabic, inline keyboards, /start returns to main menu, cancel incomplete wizards.

Authorized TELEGRAM_OWNER_IDS only. Reject everyone else.

Main menu:
- إضافة منتج (wizard: photos, name, description, price, variants yes/no, stock, category, preview, confirm)
- إدارة المنتجات (list+pagination, search, edit, publish/unpublish, archive with confirmation)
- الطلبات (new/confirmed/cancelled/completed, search by number or phone, confirm/prepare/ship/deliver/cancel with confirmation on cancel)
- المخزون (stock, low stock, out of stock, update qty, never negative)
- ملخص المبيعات (today count/value, pending, confirmed, completed). Distinguish order value from collected cash.
- إعدادات المتجر (name, phone, WhatsApp, shipping fee, low-stock threshold, open/closed)

On new order, notify owner with full details and action buttons.
Never mark paid on confirm/ship/deliver. Separate "تم التحصيل" action sets paid_at.
Upload product photos to local UPLOAD_DIR, not WordPress.
Audit log management actions.

Do not git commit. Do not add WooCommerce.
</task>

<verification_loop>
cd backend && npm test && npm run lint && npm run typecheck
</verification_loop>

<action_safety>
Touch backend Telegram/media/order notification code only as needed. Do NOT git commit.
</action_safety>

<structured_output_contract>
Report wizard flow, files, gates, gaps.
</structured_output_contract>
