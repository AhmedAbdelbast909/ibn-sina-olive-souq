"use client"

import { useEffect, useState } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { PageShell } from "@/components/layout/page-shell"
import { OrderDetailsCard } from "@/components/order-details-card"
import { storeApi, type Order } from "@/lib/api"
import { digitsOnly, isTrackablePhone } from "@/lib/phone"
import { readLastOrder, saveLastOrder } from "@/lib/visitor-memory"

export default function TrackPage(): React.ReactElement {
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [order, setOrder] = useState<Order | null>(null)
  const [orderNumber, setOrderNumber] = useState("")
  const [orderPhone, setOrderPhone] = useState("")

  useEffect(() => {
    const last = readLastOrder()
    const sessionNumber = sessionStorage.getItem("av_order_number")
    const sessionPhone = sessionStorage.getItem("av_order_phone")
    setOrderNumber(last?.number || sessionNumber || "")
    setOrderPhone(last?.phone || sessionPhone || "")
  }, [])

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const nextNumber = String(data.get("order_number") || orderNumber).trim()
    const normalized = digitsOnly(String(data.get("order_phone") || orderPhone))
    setOrder(null)
    if (!nextNumber || !isTrackablePhone(normalized)) {
      setError("اكتب رقم الطلب ورقم الموبايل اللي طلبت بيه")
      return
    }
    setError(null)
    setLoading(true)
    try {
      const found = await storeApi.getOrder(nextNumber, normalized)
      sessionStorage.setItem("av_order_phone", normalized)
      sessionStorage.setItem("av_order_number", nextNumber)
      saveLastOrder({ number: nextNumber, phone: normalized })
      setOrder(found)
    } catch (err) {
      setError(err instanceof Error ? err.message : "مفيش طلب مطابق لرقم الطلب والموبايل دول")
    } finally {
      setLoading(false)
    }
  }

  return (
    <PageShell className="max-w-md">
      <h1 className="text-2xl font-bold">تتبع طلبك</h1>
      <p className="mt-2 mb-5 text-sm text-stone-600">اكتب رقم الطلب ورقم الموبايل اللي طلبت بيه.</p>
      <Card>
        <form onSubmit={submit} className="space-y-4">
          <Input
            id="order_number"
            name="order_number"
            label="رقم الطلب"
            autoComplete="off"
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
          />
          <Input
            id="order_phone"
            name="order_phone"
            label="رقم الموبايل"
            type="tel"
            autoComplete="tel"
            value={orderPhone}
            onChange={(e) => setOrderPhone(e.target.value)}
          />
          {error && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" variant="primary" className="w-full py-3" disabled={loading}>
            {loading ? "جاري عرض الطلب..." : "عرض الطلب"}
          </Button>
        </form>
      </Card>
      {order && (
        <div className="mt-5">
          <OrderDetailsCard order={order} />
        </div>
      )}
    </PageShell>
  )
}
