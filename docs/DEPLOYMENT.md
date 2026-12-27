# Deployment

## Stack
- Nginx on port 80 → backend `:3000` and web `:3001`
- SQLite file is the source of truth
- Optional HTTPS via the host, Cloudflare Tunnel, or Certbot

## Local / VPS
1. Install Docker + Compose.
2. Copy `.env.example` to `.env` and set secrets.
3. Set `PUBLIC_BASE_URL` and `WEB_ORIGIN` to the public URL.
4. `docker compose -f docker-compose.prod.yml up -d --build`
5. أول تشغيل بيعمل قاعدة البيانات ويزرع المنتجات تلقائياً. لو احتجت إعادة الزرع على قاعدة فاضية: `docker compose -f docker-compose.prod.yml exec backend node dist/src/seed.js`

## Domain
Point the domain A record to the server IP, then set:
- `PUBLIC_BASE_URL=https://YOUR_DOMAIN`
- `WEB_ORIGIN=https://YOUR_DOMAIN`

Put TLS in front of Nginx with Certbot or Cloudflare.

## Telegram
The owner panel stays offline until `TELEGRAM_BOT_TOKEN` and `TELEGRAM_OWNER_IDS` are set.

## Shipping
Carrier keys are optional. Manual shipping works without them. See `docs/SHIPPING.md`.
