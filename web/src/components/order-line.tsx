import { formatPriceWithSymbol } from "@/lib/api"

export function OrderLine({
  name,
  variant,
  quantity,
  unitCents,
  lineCents,
}: {
  name: string
  variant?: string | null
  quantity: number
  unitCents: number
  lineCents: number
}): React.ReactElement {
  return (
    <div className="rounded-xl bg-stone-50 px-3 py-2 text-sm">
      <p className="font-medium text-stone-900">
        {name}
        {variant ? ` (${variant})` : ""}
      </p>
      <p className="mt-1 text-stone-600">الكمية: {quantity}</p>
      <p className="mt-1 text-stone-600">سعر القطعة: {formatPriceWithSymbol(unitCents)}</p>
      <p className="mt-1 font-semibold text-stone-900">إجمالي البند: {formatPriceWithSymbol(lineCents)}</p>
    </div>
  )
}
