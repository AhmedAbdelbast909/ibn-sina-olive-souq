"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import Link from "next/link"
import { useProducts } from "@/hooks/use-products"
import { ProductCard, ProductCardSkeleton } from "@/components/product-card"
import { EmptyState, ErrorState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { ArrowLeft, Search } from "lucide-react"

export default function CategoryPage(): React.ReactElement {
  const { slug } = useParams()
  const router = useRouter()
  const categorySlug = typeof slug === "string" ? slug : Array.isArray(slug) ? slug[0] : ""
  const [search, setSearch] = useState("")
  const { products, total, isLoading, error, reload } = useProducts({
    category: categorySlug || undefined,
    page: 1,
    perPage: 24,
  })

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (!search.trim()) {
      reload()
      return
    }
    router.push(`/category/${slug}?search=${encodeURIComponent(search.trim())}`)
  }

  useEffect(() => {
    const params = new URLSearchParams(
      typeof window !== "undefined" ? window.location.search : "",
    )
    const s = params.get("search") || ""
    setSearch(s)
  }, [categorySlug])

  if (isLoading) {
    return (
      <div className="py-10 max-w-5xl mx-auto px-4">
        <nav className="mb-6 text-sm">
          <Link href="/categories" className="text-amber-600 hover:underline">
            <ArrowLeft className="size-4 inline mr-1" /> العودة للأقسام
          </Link>
        </nav>
        <h1 className="text-2xl font-bold text-slate-900 mb-8">جاري التحميل...</h1>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="py-10 max-w-5xl mx-auto px-4">
        <ErrorState message={error} />
      </div>
    )
  }

  return (
    <div className="py-10">
      <div className="max-w-5xl mx-auto px-4">
        <nav className="mb-6 text-sm">
          <Link href="/categories" className="text-amber-600 hover:underline">
            <ArrowLeft className="size-4 inline mr-1" /> العودة للأقسام
          </Link>
        </nav>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {categorySlug ? decodeURIComponent(categorySlug) : "المنتجات"}
            </h1>
            <p className="text-sm text-slate-500">
              {total} منتج
            </p>
          </div>
          <div className="relative w-full md:w-64">
            <Search className="absolute inset-y-0 start-3 h-full size-5 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث في هذا القسم..."
              className="block w-full rounded-lg border border-slate-300 bg-white ps-10 pe-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-none"
            />
          </div>
        </div>

        {products.length === 0 && (
          <EmptyState
            title="لا توجد منتجات"
            description={
              search
                ? "لم نعثر على منتجات تطابق بحثك."
                : "لا توجد منتجات متاحة في هذا القسم حالياً."
            }
            action={
              <Button variant="outline" onClick={reload}>
                إعادة التحميل
              </Button>
            }
          />
        )}

        {products.length > 0 && (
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
