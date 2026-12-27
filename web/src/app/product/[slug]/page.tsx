"use client"

import { useParams, useRouter } from "next/navigation"
import { useState, useCallback, useEffect } from "react"
import Link from "next/link"
import { useCategories, useProduct, useProducts } from "@/hooks/use-products"
import { useCartStore } from "@/lib/cart"
import { formatPriceWithSymbol } from "@/lib/api"
import { ProductImage } from "@/components/product-image"
import { Button } from "@/components/ui/button"
import { ErrorState, LoadingSpinner } from "@/components/empty-state"
import { PageShell } from "@/components/layout/page-shell"
import { ProductCard } from "@/components/product-card"
import { useCartToast } from "@/components/cart-toast"

export default function ProductPage(): React.ReactElement {
  const { slug } = useParams()
  const { add } = useCartStore()
  const { showAdded } = useCartToast()
  const router = useRouter()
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
  const [highlightVariants, setHighlightVariants] = useState(false)

  useEffect(() => {
    if (!product || selectedVariant) return
    const firstAvailable = product.variants.find((variant) => variant.stock > 0) ?? product.variants[0]
    if (firstAvailable) setSelectedVariant(firstAvailable)
  }, [product, selectedVariant])

  useEffect(() => {
    if (!product || window.location.hash !== "#variants") return
    const section = document.getElementById("variants")
    section?.scrollIntoView({ behavior: "smooth", block: "center" })
    setHighlightVariants(true)
    const handle = window.setTimeout(() => setHighlightVariants(false), 1800)
    return () => window.clearTimeout(handle)
  }, [product])

  const variants = product?.variants ?? []
  const inStock = selectedVariant ? selectedVariant.stock > 0 : false

  const handleAdd = useCallback(() => {
    if (!product || !selectedVariant || !inStock) return false
    const unitPrice = product.base_price_cents + (selectedVariant.price_adjust_cents ?? 0)
    add({
      variant_id: selectedVariant.id,
      product_id: product.id,
      product_name: product.name,
      variant_name: selectedVariant.name,
      unit_price_cents: unitPrice,
      quantity,
      image_url: product.images?.[0]?.url ?? null,
    })
    setAdded(true)
    showAdded(product.name)
    setTimeout(() => setAdded(false), 1800)
    return true
  }, [product, selectedVariant, inStock, quantity, add, showAdded])

  const buyNow = useCallback(() => {
    if (handleAdd()) router.push("/checkout")
  }, [handleAdd, router])

  if (isLoading) {
    return (
      <PageShell className="py-16">
        <LoadingSpinner className="mx-auto" />
      </PageShell>
    )
  }
  if (error || !product) {
    return (
      <PageShell>
        <ErrorState message={error || "المنتج غير متوفر"} onRetry={reload} />
      </PageShell>
    )
  }

  const unitPrice = product.base_price_cents + (selectedVariant?.price_adjust_cents ?? 0)
  const totalPrice = unitPrice * quantity
  const firstImage = product.images?.[0]
  const buttonText = added ? "اتضاف للسلة" : !inStock ? "نفذ المخزون" : "أضف إلى السلة"

  return (
    <PageShell className="pb-28 md:pb-12">
      <nav className="mb-4 text-sm text-stone-500">
        <Link href="/products" className="font-medium text-teal-800">
          المنتجات
        </Link>
        <span className="mx-2">/</span>
        <span>{product.name}</span>
      </nav>

      <div>
        <h1 className="text-2xl font-bold leading-8">{product.name}</h1>
        <p className="mt-2 text-2xl font-bold text-teal-800">{formatPriceWithSymbol(unitPrice)}</p>
        <p className="mt-1 text-sm text-stone-500">
          {inStock ? `متاح ${selectedVariant?.stock ?? 0}` : "نفذ المخزون"}
        </p>
      </div>

      <div className="mt-4 overflow-hidden rounded-3xl border border-stone-200 bg-white">
        <div className="h-48 bg-stone-100 md:h-72">
          <ProductImage
            src={firstImage?.url}
            alt={firstImage?.alt_text || product.name}
            className="h-full w-full object-contain"
          />
        </div>
      </div>

      {product.description && (
        <p className="mt-3 text-sm leading-6 text-stone-600">{product.description}</p>
      )}

      {variants.length > 0 && (
        <section
          id="variants"
          className={`mt-4 scroll-mt-28 rounded-2xl border bg-white p-4 ${
            highlightVariants ? "border-teal-800 ring-2 ring-teal-200" : "border-stone-200"
          }`}
        >
          <h2 className="mb-3 text-sm font-bold">اختار الصنف</h2>
          <div className="grid grid-cols-2 gap-2">
            {variants.map((variant) => {
              const selected = selectedVariant?.id === variant.id
              return (
                <button
                  key={variant.id}
                  type="button"
                  disabled={variant.stock === 0}
                  onClick={() => {
                    setSelectedVariant(variant)
                    setQuantity(1)
                  }}
                  className={`rounded-xl border px-3 py-3 text-start ${
                    selected ? "border-teal-800 bg-teal-50" : "border-stone-200 bg-white"
                  } disabled:opacity-50`}
                >
                  <span className="block text-sm font-semibold">{variant.name}</span>
                  <span className="mt-1 block text-sm font-bold text-teal-800">
                    {formatPriceWithSymbol(product.base_price_cents + variant.price_adjust_cents)}
                  </span>
                  <span className="mt-1 block text-xs text-stone-500">
                    {variant.stock === 0 ? "نفذ المخزون" : `متاح ${variant.stock}`}
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      )}

      <section className="mt-4 rounded-2xl border border-stone-200 bg-white p-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">الكمية</span>
          <div className="inline-flex items-center rounded-xl border border-stone-200">
            <button
              type="button"
              onClick={() => setQuantity((value) => Math.max(1, value - 1))}
              disabled={quantity === 1 || !inStock}
              className="flex size-10 items-center justify-center disabled:opacity-40"
              aria-label="تقليل الكمية"
            >
              −
            </button>
            <span className="min-w-8 text-center font-semibold">{quantity}</span>
            <button
              type="button"
              onClick={() => setQuantity((value) => value + 1)}
              disabled={!inStock || quantity >= (selectedVariant?.stock ?? 1)}
              className="flex size-10 items-center justify-center disabled:opacity-40"
              aria-label="زيادة الكمية"
            >
              +
            </button>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3">
          <span className="text-sm text-stone-600">الإجمالي</span>
          <span className="text-lg font-bold text-teal-800">{formatPriceWithSymbol(totalPrice)}</span>
        </div>
        <Button
          variant="primary"
          disabled={!selectedVariant || !inStock}
          onClick={handleAdd}
          className="mt-4 hidden w-full py-3 md:inline-flex"
        >
          {buttonText}
        </Button>
        <Button
          variant="outline"
          disabled={!selectedVariant || !inStock}
          onClick={buyNow}
          className="mt-2 hidden w-full py-3 md:inline-flex"
        >
          اشتري دلوقتي
        </Button>
      </section>

      <RelatedProducts productId={product.id} categoryId={product.category_id} />

      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 border-t border-stone-200 bg-white/95 p-3 backdrop-blur md:hidden">
        <div className="mx-auto flex max-w-5xl items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-stone-500">{selectedVariant?.name || "اختار الصنف"}</p>
            <p className="font-bold text-teal-800">{formatPriceWithSymbol(totalPrice)}</p>
          </div>
          <button
            type="button"
            disabled={!selectedVariant || !inStock}
            onClick={handleAdd}
            className="rounded-xl bg-teal-800 px-3 py-2.5 text-sm font-semibold text-white disabled:bg-stone-300"
          >
            {buttonText}
          </button>
          <button
            type="button"
            disabled={!selectedVariant || !inStock}
            onClick={buyNow}
            className="rounded-xl border border-teal-800 px-3 py-2.5 text-sm font-semibold text-teal-900 disabled:border-stone-300 disabled:text-stone-400"
          >
            اشتري
          </button>
        </div>
      </div>
    </PageShell>
  )
}

function RelatedProducts({
  productId,
  categoryId,
}: {
  productId: number
  categoryId: number | null
}): React.ReactElement | null {
  const { data: categories } = useCategories()
  const categorySlug = categories.find((category) => category.id === categoryId)?.slug
  const { products } = useProducts(
    { category: categorySlug, page: 1, perPage: 8 },
    undefined,
  )
  const related = products.filter((item) => item.id !== productId).slice(0, 4)
  if (!categorySlug || related.length === 0) return null
  return (
    <section className="mt-6">
      <h2 className="mb-3 text-lg font-bold">منتجات مشابهة</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {related.map((item) => (
          <ProductCard key={item.id} product={item} />
        ))}
      </div>
    </section>
  )
}
