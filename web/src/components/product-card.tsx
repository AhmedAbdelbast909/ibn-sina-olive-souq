"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { formatProductPrice } from "@/lib/api"
import { Plus } from "lucide-react"
import { useCartStore } from "@/lib/cart"
import { type Product } from "@/lib/api"
import { ProductImage } from "@/components/product-image"
import { useCartToast } from "@/components/cart-toast"

interface ProductCardProps {
  product: Product
}

export function ProductCard({ product }: ProductCardProps): React.ReactElement {
  const router = useRouter()
  const { add } = useCartStore()
  const { showAdded } = useCartToast()
  const firstImage = product.images?.[0]
  const variants = product.variants ?? []
  const hasVariants = variants.length > 0
  const needsChoice = variants.length > 1
  const inStock = hasVariants ? variants.some((variant) => (variant.stock ?? 0) > 0) : false

  const handleAdd = () => {
    if (!hasVariants || !inStock) return
    if (needsChoice) {
      router.push(`/product/${product.slug}#variants`)
      return
    }
    const defaultVariant = variants[0]
    add({
      variant_id: defaultVariant.id,
      product_id: product.id,
      product_name: product.name,
      variant_name: defaultVariant.name,
      unit_price_cents: product.base_price_cents + defaultVariant.price_adjust_cents,
      quantity: 1,
      image_url: firstImage?.url ?? null,
    })
    showAdded(product.name)
  }

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg">
      <Link href={`/product/${product.slug}`} aria-label={`عرض ${product.name}`} className="relative z-10 block aspect-square bg-[#10211c]">
        <ProductImage
          src={firstImage?.url}
          alt={firstImage?.alt_text || product.name}
          className="h-full w-full object-contain"
        />
        {!inStock && (
          <span className="absolute start-2 top-2 rounded-full bg-red-600 px-2 py-1 text-[11px] font-semibold text-white">
            نفذ المخزون
          </span>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-3">
        <Link href={`/product/${product.slug}`}>
          <h3 className="line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-stone-900">
            {product.name}
          </h3>
        </Link>
        <p className="mt-2 text-end text-sm font-bold text-teal-800">
          <bdi dir="ltr">{formatProductPrice(product)}</bdi>
        </p>
        {needsChoice && <p className="mt-1 text-[11px] text-stone-500">أكتر من صنف</p>}
        <button
          type="button"
          disabled={!inStock}
          onClick={handleAdd}
          className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-1 rounded-xl bg-teal-800 px-2 text-sm font-semibold text-white disabled:bg-stone-300"
        >
          {!inStock ? "نفذ المخزون" : (
            <>
              <Plus className="size-4" />
              {needsChoice ? "اختار الصنف" : "أضف للسلة"}
            </>
          )}
        </button>
      </div>
    </article>
  )
}

export function ProductCardSkeleton(): React.ReactElement {
  return (
    <article className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
      <div className="aspect-square bg-stone-200" />
      <div className="space-y-2 p-3">
        <div className="h-4 w-full rounded bg-stone-200" />
        <div className="h-4 w-2/3 rounded bg-stone-200" />
        <div className="h-10 w-full rounded-xl bg-stone-200" />
      </div>
    </article>
  )
}
