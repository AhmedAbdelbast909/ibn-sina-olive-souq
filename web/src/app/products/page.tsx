"use client"

import { Suspense, useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useProducts } from "@/hooks/use-products"
import { ProductCard, ProductCardSkeleton } from "@/components/product-card"
import { EmptyState, ErrorState, LoadingSpinner } from "@/components/empty-state"
import { Search } from "lucide-react"

function ProductsCatalog(): React.ReactElement {
  const router = useRouter()
  const searchParams = useSearchParams()
  const initialSearch = searchParams.get("search") ?? ""
  const [search, setSearch] = useState(initialSearch)
  const { products, total, isLoading, error, reload } = useProducts({
    search: initialSearch || undefined,
    page: 1,
    perPage: 24,
  })

  useEffect(() => {
    setSearch(initialSearch)
  }, [initialSearch])

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const next = search.trim()
    router.push(next ? `/products?search=${encodeURIComponent(next)}` : "/products")
  }

  return (
    <div className="py-10">
      <div className="max-w-5xl mx-auto px-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">كل المنتجات</h1>
            <p className="text-sm text-slate-500">{total} منتج · الدفع عند الاستلام</p>
          </div>
          <form onSubmit={handleSearch} className="relative w-full md:w-72">
            <Search className="absolute inset-y-0 start-3 h-full size-5 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث عن منتج..."
              className="block w-full rounded-lg border border-slate-300 bg-white ps-10 pe-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-none"
            />
          </form>
        </div>

        {isLoading && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <ProductCardSkeleton key={i} />
            ))}
          </div>
        )}

        {error && <ErrorState message={error} onRetry={reload} />}

        {!isLoading && !error && products.length === 0 && (
          <EmptyState
            title="لا توجد منتجات"
            description={
              initialSearch
                ? "لم نعثر على منتجات تطابق بحثك."
                : "لا توجد منتجات متاحة حالياً."
            }
          />
        )}

        {!isLoading && !error && products.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default function ProductsPage(): React.ReactElement {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center">
          <LoadingSpinner className="mx-auto" />
        </div>
      }
    >
      <ProductsCatalog />
    </Suspense>
  )
}
