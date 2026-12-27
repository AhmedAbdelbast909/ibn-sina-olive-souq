"use client"

import Link from "next/link"
import { useProducts, useCategories } from "@/hooks/use-products"
import { ProductCard } from "@/components/product-card"
import { EmptyState, ErrorState } from "@/components/empty-state"
import { PageShell } from "@/components/layout/page-shell"
import { useSettings } from "@/hooks/use-settings"
import type { Category, Product } from "@/lib/api"
import { categoryIcon } from "@/components/category-icon"
import { PhoneCall, ShieldCheck, Truck } from "lucide-react"

export function HomeClient({
  initialProducts,
  initialCategories,
}: {
  initialProducts: Product[]
  initialCategories: Category[]
}): React.ReactElement {
  const { data: settings } = useSettings()
  const { products: featured, error: featuredError } = useProducts(
    { page: 1, perPage: 8 },
    { data: initialProducts, total: initialProducts.length },
  )
  const { data: categories } = useCategories(initialCategories)

  const storeName = settings?.name || "المتجر"
  const storeClosed = settings?.store_open === false

  return (
    <PageShell className="space-y-6 pb-8">
      {storeClosed && (
        <div className="rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
          المتجر مقفول حالياً. تقدر تتفرج على المنتجات، والطلب يرجع لما نفتح.
        </div>
      )}

      <section className="overflow-hidden rounded-[2rem] bg-[#10211c] px-5 py-7 text-white shadow-xl md:px-8 md:py-10">
        <h1 className="max-w-xl text-3xl font-bold leading-10 md:text-4xl">{storeName}</h1>
        <p className="mt-3 max-w-lg text-sm leading-7 text-stone-200">
          {settings?.tagline?.trim() || "منتجات مختارة، بأسعار واضحة وتوصيل لحد باب البيت."}
        </p>
        <div className="mt-6 grid grid-cols-2 gap-2 md:max-w-md">
          <Link
            href="/products"
            className="rounded-2xl bg-teal-500 px-3 py-3 text-center text-sm font-bold text-teal-950"
          >
            تسوق الآن
          </Link>
          <Link
            href="/track"
            className="rounded-2xl border border-white/20 px-3 py-3 text-center text-sm font-bold text-white"
          >
            تتبع طلبك
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-stone-200 bg-white px-2 py-3 text-center shadow-sm">
          <ShieldCheck className="mx-auto size-5 text-teal-800" />
          <p className="mt-2 text-[11px] font-semibold leading-4 text-stone-800">ادفع عند الاستلام</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white px-2 py-3 text-center shadow-sm">
          <PhoneCall className="mx-auto size-5 text-teal-800" />
          <p className="mt-2 text-[11px] font-semibold leading-4 text-stone-800">بنأكد الطلب بمكالمة</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white px-2 py-3 text-center shadow-sm">
          <Truck className="mx-auto size-5 text-teal-800" />
          <p className="mt-2 text-[11px] font-semibold leading-4 text-stone-800">توصيل للمحافظات</p>
        </div>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-bold text-stone-900">الطلب في 3 خطوات</h2>
        <ol className="mt-3 space-y-2 text-sm leading-6 text-stone-600">
          <li>1. اختار المنتج والصنف، وضيفه للسلة.</li>
          <li>2. اكتب الاسم والموبايل والعنوان، وشوف الشحن قبل التأكيد.</li>
          <li>3. هنكلمك نأكد الطلب، وتدفع للمندوب عند الاستلام.</li>
        </ol>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">الأقسام</h2>
          <Link href="/categories" className="text-sm font-medium text-teal-800">
            الكل
          </Link>
        </div>
        {categories.length ? (
          <div className="grid grid-cols-3 gap-2">
            {categories.map((cat) => {
              const Icon = categoryIcon(cat.slug)
              return (
                <Link
                  key={cat.id}
                  href={`/category/${cat.slug}`}
                  className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-white px-2 py-3 text-center shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <span className="flex size-10 items-center justify-center rounded-xl bg-teal-50 text-teal-800">
                    <Icon className="size-5" />
                  </span>
                  <span className="text-sm font-semibold text-stone-800">{cat.name}</span>
                </Link>
              )
            })}
          </div>
        ) : (
          <p className="text-sm text-stone-500">لا توجد أقسام بعد.</p>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">المنتجات</h2>
          <Link href="/products" className="text-sm font-medium text-teal-800">
            عرض الكل
          </Link>
        </div>

        {featuredError && <ErrorState message={featuredError} />}
        {!featuredError && featured.length === 0 && (
          <EmptyState title="لا توجد منتجات" description="مفيش منتجات متاحة دلوقتي." />
        )}
        {!featuredError && featured.length > 0 && (
          <div className="grid grid-cols-2 gap-3 pb-8 md:grid-cols-3 lg:grid-cols-4">
            {featured.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </PageShell>
  )
}
