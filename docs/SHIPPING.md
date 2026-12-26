# الشحن

المتجر يحسب رسوم التوصيل حسب المحافظة أو مدينة الخليج، وبعد تأكيد الطلب يقدر يعمل بوليصة شحن.

الدفع عند الاستلام فقط. الشحن أو التسليم **لا** يعلّموا الطلب مدفوع.

## الشركات

### ربط مباشر بالـ API
- `bosta` بوسطة — مصر
- `mylerz` مايلرز — مصر
- `aramex` أرامكس — مصر والخليج
- `jtexpress` جي آند تي — مصر
- `shipblu` شيب بلو — مصر
- `turbo` تيربو — مصر
- `imile` آي مايل — مصر والخليج
- `smsa` سمسا — الخليج
- `naqel` ناقل — الخليج
- `aymakan` أي مكان — السعودية
- `zajil` زاجل — السعودية. حسابات الشركاء غالباً من غير COD، لذلك `ZAJIL_ALLOW_COD=true` لازم يتفعّل بعد موافقة زاجل.

### شركات من غير API عام موثّق
`egyptpost` البريد المصري / وصّلها، `r2s`، `sprint`، `wassel`، `movex`.
البوليصة بتتعمل من حساب الشركة، والمتجر بيسجّل رقم التتبع.

`manual` هو الوضع الافتراضي.

المفاتيح في متغيرات البيئة فقط. الشركة غير المربوطة بترجع `*_not_configured`.

## التسعير

`GET /api/store/shipping/quote?governorate=القاهرة&subtotal_cents=10000`

| المنطقة | الرسوم بالقروش |
|---|---|
| القاهرة والجيزة والقليوبية | 5000 |
| الإسكندرية | 6000 |
| الدلتا | 7000 |
| القناة | 7500 |
| الصعيد | 8500 |
| المحافظات البعيدة | 10000 |
| مدن الخليج | 15000 |

`GET /api/store/shipping/providers` يعرض الشركات وحالة الربط من غير المفاتيح.

## إنشاء الشحنة

من تليجرام: زر **شحن** ثم اختيار الشركة.
أو:

```bash
curl -X POST http://localhost:3000/api/admin/orders/AV-YYYYMMDD-0001/ship ^
  -H "Authorization: Bearer %ADMIN_API_KEY%" ^
  -H "Content-Type: application/json" ^
  -d "{\"provider\":\"aramex\"}"
```

لبريد مصر والشركات اللي من غير API ابعت `tracking_number`.

## الويب هوك

- بوسطة: `{PUBLIC_BASE_URL}/api/webhooks/bosta` مع `BOSTA_WEBHOOK_SECRET`
- باقي الشركات: `{PUBLIC_BASE_URL}/api/webhooks/<provider>` مع `CARRIER_WEBHOOK_SECRET`

التسليم يحدّث الحالة إلى `delivered` من غير `paid_at`.
