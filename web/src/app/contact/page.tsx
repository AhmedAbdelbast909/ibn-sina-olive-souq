"use client"

import Link from "next/link"
import { PageShell } from "@/components/layout/page-shell"
import { useSettings } from "@/hooks/use-settings"

export default function ContactPage(): React.ReactElement {
  const { data: settings, isLoading } = useSettings()
  const phone = settings?.phone?.trim()
  const whatsapp = settings?.whatsapp?.trim()

  return (
    <PageShell className="max-w-md">
      <h1 className="text-2xl font-bold">تواصل معنا</h1>
      <p className="mt-2 text-sm leading-6 text-stone-600">
        بعد الطلب هنكلمك على رقم الموبايل اللي كتبته لتأكيد العنوان.
      </p>
      <div className="mt-5 space-y-3 rounded-2xl border border-stone-200 bg-white p-4 text-sm">
        {isLoading && <p className="text-stone-500">جاري تحميل بيانات التواصل...</p>}
        {!isLoading && phone && (
          <p>
            الهاتف:{" "}
            <a href={`tel:${phone}`} className="font-medium text-teal-800">
              {phone}
            </a>
          </p>
        )}
        {!isLoading && whatsapp && (
          <p>
            واتساب:{" "}
            <a
              href={`https://wa.me/${whatsapp.replace(/\s/g, "")}`}
              className="font-medium text-teal-800"
              target="_blank"
              rel="noopener noreferrer"
            >
              {whatsapp}
            </a>
          </p>
        )}
        {!isLoading && !phone && !whatsapp && (
          <p className="leading-6 text-stone-600">
            بعد الطلب هنكلمك على رقم الموبايل اللي كتبته. تقدر تتابع حالة الطلب من صفحة التتبع.
          </p>
        )}
        <div className="flex flex-wrap gap-3 pt-1">
          <Link href="/track" className="font-medium text-teal-800">
            تتبع طلبك
          </Link>
        </div>
      </div>
    </PageShell>
  )
}
