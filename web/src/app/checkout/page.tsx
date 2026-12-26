"use client"

import { useState, useCallback, useEffect } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useCartHydrated, useCartStore } from "@/lib/cart"
import {
  storeApi,
  formatPriceWithSymbol,
  checkoutErrorMessage,
  type CartItem,
  type GovernorateOption,
  type ShippingQuote,
} from "@/lib/api"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { LoadingSpinner, ErrorState } from "@/components/empty-state"
import { useSettings } from "@/hooks/use-settings"
import { HelpCircle, CheckCircle2 } from "lucide-react"

type Step = "form" | "review" | "confirmed" | "error"

type FormData = {
  customer_name: string
  customer_phone: string
  governorate: string
  city: string
  customer_address: string
  notes: string
  coupon_code: string
}

const emptyForm: FormData = {
  customer_name: "",
  customer_phone: "",
  governorate: "",
  city: "",
  customer_address: "",
  notes: "",
  coupon_code: "",
}

export default function CheckoutPage(): React.ReactElement | null {
  const router = useRouter()
  const { items, subtotal, itemCount, clear } = useCartStore()
  const cartHydrated = useCartHydrated()
  const { data: settings } = useSettings()
  const cartSubtotal = subtotal()
  const [quote, setQuote] = useState<ShippingQuote | null>(null)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [governorates, setGovernorates] = useState<GovernorateOption[]>([])
  const shipping = quote?.fee_cents ?? 0
  const [discount, setDiscount] = useState(0)
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null)
  const [couponError, setCouponError] = useState<string | null>(null)
  const total = Math.max(0, cartSubtotal - discount) + shipping

  const [step, setStep] = useState<Step>("form")
  const [form, setForm] = useState<FormData>(emptyForm)
  const [errors, setErrors] = useState<Partial<Record<keyof FormData, string>>>(
    {},
  )
  const [isLoading, setIsLoading] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [orderNumber, setOrderNumber] = useState<string | null>(null)
  const [confirmedTotal, setConfirmedTotal] = useState<number | null>(null)
  const [confirmedItems, setConfirmedItems] = useState<CartItem[]>([])
  const [idempotencyKey] = useState(() => crypto.randomUUID())

  useEffect(() => {
    storeApi
      .listGovernorates()
      .then((res) => setGovernorates(res.data))
      .catch(() => {
        setGovernorates([])
        setQuoteError("تعذّر تحميل المحافظات")
      })
  }, [])

  useEffect(() => {
    if (!form.governorate) {
      setQuote(null)
      setQuoteError(null)
      return
    }
    let cancelled = false
    storeApi
      .quoteShipping(form.governorate, cartSubtotal)
      .then((res) => {
        if (!cancelled) {
          setQuote(res)
          setQuoteError(null)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setQuote(null)
          setQuoteError(err instanceof Error ? err.message : "تعذّر حساب رسوم الشحن")
        }
      })
    return () => {
      cancelled = true
    }
  }, [form.governorate, cartSubtotal])

  const validate = useCallback((): boolean => {
    const next: Partial<Record<keyof FormData, string>> = {}
    if (!form.customer_name.trim() || form.customer_name.trim().length < 3)
      next.customer_name = "اكتب الاسم بالكامل"
    if (!form.customer_phone.trim()) next.customer_phone = "رقم الموبايل مطلوب"
    else if (!isValidCheckoutPhone(form.customer_phone.trim(), form.governorate, governorates))
      next.customer_phone = "أدخل رقم موبايل صالح للدولة المختارة"
    if (!form.governorate) next.governorate = "اختر المحافظة"
    if (!form.city.trim()) next.city = "المنطقة/المدينة مطلوبة"
    if (!form.customer_address.trim() || form.customer_address.trim().length < 8)
      next.customer_address = "اكتب عنوان أوضح: شارع وعمارة"
    setErrors(next)
    return Object.keys(next).length === 0
  }, [form, governorates])

  const placeOrder = useCallback(async () => {
    if (!validate()) return
    if (!quote) {
      setSubmitError(quoteError || "اختَر المحافظة لحساب رسوم الشحن")
      return
    }
    setIsLoading(true)
    setSubmitError(null)
    try {
      const order = await storeApi.placeOrder({
        customer_name: form.customer_name.trim(),
        customer_phone: form.customer_phone.trim(),
        customer_address: form.customer_address.trim(),
        governorate: form.governorate,
        city: form.city.trim(),
        notes: form.notes.trim() || null,
        coupon_code: appliedCoupon,
        items: items.map((i) => ({ variant_id: i.variant_id, quantity: i.quantity })),
        idempotencyKey,
      })
      setOrderNumber(order.number)
      setConfirmedTotal(order.total_cents)
      setConfirmedItems(items)
      sessionStorage.setItem("av_order_phone", order.customer_phone)
      clear()
      setStep("confirmed")
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? checkoutErrorMessage(err.message)
          : "فشل إتمام الطلب، يرجى المحاولة لاحقاً",
      )
      setStep("error")
    } finally {
      setIsLoading(false)
    }
  }, [form, items, idempotencyKey, validate, quote, quoteError, appliedCoupon, clear])

  if (!cartHydrated) {
    return (
      <div className="py-20 max-w-md mx-auto px-6 text-center">
        <LoadingSpinner className="mx-auto" />
      </div>
    )
  }

  if (itemCount() === 0 && step !== "confirmed") {
    router.replace("/cart")
    return null
  }

  if (settings?.store_open === false) {
    return (
      <div className="py-20 max-w-md mx-auto px-6 text-center">
        <h1 className="text-2xl font-bold text-slate-900 mb-3">المتجر مقفول حالياً</h1>
        <p className="text-slate-600">الطلب مش متاح دلوقتي. جرّب بعدين.</p>
      </div>
    )
  }

  const applyCoupon = async () => {
    const code = form.coupon_code.trim()
    if (!code) {
      setDiscount(0)
      setAppliedCoupon(null)
      setCouponError(null)
      return
    }
    try {
      const quoted = await storeApi.quoteCoupon(code, cartSubtotal)
      setDiscount(quoted.discount_cents)
      setAppliedCoupon(quoted.code)
      setCouponError(null)
    } catch (err) {
      setDiscount(0)
      setAppliedCoupon(null)
      setCouponError(
        err instanceof Error ? checkoutErrorMessage(err.message) : "تعذّر تطبيق الكوبون",
      )
      throw err
    }
  }

  const continueToReview = async () => {
    setSubmitError(null)
    if (!quote) {
      setQuoteError(quoteError || "اختَر المحافظة لحساب رسوم الشحن")
      return
    }
    if (form.coupon_code.trim()) {
      try {
        await applyCoupon()
      } catch {
        return
      }
    }
    setStep("review")
  }

  return (
    <div className="py-8">
      {step === "form" && (
        <CheckoutForm
          form={form}
          errors={errors}
          setForm={setForm}
          onContinue={continueToReview}
          validate={validate}
          governorates={governorates}
          quote={quote}
          quoteError={quoteError}
          discount={discount}
          appliedCoupon={appliedCoupon}
          couponError={couponError}
          onApplyCoupon={async () => {
            try {
              await applyCoupon()
            } catch {
              // couponError is already set
            }
          }}
        />
      )}
      {step === "review" && (
        <OrderReview
          items={items}
          subtotal={cartSubtotal}
          discount={discount}
          coupon={appliedCoupon}
          shipping={shipping}
          total={total}
          eta={quote?.eta_days ?? null}
          form={form}
          onEdit={() => setStep("form")}
          onPlace={placeOrder}
          isLoading={isLoading}
          error={submitError}
        />
      )}
      {step === "confirmed" && (
        <OrderConfirmed
          number={orderNumber!}
          items={confirmedItems}
          total={confirmedTotal ?? total}
          onDone={() => router.replace("/")}
        />
      )}
      {step === "error" && (
        <div className="max-w-md mx-auto px-6 py-20 text-center">
          <ErrorState
            message={submitError || "حدث خطأ غير متوقع"}
            onRetry={() => setStep("review")}
          />
        </div>
      )}
    </div>
  )
}

