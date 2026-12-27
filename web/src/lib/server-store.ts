import type { Category, Product, Settings } from "@/lib/api"

function backendBase(): string {
  return (process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:3000").replace(/\/+$/, "")
}

async function storeGet<T>(path: string): Promise<T> {
  const response = await fetch(`${backendBase()}/api/store${path}`, { cache: "no-store" })
  if (!response.ok) {
    throw new Error(`store request failed (${response.status})`)
  }
  return response.json() as Promise<T>
}

export async function getStoreProducts(params?: {
  search?: string
  category?: string
  page?: number
  perPage?: number
}): Promise<{ data: Product[]; total: number }> {
  const qs = new URLSearchParams()
  if (params?.search) qs.set("search", params.search)
  if (params?.category) qs.set("category", params.category)
  if (params?.page) qs.set("page", String(params.page))
  if (params?.perPage) qs.set("perPage", String(params.perPage))
  const suffix = qs.toString() ? `?${qs.toString()}` : ""
  return storeGet(`/products${suffix}`)
}

export async function getStoreCategories(): Promise<Category[]> {
  return storeGet("/categories")
}

export async function getStoreSettings(): Promise<Settings> {
  return storeGet("/settings")
}
