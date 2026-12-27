import { CategoriesClient } from "./categories-client"
import { getStoreCategories } from "@/lib/server-store"

export const dynamic = "force-dynamic"

export default async function CategoriesPage(): Promise<React.ReactElement> {
  const categories = await getStoreCategories().catch(() => [])
  return <CategoriesClient initialCategories={categories} />
}
