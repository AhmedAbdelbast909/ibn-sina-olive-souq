"use client"

import { useState } from "react"
import Link from "next/link"
import { useProducts } from "@/hooks/use-products"
import { formatProductCount, type Product } from "@/lib/api"
import { ProductCard, ProductCardSkeleton } from "@/components/product-card"
import { EmptyState, ErrorState } from "@/components/empty-state"
import { PageShell } from "@/components/layout/page-shell"

export function CategoryClient({
  categorySlug,
  categoryName,
  initialProducts,
}: {
  categorySlug: string
  categoryName: string
  initialProducts: { data: Product[]; total: number }
}): React.ReactElement {
  const [search, setSearch] = useState("")
  const { products, total, isLoading, error, reload } = useProducts(
    {
      category: categorySlug || undefined,
      search: search.trim() || undefined,
      page: 1,
      perPage: 24,
    },
    search.trim() ? undefined : initialProducts,
  )

  if (isLoading && products.length === 0) {
    return (
      <PageShell>
        <div className="grid grid-cols-2 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      </PageShell>
    )
  }

  if (error) {
    return (
      <PageShell>
        <ErrorState message={error} onRetry={reload} />
      </PageShell>
    )
  }

  return (
    <PageShell>
      <Link href="/categories" className="text-sm font-medium text-teal-800">
        كل الأقسام
      </Link>
      <div className="mt-3 mb-4">
        <h1 className="text-2xl font-bold">{categoryName}</h1>
        <p className="text-sm text-stone-500">{isLoading ? "جاري تحميل المنتجات..." : formatProductCount(total)}</p>
      </div>
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        onInput={(e) => setSearch(e.currentTarget.value)}
        placeholder="ابحث في القسم"
        className="mb-4 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-800"
      />

      {products.length === 0 ? (
        <EmptyState
          title="لا توجد منتجات"
          description={search ? "مفيش منتج مطابق للبحث." : "مفيش منتجات في القسم ده حالياً."}
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </PageShell>
  )
}
