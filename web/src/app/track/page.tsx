"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"

export default function TrackPage(): React.ReactElement {
  const router = useRouter()
  const [number, setNumber] = useState("")
  const [phone, setPhone] = useState("")
  const [error, setError] = useState<string | null>(null)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!number.trim() || !/^01[0125][0-9]{8}$/.test(phone.trim())) {
      setError("اكتب رقم الطلب ورقم موبايل مصري صحيح")
      return
    }
    sessionStorage.setItem("av_order_phone", phone.trim())
    router.push(`/order/${encodeURIComponent(number.trim())}?phone=${encodeURIComponent(phone.trim())}`)
  }

  return (
    <div className="py-10">
      <div className="mx-auto max-w-md px-4">
        <h1 className="mb-2 text-2xl font-bold text-slate-900">تتبع طلبك</h1>
        <p className="mb-6 text-slate-600">اكتب رقم الطلب ورقم الموبايل اللي طلبت بيه.</p>
        <Card>
          <form onSubmit={submit} className="space-y-4">
            <Input
              id="order_number"
              label="رقم الطلب"
              value={number}
              onChange={(e) => setNumber(e.target.value)}
            />
            <Input
              id="order_phone"
              label="رقم الموبايل"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <Button type="submit" variant="primary" className="w-full py-3">
              عرض الطلب
            </Button>
          </form>
        </Card>
      </div>
    </div>
  )
}
