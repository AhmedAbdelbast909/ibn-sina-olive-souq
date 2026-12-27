import { ProductsCatalog } from "./catalog"
import { getStoreCategories, getStoreProducts } from "@/lib/server-store"

export const dynamic = "force-dynamic"

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string }>
}): Promise<React.ReactElement> {
  const params = await searchParams
  const search = params.search?.trim() ?? ""
  const [initialProducts, initialCategories] = await Promise.all([
    getStoreProducts({
      search: search || undefined,
      page: 1,
      perPage: 24,
    }).catch(() => ({ data: [], total: 0 })),
    getStoreCategories().catch(() => []),
  ])

  return (
    <ProductsCatalog
      initialSearch={search}
      initialProducts={initialProducts}
      initialCategories={initialCategories}
    />
  )
}
