"use client"

import { formatPriceWithSymbol, type Order } from "@/lib/api"
import { Card } from "@/components/ui/card"
import { OrderLine } from "@/components/order-line"

const statusLabel: Record<string, string> = {
  pending: "قيد الانتظار",
  confirmed: "تم التأكيد",
  preparing: "تحت التجهيز",
  shipped: "تم الشحن",
  delivered: "تم التسليم",
  cancelled: "ملغي",
}

const statusSteps = ["pending", "confirmed", "preparing", "shipped", "delivered"]

export function OrderDetailsCard({ order }: { order: Order }): React.ReactElement {
  return (
    <div>
      <div className="mb-5">
        <h1 className="text-2xl font-bold">تفاصيل الطلب</h1>
        <p className="mt-1 font-bold text-teal-800">{order.number}</p>
        <p className="mt-1 text-sm text-stone-600">
          الحالة: {statusLabel[order.status] || order.status}
          {" · "}
          {order.paid ? "تم التحصيل" : "الدفع عند الاستلام"}
        </p>
        {order.status !== "cancelled" && (
          <ol className="mt-3 grid grid-cols-5 gap-1">
            {statusSteps.map((step) => {
              const current = statusSteps.indexOf(order.status)
              const index = statusSteps.indexOf(step)
              const done = current >= 0 && index <= current
              return (
                <li key={step} className="text-center">
                  <span className={`mx-auto mb-1 block h-1.5 rounded-full ${done ? "bg-teal-800" : "bg-stone-200"}`} />
                  <span className={`text-[10px] leading-4 ${done ? "font-semibold text-stone-800" : "text-stone-400"}`}>
                    {statusLabel[step]}
                  </span>
                </li>
              )
            })}
          </ol>
        )}
      </div>

      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs text-stone-500">الاسم</p>
            <p className="font-medium">{order.customer_name}</p>
          </div>
          <div>
            <p className="text-xs text-stone-500">الموبايل</p>
            <a href={`tel:${order.customer_phone}`} className="font-medium text-teal-800">
              {order.customer_phone}
            </a>
          </div>
          <div>
            <p className="text-xs text-stone-500">تاريخ الطلب</p>
            <p className="font-medium">{new Date(order.created_at).toLocaleDateString("ar-EG-u-nu-latn")}</p>
          </div>
          {(order.governorate || order.city) && (
            <div>
              <p className="text-xs text-stone-500">عنوان التوصيل</p>
              <p className="font-medium">
                {[order.governorate, order.city, order.customer_address].filter(Boolean).join(" - ")}
              </p>
            </div>
          )}
          {order.tracking_number && (
            <div>
              <p className="text-xs text-stone-500">رقم التتبع</p>
              <p className="font-medium">{order.tracking_number}</p>
            </div>
          )}
        </div>

        <div className="mt-5 space-y-3 border-t border-stone-100 pt-4">
          {order.items.map((item) => (
            <OrderLine
              key={`${item.variant_id}-${item.quantity}`}
              name={item.product_name}
              variant={item.variant_name}
              quantity={item.quantity}
              unitCents={item.unit_price_cents}
              lineCents={item.total_cents || item.unit_price_cents * item.quantity}
            />
          ))}
        </div>

        <div className="mt-4 space-y-2 border-t border-stone-100 pt-4 text-sm">
          <div className="flex justify-between">
            <span className="text-stone-600">المجموع</span>
            <span>{formatPriceWithSymbol(order.subtotal_cents)}</span>
          </div>
          {(order.discount_cents ?? 0) > 0 && (
            <div className="flex justify-between">
              <span className="text-stone-600">الخصم</span>
              <span className="text-emerald-700">-{formatPriceWithSymbol(order.discount_cents ?? 0)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-stone-600">التوصيل</span>
            <span>{order.shipping_cents === 0 ? "مجاناً" : formatPriceWithSymbol(order.shipping_cents)}</span>
          </div>
          <div className="flex justify-between pt-2 text-base font-bold">
            <span>الإجمالي</span>
            <span className="text-teal-800">{formatPriceWithSymbol(order.total_cents)}</span>
          </div>
        </div>
      </Card>
    </div>
  )
}
