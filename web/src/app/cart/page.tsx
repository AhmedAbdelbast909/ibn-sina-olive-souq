"use client"

import { useRouter } from "next/navigation"
import Link from "next/link"
import Image from "next/image"
import { useCartHydrated, useCartStore } from "@/lib/cart"
import { formatPriceWithSymbol, imageLoader } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { EmptyState, LoadingSpinner } from "@/components/empty-state"
import { Trash2, Minus, Plus, Truck, AlertTriangle } from "lucide-react"

export default function CartPage(): React.ReactElement {
  const router = useRouter()
  const { items, remove, setQuantity, subtotal, itemCount } = useCartStore()
  const cartHydrated = useCartHydrated()
  const freeShippingThreshold = 50000

  if (!cartHydrated) {
    return (
      <div className="py-20 max-w-md mx-auto px-6 text-center">
        <LoadingSpinner className="mx-auto" />
      </div>
    )
  }

  if (itemCount() === 0) {
    return (
      <div className="py-20 max-w-md mx-auto px-6 text-center">
        <EmptyState
          title="سلة التسوق فارغة"
          description="لم تضف أي منتجات بعد. تصفح المتجر وأضف المنتجات إلى سلّتك."
          action={
            <Button variant="outline" onClick={() => router.push("/")}>
              ابدأ التسوق
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div className="py-10">
      <div className="max-w-4xl mx-auto px-4">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold text-slate-900">سلة التسوق</h1>
          <Link
            href="/"
            className="text-sm font-medium text-amber-600 hover:underline inline-flex items-center gap-1"
          >
            متابعة التسوق <span aria-hidden="true">→</span>
          </Link>
        </div>

        <div className="grid lg:grid-cols-4 gap-8">
          <div className="lg:col-span-3 space-y-4">
            {items.map((item) => (
              <div
                key={item.variant_id}
                className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex-shrink-0 h-20 w-20 rounded-lg border border-slate-200 bg-slate-100 overflow-hidden">
                  {item.product_id ? (
                    <Image
                      loader={imageLoader}
                      src="/uploads/placeholder.png"
                      width={80}
                      height={80}
                      alt={item.product_name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="h-full w-full" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 line-clamp-1">
                    {item.product_name}
                  </p>
                  {item.variant_name && (
                    <p className="text-xs text-slate-500">{item.variant_name}</p>
                  )}
                </div>
                <div className="flex items-end gap-3">
                  <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white">
                    <button
                      onClick={() => setQuantity(item.variant_id, item.quantity - 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-l-lg border-r border-slate-300 text-slate-600 hover:bg-slate-50"
                      aria-label="تقليل الكمية"
                    >
                      <Minus className="size-4" />
                    </button>
                    <span className="text-sm font-medium text-slate-900">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => setQuantity(item.variant_id, item.quantity + 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-r-lg text-slate-600 hover:bg-slate-50"
                      aria-label="زيادة الكمية"
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-slate-900">
                      {formatPriceWithSymbol(item.unit_price_cents * item.quantity)}
                    </p>
                    <button
                      onClick={() => remove(item.variant_id)}
                      className="mt-1 text-xs text-red-600 hover:underline"
                      aria-label="إزالة المنتج"
                    >
                      إزالة
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-1">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sticky top-6">
              <h2 className="text-sm font-semibold text-slate-900 mb-4">ملخص الطلب</h2>
              <div className="space-y-3 mb-6">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600">المجموع الفرعي</span>
                  <span className="font-medium text-slate-900">
                    {formatPriceWithSymbol(subtotal())}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600">رسوم التوصيل</span>
                  <span className="font-medium text-slate-900">
                    {subtotal() >= freeShippingThreshold
                      ? "مجاناً"
                      : "حسب المحافظة"}
                  </span>
                </div>
              </div>
              <div className="pt-4 border-t border-slate-100 flex justify-between text-lg font-bold text-slate-900">
                <span>الإجمالي</span>
                <span className="text-amber-700">
                  {formatPriceWithSymbol(subtotal())}
                </span>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                رسوم الشحن بتتحسب بعد اختيار المحافظة. الدفع عند الاستلام.
              </p>
              <Button variant="primary" size="lg" onClick={() => router.push("/checkout")} className="w-full py-3">
                استكمل الطلب
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile sticky checkout CTA */}
      <div className="fixed bottom-0 left-0 right-0 z-30 md:hidden border-t border-slate-200 bg-white/90 backdrop-blur p-4 px-6">
        <Button
          variant="primary"
          size="lg"
          onClick={() => router.push("/checkout")}
          className="w-full py-3 text-base"
        >
          استكمل الطلب
        </Button>
      </div>
    </div>
  )
}
