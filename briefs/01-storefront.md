<task>
Build the professional Arabic RTL storefront for AutoVerse Smart Store in web/.

Read AGENTS.md and docs/ARCHITECTURE.md. The backend store API already exists under /api/store. Do not reintroduce WooCommerce, WordPress, or any commerce SaaS.

Requirements:
- Next.js App Router, TypeScript, mobile-first RTL, beautiful catalog UI suitable for Egyptian customers.
- Pages: home (hero, search, categories, featured, latest), category listing, product details with variants, cart, checkout, order confirmation.
- Checkout fields: name, mobile, governorate, city/area, detailed address, optional notes. COD only. Review step before submit.
- Send Idempotency-Key on place order. Show order number on confirmation.
- WhatsApp floating button using store settings.
- Empty/loading/error states. Accessible labels. Fast images from backend /uploads.
- NEXT_PUBLIC_API_URL from env, default http://localhost:3000
- Dockerfile for web on port 3001
- Looks premium: spacing, typography, product cards, sticky cart CTA on mobile.

Do not implement Telegram. Do not git commit. Do not add online payments.
</task>

<verification_loop>
cd web && npm install && npm run build
</verification_loop>

<action_safety>
Only touch web/ and docker-compose.yml if needed for the web service. Do NOT git commit.
</action_safety>

<structured_output_contract>
Report: pages built, files touched, build result, open gaps.
</structured_output_contract>
