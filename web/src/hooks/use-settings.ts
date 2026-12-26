import { useState, useEffect, useCallback } from "react"
import { storeApi, type Settings } from "@/lib/api"

export function useSettings() {
  const [data, setData] = useState<Settings | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const res = await storeApi.getSettings()
      setData(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذّر تحميل إعدادات المتجر")
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return { data, isLoading, error, reload: load }
}
