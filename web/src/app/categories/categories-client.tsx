"use client"

import { useState } from "react"
import Link from "next/link"
import { useCategories } from "@/hooks/use-products"
import { EmptyState, ErrorState } from "@/components/empty-state"
import { PageShell } from "@/components/layout/page-shell"
import { categoryIcon } from "@/components/category-icon"
import type { Category } from "@/lib/api"

export function CategoriesClient({
  initialCategories,
}: {
  initialCategories: Category[]
}): React.ReactElement {
  const { data: categories, isLoading, error } = useCategories(initialCategories)
  const [search, setSearch] = useState("")

  if (isLoading) {
    return (
      <PageShell>
        <h1 className="mb-4 text-2xl font-bold">الأقسام</h1>
        <div className="grid grid-cols-2 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-stone-200" />
          ))}
        </div>
      </PageShell>
    )
  }

  if (error) {
    return (
      <PageShell>
        <ErrorState message={error} />
      </PageShell>
    )
  }

  const visible = categories.filter((category) =>
    category.name.toLowerCase().includes(search.trim().toLowerCase()),
  )

  return (
    <PageShell>
      <h1 className="mb-4 text-2xl font-bold">الأقسام</h1>
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        onInput={(e) => setSearch(e.currentTarget.value)}
        placeholder="صفّي الأقسام"
        aria-label="تصفية الأقسام"
        className="mb-4 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-800"
      />
      {categories.length === 0 ? (
        <EmptyState title="لا توجد أقسام" description="لسه متضافش أقسام للمتجر." />
      ) : visible.length === 0 ? (
        <EmptyState title="مفيش نتائج" description="جرّب اسم قسم تاني." />
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {visible.map((category) => {
            const Icon = categoryIcon(category.slug)
            return (
              <Link
                key={category.id}
                href={`/category/${category.slug}`}
                className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-white px-3 py-5 text-center shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <span className="flex size-11 items-center justify-center rounded-xl bg-teal-50 text-teal-800">
                  <Icon className="size-5" />
                </span>
                <span className="text-base font-bold text-stone-900">{category.name}</span>
                <span className="text-xs text-stone-500">عرض المنتجات</span>
              </Link>
            )
          })}
        </div>
      )}
    </PageShell>
  )
}
