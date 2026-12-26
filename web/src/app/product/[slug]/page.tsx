"use client"

import { useParams, useRouter } from "next/navigation"
import { useState, useCallback, useEffect } from "react"
import Link from "next/link"
import Image from "next/image"
import { useProduct } from "@/hooks/use-products"
import { useCartStore } from "@/lib/cart"
import { formatPriceWithSymbol, imageLoader } from "@/lib/api"
import { imageUrl } from "@/lib/api"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { EmptyState, ErrorState, LoadingSpinner } from "@/components/empty-state"
import { ArrowLeft, ShoppingCart, CheckCircle2 } from "lucide-react"

export default function ProductPage(): React.ReactElement {
  const { slug } = useParams()
  const router = useRouter()
  const { add } = useCartStore()
  const { product, isLoading, error, reload } = useProduct(
    typeof slug === "string" ? slug : null,
  )
  const [selectedVariant, setSelectedVariant] = useState<{
    id: number
    name: string
    price_adjust_cents: number
    stock: number
  } | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [added, setAdded] = useState(false)

  useEffect(() => {
    if (!product || selectedVariant) return
    const firstAvailable = product.variants.find((variant) => variant.stock > 0) ?? product.variants[0]
    if (firstAvailable) setSelectedVariant(firstAvailable)
  }, [product, selectedVariant])

  const variants = product?.variants ?? []
  const hasVariants = variants.length > 0
  const inStock = selectedVariant
    ? selectedVariant.stock > 0
    : hasVariants
      ? variants.some((v) => (v.stock ?? 0) > 0)
      : true

  const handleAdd = useCallback(() => {
    if (!product || !selectedVariant || !inStock) return
    const unitPrice =
      product.base_price_cents + (selectedVariant.price_adjust_cents ?? 0)
    add({
      variant_id: selectedVariant.id,
      product_id: product.id,
      product_name: product.name,
      variant_name: selectedVariant.name,
      unit_price_cents: unitPrice,
      quantity,
    })
    setAdded(true)
    setTimeout(() => setAdded(false), 1800)
  }, [product, selectedVariant, inStock, quantity, add])

  if (isLoading) {
    return (
      <div className="py-10 max-w-5xl mx-auto px-4">
        <LoadingSpinner className="mx-auto" />
      </div>
    )
  }
  if (error || !product) {
    return (
      <div className="py-10 max-w-5xl mx-auto px-4">
        <ErrorState message={error || "المنتج غير متوفر"} onRetry={reload} />
      </div>
    )
  }

  const unitPrice =
    product.base_price_cents + (selectedVariant?.price_adjust_cents ?? 0)
  const totalPrice = unitPrice * quantity

  const buttonDisabled = !selectedVariant || !inStock
  const buttonText = added
    ? "اتضاف للسلة"
    : !selectedVariant
      ? "اختر الصنف"
      : !inStock
        ? "نفذ المخزون"
        : "أضف إلى السلة"

  const firstImage = product.images?.[0]

  return (
    <div className="py-8">
      <div className="max-w-5xl mx-auto px-4">
        <nav className="mb-6 text-sm text-slate-500">
          <Link href="/" className="text-amber-600 hover:underline">
            الرئيسية
          </Link>
          <span className="mx-2">/</span>
          <span>{product.name}</span>
        </nav>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <div
              className="relative h-64 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden"
            >
              {firstImage ? (
                <Image
                  loader={imageLoader}
                  src={firstImage.url}
                  width={800}
                  height={600}
                  alt={firstImage.alt_text || product.name}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  sizes="(max-width: 768px) 100vw, 50vw"
                />
              ) : (
                <div className="h-full w-full animate-pulse bg-slate-200" />
              )}
              {!variants.length || !inStock ? (
                <span className="absolute start-2 pe-2 top-2 z-10 inline-flex items-center gap-1 rounded-lg bg-red-600 px-2 py-1 text-xs font-semibold text-white">
                  نفذ المخزون
                </span>
              ) : null}
            </div>
            {product.images.length > 1 && (
              <div className="grid grid-cols-4 gap-2">
                {product.images.map((img) => (
                  <Image
                    key={img.id}
                    loader={imageLoader}
                    src={img.url}
                    width={200}
                    height={150}
                    alt={img.alt_text || product.name}
                    className="h-16 w-full rounded-lg border border-slate-200 object-cover cursor-pointer hover:border-amber-600 transition-colors"
                    loading="lazy"
                    sizes="(max-width: 768px) 25vw, 12vw"
                  />
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Badge variant="outline" className="text-[10px] uppercase tracking-wider">
                  متوفر
                </Badge>
                {variants.length > 1 && (
                  <span className="text-xs text-slate-400">أصناف متعددة</span>
                )}
              </div>
              <h1 className="text-2xl md:text-3xl font-bold text-slate-900 leading-tight">
                {product.name}
              </h1>
              {product.description && (
                <p className="mt-3 text-slate-600 leading-relaxed">
                  {product.description}
                </p>
              )}
            </div>

            {variants.length > 0 && (
              <div className="border border-slate-200 rounded-xl bg-white p-4 shadow-sm">
                <h3 className="text-sm font-semibold text-slate-900 mb-3">
                  اختر الصنف
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {variants.map((v) => {
                    const isSelected = selectedVariant?.id === v.id
                    return (
                      <button
                        key={v.id}
                        onClick={() => {
                          setSelectedVariant(v)
                          setQuantity(1)
                        }}
                        className={`flex flex-col items-center gap-2 p-3 rounded-lg border text-start ${isSelected
                          ? "border-amber-600 bg-amber-50 text-amber-700"
                          : "border-slate-200 text-slate-600 hover:border-amber-300 hover:bg-amber-50 transition-colors"}`}
                        disabled={v.stock === 0}
                      >
                        <span className="font-medium text-sm">{v.name}</span>
                        {v.price_adjust_cents > 0 && (
                          <span className="text-xs text-slate-400">
                            +{formatPriceWithSymbol(v.price_adjust_cents)}
                          </span>
                        )}
                        <span className="text-xs font-bold">
                          {v.stock === 0
                            ? "نفذ"
                            : formatPriceWithSymbol(product.base_price_cents + v.price_adjust_cents)}
                        </span>
                        {v.stock === 0 && (
                          <span className="text-[10px] text-red-500">
                            نفذ المخزون
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="border border-slate-200 rounded-xl bg-white p-4 shadow-sm">
              <div className="flex items-baseline justify-between gap-3 mb-4">
                <span className="text-2xl font-bold text-slate-900">
                  {formatPriceWithSymbol(unitPrice)}
                </span>
                <span className="text-sm text-slate-500">للكمية</span>
              </div>
              <div className="flex items-center gap-3">
                <label className="text-sm font-medium text-slate-700">الكمية</label>
                <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white">
                  <button
                    onClick={() =>
                      setQuantity((q) => Math.max(1, q - 1))
                    }
                    disabled={quantity === 1 || !inStock}
                    className="flex h-9 w-9 items-center justify-center rounded-l-lg border-r border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200 disabled:opacity-50"
                    aria-label="تقليل الكمية"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    value={quantity}
                    onChange={(e) => {
                      const v = Math.max(1, Number(e.target.value) || 1)
                      setQuantity(v)
                    }}
                    min="1"
                    max={selectedVariant?.stock ?? 1}
                    className="w-12 text-center text-slate-900 font-medium border-x-0 focus:ring-0"
                  />
                  <button
                    onClick={() => setQuantity((q) => q + 1)}
                    disabled={!inStock || quantity >= (selectedVariant?.stock ?? 1)}
                    className="flex h-9 w-9 items-center justify-center rounded-r-lg bg-slate-100 text-slate-600 hover:bg-slate-200 disabled:opacity-50"
                    aria-label="زيادة الكمية"
                  >
                    +
                  </button>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t border-slate-100 flex items-baseline justify-between">
                <span className="text-sm font-medium text-slate-600">
                  المجموع الفرعي
                </span>
                <span className="text-xl font-bold text-amber-700">
                  {formatPriceWithSymbol(totalPrice)}
                </span>
              </div>
            </div>

            <Button
              variant="primary"
              size="lg"
              disabled={buttonDisabled}
              onClick={handleAdd}
              className={`w-full py-3 ${added ? "bg-emerald-600" : ""}`}
            >
              {buttonText}
            </Button>
            <p className="text-xs text-center text-slate-500">
              الدفع عند الاستلام • توصيل لجميع المحافظات
            </p>
          </div>
        </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 z-30 md:hidden border-t border-slate-200 bg-white/90 backdrop-blur p-4 px-6">
        <div className="flex items-baseline gap-3">
          <span className="text-lg font-bold text-slate-900">
            {formatPriceWithSymbol(totalPrice)}
          </span>
          <span className="text-sm text-slate-500">إجمالي</span>
        </div>
        <Button
          variant="primary"
          disabled={buttonDisabled}
          onClick={handleAdd}
          className="mt-3 w-full py-3 text-base"
        >
          {selectedVariant && inStock ? "أضف إلى السلة" : "اختر الصنف"}
        </Button>
      </div>
    </div>
  )
}
