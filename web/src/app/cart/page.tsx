"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useCartHydrated, useCartStore } from "@/lib/cart"
import { formatPriceWithSymbol, storeApi, type GovernorateOption, type ShippingQuote } from "@/lib/api"
import { ProductImage } from "@/components/product-image"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { EmptyState, LoadingSpinner } from "@/components/empty-state"
import { PageShell } from "@/components/layout/page-shell"
import { ShippingNote } from "@/components/shipping-note"
import { COUNTRIES, matchListedName } from "@/lib/locations"
import { useSettings } from "@/hooks/use-settings"
import { Minus, Plus } from "lucide-react"

export default function CartPage(): React.ReactElement {
  const router = useRouter()
  const { items, remove, setQuantity, subtotal, itemCount } = useCartStore()
  const cartHydrated = useCartHydrated()
  const [governorates, setGovernorates] = useState<GovernorateOption[]>([])
  const [country, setCountry] = useState("")
  const [destination, setDestination] = useState("")
  const [customDestination, setCustomDestination] = useState(false)
  const [typedDestination, setTypedDestination] = useState("")
  const [quote, setQuote] = useState<ShippingQuote | null>(null)
  const [quoteLoading, setQuoteLoading] = useState(false)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const { data: settings } = useSettings()
  const cartSubtotal = subtotal()
  const freeThreshold = settings?.free_shipping_threshold_cents ?? 0
  const remainingForFree = freeThreshold > 0 ? Math.max(0, freeThreshold - cartSubtotal) : 0
  const freeProgress = freeThreshold > 0 ? Math.min(100, Math.round((cartSubtotal / freeThreshold) * 100)) : 0

  useEffect(() => {
    storeApi
      .listGovernorates()
      .then((res) => setGovernorates(res.data))
      .catch(() => setGovernorates([]))
  }, [])

  useEffect(() => {
    if (!destination) {
      setQuote(null)
      setQuoteError(null)
      return
    }
    let cancelled = false
    setQuoteLoading(true)
    setQuoteError(null)
    storeApi
      .quoteShipping(destination, cartSubtotal)
      .then((res) => {
        if (!cancelled) setQuote(res)
      })
      .catch((err) => {
        if (!cancelled) {
          setQuote(null)
          setQuoteError(err instanceof Error ? err.message : "تعذّر حساب رسوم الشحن")
        }
      })
      .finally(() => {
        if (!cancelled) setQuoteLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [destination, cartSubtotal])

  if (!cartHydrated) {
    return (
      <PageShell className="py-16 text-center">
        <LoadingSpinner className="mx-auto" />
      </PageShell>
    )
  }

  if (itemCount() === 0) {
    return (
      <PageShell>
        <EmptyState
          title="السلة فارغة"
          description="لسه مضفتش منتجات. اختار من المتجر وارجع هنا."
          action={
            <Button variant="outline" onClick={() => router.push("/products")}>
              شوف المنتجات
            </Button>
          }
        />
      </PageShell>
    )
  }

  return (
    <PageShell>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">السلة</h1>
        <Link href="/products" className="text-sm font-medium text-teal-800">
          كمّل تسوق
        </Link>
      </div>

      <div className="space-y-3">
        {items.map((item) => (
          <article key={item.variant_id} className="rounded-2xl border border-stone-200 bg-white p-3">
            <div className="flex gap-3">
              <div className="size-20 shrink-0 overflow-hidden rounded-xl bg-stone-100">
                <ProductImage
                  src={item.image_url}
                  alt={item.product_name}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold leading-6 text-stone-900">{item.product_name}</p>
                {item.variant_name && <p className="text-sm text-stone-500">{item.variant_name}</p>}
                <p className="mt-1 font-bold text-teal-800">
                  {formatPriceWithSymbol(item.unit_price_cents * item.quantity)}
                </p>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between">
              <div className="inline-flex items-center rounded-xl border border-stone-200">
                <button
                  type="button"
                  onClick={() => setQuantity(item.variant_id, item.quantity - 1)}
                  className="flex size-10 items-center justify-center text-stone-700"
                  aria-label="تقليل الكمية"
                >
                  <Minus className="size-4" />
                </button>
                <span className="min-w-8 text-center text-sm font-semibold">{item.quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity(item.variant_id, item.quantity + 1)}
                  className="flex size-10 items-center justify-center text-stone-700"
                  aria-label="زيادة الكمية"
                >
                  <Plus className="size-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => remove(item.variant_id)}
                className="text-sm font-medium text-red-600"
              >
                إزالة
              </button>
            </div>
          </article>
        ))}
      </div>

      <section className="mt-4 rounded-2xl border border-stone-200 bg-white p-4">
        {freeThreshold > 0 && (
          <div className="mb-4 rounded-xl bg-teal-50 px-3 py-3">
            <p className="text-sm font-semibold text-stone-800">
              {remainingForFree > 0
                ? `باقي ${formatPriceWithSymbol(remainingForFree)} عشان توصل لحد الشحن المجاني`
                : "وصلت لحد الشحن المجاني. الشحن يتحدد بعد اختيار العنوان."}
            </p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
              <div className="h-full rounded-full bg-teal-800" style={{ width: `${freeProgress}%` }} />
            </div>
          </div>
        )}
        <div className="flex justify-between text-sm">
          <span className="text-stone-600">المجموع</span>
          <span className="font-semibold">{formatPriceWithSymbol(subtotal())}</span>
        </div>
        <div className="mt-3">
          <Select
            id="cart_country"
            label="الدولة"
            value={country}
            onChange={(e) => {
              setCountry(e.target.value)
              setDestination("")
              setCustomDestination(false)
              setTypedDestination("")
            }}
          >
            <option value="">اختر الدولة</option>
            {COUNTRIES.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name}
              </option>
            ))}
          </Select>
          {country && (
            <div className="mt-3">
              <Select
                id="cart_destination"
                label={country === "EG" ? "المحافظة" : "المدينة"}
                value={customDestination ? "__custom__" : destination}
                onChange={(e) => {
                  const value = e.target.value
                  if (value === "__custom__") {
                    setCustomDestination(true)
                    setTypedDestination("")
                    setDestination("")
                    return
                  }
                  setCustomDestination(false)
                  setDestination(value)
                }}
              >
                <option value="">{country === "EG" ? "اختر المحافظة" : "اختر المدينة"}</option>
                {governorates
                  .filter((g) => (g.country || "EG") === country)
                  .map((g) => (
                    <option key={g.name} value={g.name}>
                      {g.name}
                    </option>
                  ))}
                <option value="__custom__">هكتبها بنفسي</option>
              </Select>
              {customDestination && (
                <div className="mt-3">
                  <Input
                    id="cart_typed_destination"
                    label={country === "EG" ? "اكتب اسم المحافظة" : "اكتب اسم المدينة"}
                    value={typedDestination}
                    onChange={(e) => {
                      const value = e.target.value
                      setTypedDestination(value)
                      const names = governorates
                        .filter((g) => (g.country || "EG") === country)
                        .map((g) => g.name)
                      setDestination(matchListedName(value, names) ?? "")
                    }}
                    error={
                      typedDestination.trim() && !destination
                        ? "الاسم ده مش ضمن الأماكن المتاحة للتوصيل"
                        : undefined
                    }
                  />
                </div>
              )}
            </div>
          )}
        </div>
        <div className="mt-2 flex justify-between text-sm">
          <span className="text-stone-600">التوصيل</span>
          <span className="font-semibold">
            {quoteLoading
              ? "جاري الحساب..."
              : quote
                ? quote.free
                  ? "مجاناً"
                  : formatPriceWithSymbol(quote.fee_cents)
                : "يتحدد بعد اختيار العنوان"}
          </span>
        </div>
        {quote && (
          <p className="mt-1 text-xs text-stone-500">مدة التوصيل المتوقعة: {quote.eta_days}</p>
        )}
        {quoteError && <p className="mt-1 text-xs text-red-600">{quoteError}</p>}
        <div className="mt-2 flex justify-between text-sm font-bold">
          <span>الإجمالي التقديري</span>
          <span className="text-teal-800">
            {quote ? formatPriceWithSymbol(cartSubtotal + quote.fee_cents) : "يظهر بعد اختيار العنوان"}
          </span>
        </div>
        <p className="mt-2 text-sm font-medium text-stone-800">
          الإجمالي النهائي يتأكد في إتمام الطلب بعد كتابة العنوان.
        </p>
        <div className="mt-3">
          <ShippingNote compact />
        </div>
        <Link
          href="/checkout"
          className="mt-4 inline-flex w-full items-center justify-center rounded-lg bg-teal-800 px-6 py-3 text-base font-medium text-white hover:bg-teal-800"
        >
          كمّل الطلب
        </Link>
      </section>
    </PageShell>
  )
}
