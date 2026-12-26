"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { formatPriceWithSymbol } from "@/lib/api"
import { Plus } from "lucide-react"
import { useCartStore } from "@/lib/cart"
import { type Product } from "@/lib/api"
import { ProductImage } from "@/components/product-image"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

interface ProductCardProps {
  product: Product
}

export function ProductCard({ product }: ProductCardProps): React.ReactElement {
  const router = useRouter()
  const { add } = useCartStore()
  const firstImage = product.images?.[0]
  const variants = product.variants ?? []
  const hasVariants = variants.length > 0
  const needsChoice = variants.length > 1
  const inStock = hasVariants
    ? variants.some((v) => (v.stock ?? 0) > 0)
    : true

  const handleAdd = () => {
    if (!hasVariants || !inStock) return
    if (needsChoice) {
      router.push(`/product/${product.slug}`)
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
    })
  }

  return (
    <article className="group rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm transition-shadow hover:shadow-md">
      <Link href={`/product/${product.slug}`} className="relative block h-48 bg-slate-100 overflow-hidden">
        {firstImage ? (
          <ProductImage
            src={firstImage.url}
            alt={firstImage.alt_text || product.name}
            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="h-full w-full animate-pulse bg-slate-200" />
        )}
        {!inStock && (
          <span className="absolute start-2 pe-2 top-2 z-10 inline-flex items-center gap-1 rounded-lg bg-red-600 px-2 py-1 text-xs font-semibold text-white">
            نفذ المخزون
          </span>
        )}
      </Link>
      <div className="p-4">
        {product.category_id !== undefined && (
          <Badge variant="outline" className="text-[10px] uppercase tracking-wider">
            قسم
          </Badge>
        )}
        <Link href={`/product/${product.slug}`}>
          <h3 className="mt-2 text-base font-semibold text-slate-900 line-clamp-2 group-hover:text-amber-600">
            {product.name}
          </h3>
        </Link>
        <div className="mt-3 flex items-center gap-2">
          <span className="font-bold text-amber-700">
            {formatPriceWithSymbol(product.base_price_cents)}
          </span>
          {hasVariants && (
            <span className="text-xs text-slate-500">أصناف متعددة</span>
          )}
        </div>
      </div>
      <footer className="px-4 pb-3">
        <Button
          variant="outline"
          size="sm"
          disabled={!inStock}
          onClick={handleAdd}
          className="w-full"
        >
          {!inStock ? (
            "نفذ المخزون"
          ) : (
            <>
              <Plus className="size-4" /> {needsChoice ? "اختر الصنف" : "أضف للسلة"}
            </>
          )}
        </Button>
      </footer>
    </article>
  )
}

export function ProductCardSkeleton(): React.ReactElement {
  return (
    <article className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm">
      <div className="h-48 bg-slate-200" />
      <div className="p-4">
        <div className="h-3 w-3/4 bg-slate-200 rounded mb-2" />
        <div className="h-4 w-full bg-slate-200 rounded mb-3" />
        <div className="h-3 w-1/2 bg-slate-200 rounded" />
      </div>
    </article>
  )
}
