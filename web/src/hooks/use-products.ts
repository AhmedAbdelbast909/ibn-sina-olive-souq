import { useState, useEffect, useCallback } from "react"
import { storeApi, type Product, type Category } from "@/lib/api"

type UseProductsReturn = {
  products: Product[]
  total: number
  isLoading: boolean
  error: string | null
  reload: () => void
}

export function useProducts(params?: {
  search?: string
  category?: string
  page?: number
  perPage?: number
}): UseProductsReturn {
  const [products, setProducts] = useState<Product[]>([])
  const [total, setTotal] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    setIsLoading(true)
    setError(null)
    try {
      const res = await storeApi.listProducts(params)
      setProducts(res.data)
      setTotal(res.total)
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذّر تحميل المنتجات")
    } finally {
      setIsLoading(false)
    }
  }, [params?.search, params?.category, params?.page, params?.perPage])

  useEffect(() => {
    load()
  }, [load])

  return { products, total, isLoading, error, reload: load }
}

export function useCategories() {
  const [data, setData] = useState<Category[] | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const res = await storeApi.listCategories()
      setData(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذّر تحميل الأقسام")
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return { data: data ?? [], isLoading, error, reload: load }
}

export function useProduct(slug: string | null | undefined) {
  const [product, setProduct] = useState<Product | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!slug) return
    setIsLoading(true)
    setError(null)
    try {
      const res = await storeApi.getProduct(slug)
      setProduct(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذّر تحميل المنتج")
    } finally {
      setIsLoading(false)
    }
  }, [slug])

  useEffect(() => {
    load()
  }, [load])

  return { product, isLoading, error, reload: load }
}