function CheckoutForm({
  form,
  errors,
  setForm,
  onContinue,
  validate,
  governorates,
  quote,
  quoteError,
  discount,
  appliedCoupon,
  couponError,
  onApplyCoupon,
}: {
  form: FormData
  errors: Partial<Record<keyof FormData, string>>
  setForm: React.Dispatch<React.SetStateAction<FormData>>
  onContinue: () => void | Promise<void>
  validate: () => boolean
  governorates: GovernorateOption[]
  quote: ShippingQuote | null
  quoteError: string | null
  discount: number
  appliedCoupon: string | null
  couponError: string | null
  onApplyCoupon: () => Promise<void>
}): React.ReactElement {
  return (
    <div className="max-w-2xl mx-auto px-4">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 mb-2">إتمام الطلب</h1>
        <p className="text-slate-600">أكمل بيانات التوصيل أدناه. الدفع عند الاستلام.</p>
      </div>

      <Card className="mb-6">
        <form noValidate className="space-y-5" onSubmit={(e) => {
          e.preventDefault()
          if (validate()) void onContinue()
        }}>
          <div className="grid md:grid-cols-2 gap-4">
            <Input
              id="customer_name"
              label="الاسم بالكامل"
              error={errors.customer_name}
              value={form.customer_name}
              onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
            />
            <Input
              id="customer_phone"
              label="رقم الجوال"
              type="tel"
              error={errors.customer_phone}
              value={form.customer_phone}
              onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
            />
          </div>
          <Select
            id="governorate"
            label="المحافظة"
            error={errors.governorate}
            value={form.governorate}
            onChange={(e) =>
              setForm({ ...form, governorate: e.target.value })
            }
          >
            <option value="">اختر المحافظة / المدينة</option>
            <optgroup label="مصر">
              {governorates.filter((g) => !g.country || g.country === "EG").map((g) => (
                <option key={g.name} value={g.name}>
                  {g.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="الخليج">
              {governorates.filter((g) => g.country && g.country !== "EG").map((g) => (
                <option key={g.name} value={g.name}>
                  {g.name}
                </option>
              ))}
            </optgroup>
          </Select>
          {form.governorate && quote && (
            <p className="text-sm text-slate-600">
              رسوم التوصيل إلى {quote.governorate}:{" "}
              {quote.free ? "مجاناً" : formatPriceWithSymbol(quote.fee_cents)} · خلال {quote.eta_days}
            </p>
          )}
          {quoteError && <p className="text-sm text-red-600">{quoteError}</p>}
          <div className="grid md:grid-cols-2 gap-4">
            <Input
              id="city"
              label="المنطقة / المدينة"
              error={errors.city}
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
            />
            <Input
              id="customer_address"
              label="العنوان التفصيلي (شارع، عمارة، شقة)"
              error={errors.customer_address}
              value={form.customer_address}
              onChange={(e) =>
                setForm({ ...form, customer_address: e.target.value })
              }
            />
          </div>
          <Input
            id="notes"
            label="ملاحظات إضافية (اختياري)"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Input
                id="coupon_code"
                label="كود الخصم (اختياري)"
                value={form.coupon_code}
                onChange={(e) => setForm({ ...form, coupon_code: e.target.value })}
              />
            </div>
            <Button type="button" variant="outline" onClick={() => void onApplyCoupon()}>
              تطبيق
            </Button>
          </div>
          {appliedCoupon && (
            <p className="text-sm text-emerald-700">
              تم تطبيق {appliedCoupon}: خصم {formatPriceWithSymbol(discount)}
            </p>
          )}
          {couponError && <p className="text-sm text-red-600">{couponError}</p>}
          <div className="flex items-start gap-2 pt-2">
            <HelpCircle className="size-4 mt-0.5 text-slate-400" />
            <p className="text-sm text-slate-500">
              سيتم التواصل معك على رقم الجوال لتأكيد الطلب قبل التوصيل.
            </p>
          </div>
          <Button
            variant="primary"
            type="submit"
            className="w-full mt-4 py-3 text-base"
          >
            متابعة لمراجعة الطلب
          </Button>
        </form>
      </Card>

      <div className="text-sm text-slate-500 text-center">
        الدفع عند الاستلام فقط — لا يوجد دفع إلكتروني.
      </div>
    </div>
  )
}

function OrderReview({
  items,
  subtotal: sub,
  discount,
  coupon,
  shipping,
  total,
  eta,
  form,
  onEdit,
  onPlace,
  isLoading,
  error,
}: {
  items: CartItem[]
  subtotal: number
  discount: number
  coupon: string | null
  shipping: number
  total: number
  eta: string | null
  form: FormData
  onEdit: () => void
  onPlace: () => void
  isLoading: boolean
  error: string | null
}): React.ReactElement {
  return (
    <div className="max-w-2xl mx-auto px-4">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 mb-2">مراجعة الطلب</h1>
        <p className="text-slate-600">راجع طلبك قبل الإرسال.</p>
      </div>

      {error && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
          {error}
        </div>
      )}

      <Card>
        <div className="space-y-6">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">بيانات التوصيل</h3>
            <p className="text-sm text-slate-600 space-y-1">
              {form.customer_name}<br />
              {form.customer_phone}<br />
              {form.governorate} - {form.city}<br />
              {form.customer_address}
              {form.notes && (
                <>
                  <br />
                  <span className="text-slate-400">ملاحظات: {form.notes}</span>
                </>
              )}
            </p>
          </div>

          <div className="border-t pt-4">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">منتجات الطلب</h3>
            <div className="space-y-3">
              {items.map((item) => (
                <div key={item.variant_id} className="flex justify-between items-start">
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {item.product_name}
                      {item.variant_name && (
                        <span className="ml-2 text-xs text-slate-500">
                          ({item.variant_name})
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500">
                      ×{item.quantity}
                    </p>
                  </div>
                  <p className="text-sm font-bold text-slate-900 text-right">
                    {formatPriceWithSymbol(item.unit_price_cents * item.quantity)}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t pt-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">المجموع الفرعي</span>
              <span className="text-slate-900">{formatPriceWithSymbol(sub)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">الخصم{coupon ? ` (${coupon})` : ""}</span>
                <span className="text-emerald-700">-{formatPriceWithSymbol(discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">رسوم التوصيل</span>
              <span className="text-slate-900">
                {shipping === 0 ? "مجاناً" : formatPriceWithSymbol(shipping)}
              </span>
            </div>
            {eta && (
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">مدة التوصيل المتوقعة</span>
                <span className="text-slate-900">{eta}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t">
              <span>الإجمالي</span>
              <span className="text-amber-700">{formatPriceWithSymbol(total)}</span>
            </div>
          </div>
        </div>
      </Card>

      <div className="mt-6 flex gap-3">
        <Button
          variant="outline"
          onClick={onEdit}
          className="flex-1"
        >
          تعديل البيانات
        </Button>
        <Button
          variant="primary"
          onClick={onPlace}
          disabled={isLoading}
          className="flex-1 py-3"
        >
          {isLoading ? (
            <span className="flex items-center gap-2">
              <LoadingSpinner className="size-4" /> جاري الإرسال...
            </span>
          ) : (
            "تأكيد الطلب (دفع عند الاستلام)"
          )}
        </Button>
      </div>
    </div>
  )
}

function OrderConfirmed({
  number,
  items,
  total,
  onDone,
}: {
  number: string
  items: CartItem[]
  total: number
  onDone: () => void
}): React.ReactElement {
  const phone = sessionStorage.getItem("av_order_phone")

  return (
    <div className="max-w-md mx-auto px-6 py-20 text-center">
      <div className="flex items-center justify-center mb-6">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="size-8" />
        </div>
      </div>
      <h1 className="text-2xl font-bold text-slate-900 mb-2">تم إرسال طلبك</h1>
      <p className="text-slate-600 mb-6">
        شكراً لك، هنتواصل معاك على {telPhone(phone)} لتأكيد الطلب وتحديد موعد التوصيل.
      </p>
      <div className="inline-flex items-center justify-center rounded-xl border border-amber-200 bg-amber-50 p-4 mb-8 text-left">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-xs font-bold text-amber-600 uppercase">رقم الطلب</span>
        </div>
        <p className="text-xl font-mono font-bold text-slate-900">{number}</p>
        {phone && (
          <p className="mt-2 text-xs text-slate-500">
            احتفظ برقم الطلب للمراجعة والاستعلام.
          </p>
        )}
      </div>
      <div className="mb-8">
        <h3 className="text-sm font-semibold text-slate-900 mb-3 text-left">ملخص الطلب</h3>
        <div className="text-left space-y-2 text-sm">
          {items.map((item) => (
            <div key={item.variant_id} className="flex justify-between">
              <span className="text-slate-600">
                {item.product_name}
                {item.variant_name && ` (${item.variant_name})`}
              </span>
              <span className="font-medium text-slate-900">
                {formatPriceWithSymbol(item.unit_price_cents * item.quantity)}
              </span>
            </div>
          ))}
          <div className="mt-3 pt-3 border-t border-slate-200 flex justify-between text-base font-bold text-slate-900">
            <span>الإجمالي</span>
            <span className="text-amber-700">{formatPriceWithSymbol(total)}</span>
          </div>
        </div>
      </div>
      <Button variant="primary" onClick={onDone} className="w-full py-3">
        العودة للرئيسية
      </Button>
    </div>
  )
}

function isValidCheckoutPhone(
  phone: string,
  governorate: string,
  governorates: GovernorateOption[],
): boolean {
  const digits = phone.replace(/\D/g, "")
  const country = governorates.find((item) => item.name === governorate)?.country ?? "EG"
  if (country === "SA" || country === "AE") return /^05[0-9]{8}$/.test(digits)
  if (country === "KW") return /^[569][0-9]{7}$/.test(digits)
  if (country === "QA") return /^[3567][0-9]{7}$/.test(digits)
  if (country === "BH") return /^[36][0-9]{7}$/.test(digits)
  if (country === "OM") return /^[79][0-9]{7}$/.test(digits)
  return /^01[0125][0-9]{8}$/.test(digits)
}

function telPhone(phone: string | null): React.ReactElement | null {
  if (!phone) return null
  return (
    <span className="text-slate-600">
      <a href={`tel:${phone}`} className="text-amber-600 hover:underline">
        {phone}
      </a>
    </span>
  )
}
