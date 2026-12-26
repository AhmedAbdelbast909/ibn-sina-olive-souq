"use client"

import { useState } from "react"
import Link from "next/link"
import { useProducts, useCategories } from "@/hooks/use-products"
import { ProductCard, ProductCardSkeleton } from "@/components/product-card"
import { EmptyState, ErrorState } from "@/components/empty-state"
import { Search, ArrowRight, Store } from "lucide-react"
import { useRouter } from "next/navigation"
import { useSettings } from "@/hooks/use-settings"

export default function Home(): React.ReactElement {
  const router = useRouter()
  const { data: settings } = useSettings()
  const { products: featured, isLoading: featuredLoading, error: featuredError } =
    useProducts({ page: 1, perPage: 8 })
  const { data: categories, isLoading: catsLoading } = useCategories()
  const [search, setSearch] = useState("")

  const storeName = settings?.name || "AutoVerse"
  const storeClosed = settings?.store_open === false

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (!search.trim()) return
    router.push(`/products?search=${encodeURIComponent(search.trim())}`)
  }

  if (featuredLoading) {
    return <HomeSkeleton />
  }

  return (
    <div className="space-y-8">
      {storeClosed && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          المتجر مقفول حالياً. تقدر تتفرج على المنتجات، والطلب هيرجع لما نفتح.
        </div>
      )}
      {/* Hero */}
      <section className="relative rounded-2xl overflow-hidden border border-amber-200 bg-amber-50">
        <div className="px-6 py-10 md:px-12 md:py-16">
          <div className="max-w-2xl">
            <h1 className="text-3xl md:text-5xl font-bold text-slate-900 text-balance leading-tight">
              {storeName} — تسوق وادفع عند الاستلام
            </h1>
            <p className="mt-4 text-lg text-slate-600">
              تسوق أحدث الهواتف والأجهزة اللوحية والإكسسوارات وادفع عند
              الاستلام. توصيل لجميع المحافظات.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <Link
                href="/categories"
                className="flex-1 bg-amber-600 text-white px-6 py-3 rounded-xl font-semibold text-center hover:bg-amber-700 transition-colors"
              >
                ابدأ التسوق
              </Link>
              <Link
                href="/products"
                className="flex-1 border border-slate-300 bg-white text-slate-900 px-6 py-3 rounded-xl font-semibold text-center hover:bg-slate-50 transition-colors inline-flex items-center justify-center gap-2"
              >
                <Store className="size-5" /> عرض المتجر
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Quick search */}
      <section className="px-4">
        <form onSubmit={handleSearch} className="max-w-md mx-auto">
          <div className="relative">
            <Search className="absolute inset-y-0 start-3 h-full size-5 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث عن منتج..."
              className="block w-full rounded-lg border border-slate-300 bg-white ps-10 pe-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!search.trim()}
              className="absolute inset-y-0 end-2 flex items-center gap-2 px-3 text-sm font-medium text-amber-600 disabled:opacity-50 disabled:pointer-events-none"
            >
              البحث <ArrowRight className="size-4" />
            </button>
          </div>
        </form>
      </section>

      {/* Categories */}
      <section>
        <h2 className="text-lg font-bold text-slate-900 mb-4">الأقسام</h2>
        {catsLoading ? (
          <div className="flex gap-3 overflow-x-auto pb-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex-shrink-0 h-10 w-24 rounded-lg bg-slate-200 animate-pulse" />
            ))}
          </div>
        ) : categories?.length ? (
          <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/category/${cat.slug}`}
                className="flex-shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-full border border-slate-200 bg-white text-sm text-slate-700 hover:border-amber-600 hover:text-amber-600 transition-colors"
              >
                {cat.name}
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">لا توجد أقسام بعد.</p>
        )}
      </section>

      {/* Products grid */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900">المنتجات</h2>
          <Link href="/products" className="text-sm font-medium text-amber-600 hover:underline">
            عرض الكل <ArrowRight className="size-4 inline ml-1" />
          </Link>
        </div>

        {featuredError && <ErrorState message={featuredError} />}
        {!featuredError && featured.length === 0 && (
          <EmptyState
            title="لا توجد منتجات"
            description="ليس هناك منتجات متاحة للعرض في الوقت الحالي."
          />
        )}
        {featuredError ? null : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {featured.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function HomeSkeleton(): React.ReactElement {
  return (
    <div className="space-y-8">
      <section className="rounded-2xl overflow-hidden border border-amber-200 bg-amber-50 p-6 md:p-12">
        <div className="h-4 w-1/3 bg-slate-200 rounded mb-6" />
        <div className="h-3 w-full bg-slate-200 rounded mb-4" />
        <div className="h-3 w-1/2 bg-slate-200 rounded" />
      </section>
      <section className="h-14 max-w-md mx-auto rounded-lg border border-slate-300 bg-slate-200" />
      <section>
        <h2 className="text-lg font-bold text-slate-900 mb-4">الأقسام</h2>
        <div className="flex gap-3 overflow-x-auto pb-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex-shrink-0 h-10 w-24 rounded-lg bg-slate-200 animate-pulse" />
          ))}
        </div>
      </section>
      <section>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      </section>
    </div>
  )
}
