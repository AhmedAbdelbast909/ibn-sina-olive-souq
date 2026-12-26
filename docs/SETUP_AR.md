# إعداد سريع (عربي)

## 1) البيئة
```bash
cp .env.example .env
# عدل .env وضع TELEGRAM_BOT_TOKEN و TELEGRAM_OWNER_IDS ورقم المالك
```

## 2) التشغيل
```bash
docker compose up -d --build
# أو محلياً:
cd backend && npm install && npm run dev
```

الـ API على المنفذ 3000 والموقع على 3001.

## 3) البيانات التجريبية
```bash
cd backend && npm run seed
```
يهنئ الكتالوج بعدة منتجات عربية وصور placeholder.

## 4) تليجرام (لوحة التحكم)
- أنشئ بوت من BotFather وضع `TELEGRAM_BOT_TOKEN`.
- ضع رقم تليجرام الخاص بك في `TELEGRAM_OWNER_IDS` (فاصلة بين الأرقام إن وجد أكثر من واحد).
- للتطوير المحلي `TELEGRAM_MODE=polling`.

## 5) n8n (اختياري)
- عيّن `N8N_API_KEY` في `.env`.
- ابنِ الحزمة: `cd n8n-nodes-autoverse && npm run build`.
- يربط n8n بـ `/api/v1` برأس `Authorization: Bearer <N8N_API_KEY>`.

## 6) الشحن
- سيّب `SHIPPING_PROVIDER=manual` لو هتشحن بنفسك.
- اربط أي شركة متاحة من `.env.example`: بوسطة، مايلرز، أرامكس، جي آند تي، شيب بلو، تيربو، آي مايل، سمسا، ناقل، أي مكان، زاجل.
- البريد المصري وR2S وسبرنت ووصّل وموفكس بيتسجلوا برقم التتبع لأنهم من غير API عام موثّق.
- إنشاء البوليصة من تليجرام أو عبر `POST /api/admin/orders/:number/ship` بمفتاح `ADMIN_API_KEY`.
- التفاصيل في `docs/SHIPPING.md`.
- إدارة المنتجات والمخزون والإعدادات من تليجرام.

## ملاحظة COD
حالات التجهيز والشحن **لا** تعني أن المال اتحصّل. التحصيل من إجراء «تم التحصيل» فقط ويضبط `paid_at`. الطلب يبدأ `pending` وغير مدفوع.
