# AutoVerse Smart Store — Architecture (custom, from scratch)

## Goal
A standalone online store. Customers shop on a beautiful Arabic website. The owner runs products, stock, and orders entirely from Telegram. No WooCommerce. No WordPress. No third-party commerce APIs.

## Runtime
```
Customer browser
    -> web (Next.js storefront, RTL)
        -> backend REST (/api/store/*)

Telegram
    -> backend bot (grammY)
        -> same domain services (products, orders, stock, settings)

n8n (optional)
    -> backend /api/v1 with our own API key
    -> custom node n8n-nodes-autoverse

Files
    -> data/uploads (product images)
    -> data/store.sqlite (source of truth)
```

## Source of truth
The SQLite database owns:
- products, images, categories, variants, stock
- carts / checkout sessions
- orders and order items
- shipping rules, shipments, and carrier webhook events
- store settings
- authorized Telegram users, bot sessions, audit logs
- n8n API key hashes
- notification idempotency keys

## Order lifecycle (COD)
| Action | Status | Paid? |
|---|---|---|
| Customer places order | `pending` | no |
| Confirm | `confirmed` | no |
| Preparing | `preparing` | no |
| Shipped | `shipped` | no |
| Delivered | `delivered` | no |
| Cash collected | keep fulfillment status, `paid_at` set | yes |
| Cancel / reject | `cancelled` | no |

Stock is reserved/decremented when the order is placed and restored on cancel. Stock never goes negative.

## Storefront
- Home: logo, search, categories, featured, latest, WhatsApp button, footer
- Category listing, product details, variants
- Cart: qty, remove, subtotal, shipping, total
- Checkout: name, mobile, governorate, city, address, notes
- Review then submit, confirmation with order number
- Idempotency key to prevent double orders

## Telegram (Egyptian Arabic)
Main menu: add product, products, orders, inventory, sales summary, settings.
Add-product wizard: photos → name → description → price → variants? → stock → category → preview → confirm.
Confirm before cancel/delete. Soft-delete products.

## n8n
Documented REST:
- GET/POST/PATCH products
- GET/PATCH orders
- GET inventory
- GET sales summary
Auth: `Authorization: Bearer <N8N_API_KEY>`

## Security
Telegram allow-list, input validation, rate limits, audit log, hashed n8n keys, no secrets in Telegram messages.
Carrier keys stay in environment variables. Admin shipping routes require `ADMIN_API_KEY`. Bosta webhooks require `BOSTA_WEBHOOK_SECRET`. Delivered shipments never set `paid_at`.
