"use client"

import { useParams, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import Link from "next/link"
import { storeApi, formatPriceWithSymbol, type Order } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { LoadingSpinner, ErrorState } from "@/components/empty-state"
import { CheckCircle2, Printer, Phone } from "lucide-react"

export default function OrderPage(): React.ReactElement {
  const { number } = useParams()
  const router = useRouter()
  const searchParams = useSearchParams()
  const [order, setOrder] = useState<Order | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let phone =
      (searchParams?.get("phone") as string | null) ||
      sessionStorage.getItem("av_order_phone")
    if (!number || !phone) {
      setError("رقم الطلب أو رقم الجوال غير متوفر")
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    storeApi
      .getOrder(number as string, phone)
      .then((res) => {
        setOrder(res)
        setIsLoading(false)
      })
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : "تعذّر جلب بيانات الطلب",
        )
        setIsLoading(false)
      })
  }, [number, searchParams])

  if (isLoading) {
    return (
      <div className="py-20 max-w-md mx-auto px-6 text-center">
        <LoadingSpinner className="mx-auto" />
      </div>
    )
  }
  if (error || !order) {
    return (
      <div className="py-20 max-w-md mx-auto px-6 text-center">
        <ErrorState
          message={error || "الطلب غير موجود"}
          onRetry={() => router.replace("/")}
        />
      </div>
    )
  }

  const paid = order.paid
  const statusLabel: Record<string, string> = {
    pending: "قيد الانتظار",
    confirmed: "تم التأكيد",
    preparing: "تحت التجهيز",
    shipped: "تم الشحن",
    delivered: "تم التسليم",
    cancelled: "ملغي",
  }

  return (
    <div className="py-8">
      <div className="max-w-2xl mx-auto px-4">
        <nav className="mb-6 text-sm">
          <Link href="/" className="text-amber-600 hover:underline">
            العودة للرئيسية
          </Link>
        </nav>

        <div className="text-center mb-8">
          <div className="flex items-center justify-center mb-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="size-8" />
            </div>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-2">
            تم استلام طلبك بنجاح
          </h1>
          <p className="text-lg text-amber-700 font-bold">
            رقم الطلب: {order.number}
          </p>
          <p className="mt-2 text-sm text-slate-500">
           حالة الطلب: {statusLabel[order.status] || order.status}
          </p>
        </div>

        <Card>
          <h3 className="text-sm font-semibold text-slate-900 mb-4">تفاصيل الطلب</h3>
          <div className="grid md:grid-cols-2 gap-4 mb-6">
            <div className="text-sm">
              <p className="text-slate-500">الاسم</p>
              <p className="text-slate-900 font-medium">{order.customer_name}</p>
            </div>
            <div className="text-sm">
              <p className="text-slate-500">الجوال</p>
              <p className="text-slate-900 font-medium">
                <a href={`tel:${order.customer_phone}`} className="text-amber-600 hover:underline">
                  {order.customer_phone}
                </a>
              </p>
            </div>
            <div className="text-sm">
              <p className="text-slate-500">نوع الدفع</p>
              <p className="text-slate-900 font-medium">دفع عند الاستلام</p>
            </div>
            <div className="text-sm">
              <p className="text-slate-500">تاريخ الطلب</p>
              <p className="text-slate-900 font-medium">
                {new Date(order.created_at).toLocaleDateString("ar-EG")}
              </p>
            </div>
            {(order.governorate || order.city) && (
              <div className="text-sm">
                <p className="text-slate-500">عنوان التوصيل</p>
                <p className="text-slate-900 font-medium">
                  {[order.governorate, order.city, order.customer_address]
                    .filter(Boolean)
                    .join(" - ")}
                </p>
              </div>
            )}
            {order.tracking_number && (
              <div className="text-sm">
                <p className="text-slate-500">رقم التتبع</p>
                <p className="text-slate-900 font-medium">{order.tracking_number}</p>
                {order.shipment_status && (
                  <p className="text-xs text-slate-500 mt-1">حالة الشحنة: {order.shipment_status}</p>
                )}
              </div>
            )}
          </div>

          <h3 className="text-sm font-semibold text-slate-900 mb-3">المنتجات</h3>
          <div className="space-y-3 mb-6">
            {order.items.map((item) => (
              <div key={`${item.variant_id}-${item.quantity}`} className="flex justify-between text-sm border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                <span className="text-slate-600">
                  {item.product_name}
                  {item.variant_name && ` (${item.variant_name})`}
                </span>
                <span className="text-slate-900 font-medium text-right">
                  ×{item.quantity} ·
                  {formatPriceWithSymbol(item.unit_price_cents * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-2 mb-6">
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">المجموع الفرعي</span>
              <span className="text-slate-900">{formatPriceWithSymbol(order.subtotal_cents)}</span>
            </div>
            {(order.discount_cents ?? 0) > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">
                  الخصم{order.coupon_code ? ` (${order.coupon_code})` : ""}
                </span>
                <span className="text-emerald-700">-{formatPriceWithSymbol(order.discount_cents ?? 0)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">رسوم التوصيل</span>
              <span className="text-slate-900">{formatPriceWithSymbol(order.shipping_cents)}</span>
            </div>
            <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t">
              <span>الإجمالي</span>
              <span className="text-amber-700">{formatPriceWithSymbol(order.total_cents)}</span>
            </div>
          </div>

          {order.notes && (
            <div className="mb-6">
              <p className="text-xs font-semibold text-slate-500 mb-1">ملاحظات العميل</p>
              <p className="text-sm text-slate-600">{order.notes}</p>
            </div>
          )}
        </Card>

        <p className="text-xs text-center text-slate-400 mb-6">
          الدفع نقداً عند الاستلام. سيتم التواصل معك لتأكيد موعد التوصيل.
        </p>

        <div className="flex flex-col sm:flex-row gap-3">
          <Button
            variant="outline"
            onClick={() => router.replace("/")}
            className="flex-1"
          >
            التسوق مرة أخرى
          </Button>
          <Button
            variant="secondary"
            onClick={() => window.print()}
            className="flex-1"
          >
            <Printer className="size-4 mr-2" /> طباعة الطلب
          </Button>
        </div>
      </div>
    </div>
  )
}
