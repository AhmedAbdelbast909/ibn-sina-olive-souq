# AutoVerse Smart Store

متجر مستقل مبني من الصفر. العملاء يطلبون من الموقع بالدفع عند الاستلام (COD)، وصاحب المتجر يدير كل حاجة من تليجرام فقط.

لا يعتمد على WooCommerce أو WordPress أو أي منصة متاجر جاهزة. البوت يتصل مباشرة بالـ backend الخاص بالمتجر. شركات الشحن اختيارية وتشمل شركات مصر والخليج الموثّقة في `docs/SHIPPING.md`.

## Architecture

- **Storefront**: Next.js (RTL, mobile-first) — calls `/api/store/*`
- **Backend**: Node.js + TypeScript + Fastify + SQLite (`node:sqlite`) — source of truth
- **Media**: files under `data/uploads`, served by backend
- **Telegram**: the admin control panel (products, stock, orders, settings) via grammY bot
- **n8n (optional)**: integration client of `/api/v1` with our own `N8N_API_KEY`

## Order lifecycle (COD only)

| Action | Status | Paid? |
|---|---|---|
| Place order | `pending` | no |
| Confirm / Prepare / Ship / Deliver | fulfillment status | no |
| Cash collected | fulfillment kept, `paid_at` set | yes |
| Cancel / reject | `cancelled` | no |

Stock is decremented atomically when an order is placed and restored on cancel. Stock never goes negative.

Shipping fees are quoted by governorate. See `docs/SHIPPING.md`.

## تشغيل

1. انسخ `.env.example` إلى `.env` وضع توكن تليجرام ورقم المالك.
2. `docker compose up -d --build` أو شغّل `backend` و `web` محلياً.
3. الـ API على المنفذ 3000 — الموقع على المنفذ 3001.

## اختبارات الخلفية

```bash
cd backend
npm install
npm test
npm run lint
npm run typecheck
```

## التكامل

n8n يتصل بـ `/api/v1` بمفتاح `N8N_API_KEY`. التفاصيل في `docs/`.
