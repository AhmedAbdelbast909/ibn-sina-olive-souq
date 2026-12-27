"use client"

import { formatPriceWithSymbol } from "@/lib/api"
import { useSettings } from "@/hooks/use-settings"

export function ShippingNote({ compact = false }: { compact?: boolean }): React.ReactElement {
  const { data: settings } = useSettings()
  const threshold = settings?.free_shipping_threshold_cents

  if (compact) {
    return (
      <p className="text-xs leading-5 text-stone-500">
        الشحن بيتحدد حسب العنوان.
      </p>
    )
  }

  return (
    <p className="text-sm leading-6 text-stone-600">
      رسوم الشحن بتختلف حسب المحافظة، وبتظهر بعد اختيار العنوان.
      {typeof threshold === "number" && threshold > 0
        ? ` الشحن مجاني لما مجموع المنتجات يوصل ${formatPriceWithSymbol(threshold)} أو أكتر.`
        : ""}
    </p>
  )
}
