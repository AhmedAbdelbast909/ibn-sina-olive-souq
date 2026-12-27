import { CategoryClient } from "./category-client"
import { getStoreCategories, getStoreProducts } from "@/lib/server-store"

export const dynamic = "force-dynamic"

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<React.ReactElement> {
  const { slug } = await params
  const categorySlug = decodeURIComponent(slug)
  const [categories, initialProducts] = await Promise.all([
    getStoreCategories().catch(() => []),
    getStoreProducts({ category: categorySlug, page: 1, perPage: 24 }).catch(() => ({ data: [], total: 0 })),
  ])
  const categoryName =
    categories.find((category) => category.slug === categorySlug)?.name || categorySlug || "المنتجات"

  return (
    <CategoryClient
      categorySlug={categorySlug}
      categoryName={categoryName}
      initialProducts={initialProducts}
    />
  )
}
