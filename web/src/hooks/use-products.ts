import { useState, useEffect, useCallback, useRef } from "react"
import { storeApi, type Product, type Category } from "@/lib/api"

type UseProductsReturn = {
  products: Product[]
  total: number
  isLoading: boolean
  error: string | null
  reload: () => void
}

export function useProducts(
  params?: {
    search?: string
    category?: string
    page?: number
    perPage?: number
  },
  initial?: { data: Product[]; total: number },
): UseProductsReturn {
  const [products, setProducts] = useState<Product[]>(initial?.data ?? [])
  const [total, setTotal] = useState(initial?.total ?? 0)
  const [isLoading, setIsLoading] = useState(!initial)
  const [error, setError] = useState<string | null>(null)
  const latestRequest = useRef(0)
  const hasData = useRef(Boolean(initial))

  const load = useCallback(async (requestId: number) => {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    if (!hasData.current) setIsLoading(true)
    setError(null)
    try {
      const res = await storeApi.listProducts(params)
      if (requestId !== latestRequest.current) return
      setProducts(res.data)
      setTotal(res.total)
      hasData.current = true
    } catch (err) {
      if (requestId !== latestRequest.current) return
      setError(err instanceof Error ? err.message : "تعذّر تحميل المنتجات")
    } finally {
      if (requestId === latestRequest.current) setIsLoading(false)
    }
  }, [params?.search, params?.category, params?.page, params?.perPage])

  useEffect(() => {
    latestRequest.current += 1
    void load(latestRequest.current)
  }, [load])

  const reload = useCallback(() => {
    latestRequest.current += 1
    void load(latestRequest.current)
  }, [load])

  return { products, total, isLoading, error, reload }
}

export function useCategories(initial?: Category[]) {
  const [data, setData] = useState<Category[] | null>(initial ?? null)
  const [isLoading, setIsLoading] = useState(!initial)
  const [error, setError] = useState<string | null>(null)
  const hasData = useRef(Boolean(initial))

  const load = useCallback(async () => {
    if (!hasData.current) setIsLoading(true)
    setError(null)
    try {
      const res = await storeApi.listCategories()
      setData(res)
      hasData.current = true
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
