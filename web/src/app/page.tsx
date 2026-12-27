import { HomeClient } from "./home-client"
import { getStoreCategories, getStoreProducts } from "@/lib/server-store"

export const dynamic = "force-dynamic"

export default async function Home(): Promise<React.ReactElement> {
  const [products, categories] = await Promise.all([
    getStoreProducts({ page: 1, perPage: 8 }).catch(() => ({ data: [], total: 0 })),
    getStoreCategories().catch(() => []),
  ])

  return <HomeClient initialProducts={products.data} initialCategories={categories} />
}
