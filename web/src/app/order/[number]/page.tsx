"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import { storeApi, type Order } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { LoadingSpinner, ErrorState } from "@/components/empty-state"
import { PageShell } from "@/components/layout/page-shell"
import { OrderDetailsCard } from "@/components/order-details-card"

function OrderDetails(): React.ReactElement {
  const { number } = useParams()
  const router = useRouter()
  const [order, setOrder] = useState<Order | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const phone = sessionStorage.getItem("av_order_phone")
    if (!number || !phone) {
      setError("رقم الطلب أو رقم الموبايل غير متوفر")
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    storeApi
      .getOrder(String(number), phone)
      .then((res) => {
        setOrder(res)
        setIsLoading(false)
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "تعذّر جلب بيانات الطلب")
        setIsLoading(false)
      })
  }, [number])

  if (isLoading) {
    return (
      <PageShell className="py-16">
        <LoadingSpinner className="mx-auto" />
      </PageShell>
    )
  }
  if (error || !order) {
    return (
      <PageShell>
        <ErrorState message={error || "الطلب غير موجود"} onRetry={() => router.replace("/track")} />
      </PageShell>
    )
  }

  return (
    <PageShell className="max-w-2xl">
      <Link href="/track" className="text-sm font-medium text-teal-800">
        تتبع طلب تاني
      </Link>
      <div className="mt-4">
        <OrderDetailsCard order={order} />
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Button variant="outline" onClick={() => router.replace("/products")} className="w-full">
          كمّل تسوق
        </Button>
        <Button variant="secondary" onClick={() => window.print()} className="w-full">
          طباعة الطلب
        </Button>
      </div>
    </PageShell>
  )
}

export default function OrderPage(): React.ReactElement {
  return <OrderDetails />
}
