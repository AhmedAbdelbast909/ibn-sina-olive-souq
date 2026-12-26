"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useCategories, useProducts } from "@/hooks/use-products"
import { EmptyState, ErrorState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"

export default function CategoriesPage(): React.ReactElement {
  const { data: categories, isLoading: catsLoading, error: catsError } =
    useCategories()
  const [search, setSearch] = useState("")

  if (catsLoading) {
    return (
      <div className="py-10">
        <div className="max-w-4xl mx-auto px-4">
          <h1 className="text-2xl font-bold text-slate-900 mb-6">الأقسام</h1>
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-12 w-32 rounded-lg bg-slate-200 animate-pulse mb-3" />
          ))}
        </div>
      </div>
    )
  }

  if (catsError) {
    return (
      <div className="py-10 max-w-4xl mx-auto px-4">
        <ErrorState message={catsError} />
      </div>
    )
  }

  return (
    <div className="py-10">
      <div className="max-w-4xl mx-auto px-4">
        <h1 className="text-2xl font-bold text-slate-900 mb-8">الأقسام</h1>
        {catsError ? null : (
          <>
            <div className="relative mb-8">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث عن قسم..."
                className="block w-full rounded-lg border border-slate-300 bg-white ps-10 pe-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {categories.filter((c) =>
                c.name.toLowerCase().includes(search.toLowerCase()),
              ).map((cat) => (
                <Link
                  key={cat.id}
                  href={`/category/${cat.slug}`}
                  className="block aspect-square rounded-xl border border-slate-200 bg-white p-4 flex flex-col items-center justify-center gap-3 hover:border-amber-600 hover:bg-amber-50 transition-colors"
                >
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                    <span className="text-2xl">📦</span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 text-center">
                    {cat.name}
                  </h3>
                </Link>
              ))}
            </div>
            {categories.length === 0 && (
              <EmptyState
                title="لا توجد أقسام"
                description="لم يتم إضافة أقسام للمتجر بعد."
              />
            )}
          </>
        )}
      </div>
    </div>
  )
}
