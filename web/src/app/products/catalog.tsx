"use client"

import { useState } from "react"
import Link from "next/link"
import { useProducts } from "@/hooks/use-products"
import { formatProductCount, type Category, type Product } from "@/lib/api"
import { ProductCard, ProductCardSkeleton } from "@/components/product-card"
import { EmptyState, ErrorState } from "@/components/empty-state"
import { PageShell } from "@/components/layout/page-shell"

export function ProductsCatalog({
  initialSearch,
  initialProducts,
  initialCategories,
}: {
  initialSearch: string
  initialProducts: { data: Product[]; total: number }
  initialCategories: Category[]
}): React.ReactElement {
  const query = initialSearch.trim()
  const [category, setCategory] = useState("")
  const { products, isLoading, error, reload } = useProducts(
    {
      search: query || undefined,
      category: category || undefined,
      page: 1,
      perPage: 24,
    },
    category ? undefined : initialProducts,
  )
  const visibleProducts = query
    ? products.filter((product) =>
        `${product.name} ${product.description ?? ""}`.toLowerCase().includes(query.toLowerCase()),
      )
    : products

  return (
    <PageShell className="pb-8">
      <div className="mb-4">
        <h1 className="text-2xl font-bold">كل المنتجات</h1>
        <p className="text-sm text-stone-500">
          {isLoading ? "جاري تحميل المنتجات..." : formatProductCount(visibleProducts.length)}
        </p>
        {query && <p className="mt-1 text-sm text-stone-600">نتائج البحث عن «{query}»</p>}
      </div>

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        <button
          type="button"
          onClick={() => setCategory("")}
          className={`shrink-0 rounded-full px-3 py-2 text-sm font-semibold ${
            category === "" ? "bg-teal-800 text-white" : "border border-stone-200 bg-white text-stone-700"
          }`}
        >
          الكل
        </button>
        {initialCategories.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setCategory(item.slug)}
            className={`shrink-0 rounded-full px-3 py-2 text-sm font-semibold ${
              category === item.slug ? "bg-teal-800 text-white" : "border border-stone-200 bg-white text-stone-700"
            }`}
          >
            {item.name}
          </button>
        ))}
        <Link
          href="/categories"
          className="shrink-0 rounded-full border border-stone-200 bg-white px-3 py-2 text-sm font-semibold text-teal-800"
        >
          الأقسام
        </Link>
      </div>

      {isLoading && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      )}

      {error && <ErrorState message={error} onRetry={reload} />}

      {!isLoading && !error && visibleProducts.length === 0 && (
        <EmptyState
          title="لا توجد منتجات"
          description={query ? "مفيش منتج مطابق للبحث." : "مفيش منتجات متاحة حالياً."}
        />
      )}

      {!isLoading && !error && visibleProducts.length > 0 && (
        <div className="grid grid-cols-2 gap-3 pb-8 md:grid-cols-3 lg:grid-cols-4">
          {visibleProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </PageShell>
  )
}
