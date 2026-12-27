"use client"

import Link from "next/link"
import { useSettings } from "@/hooks/use-settings"

export function Footer(): React.ReactElement {
  const { data: settings } = useSettings()
  const storeName = settings?.name?.trim() || "المتجر"

  return (
    <footer className="mt-8 border-t border-stone-200 bg-white pb-48 md:pb-0">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-6 text-sm text-stone-600 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="font-semibold text-stone-900">{storeName}</p>
          <p className="mt-1 text-xs text-stone-400">Powered by AutoVerse</p>
        </div>
        <div className="flex flex-wrap gap-4">
          <Link href="/categories" className="hover:text-teal-800">
            الأقسام
          </Link>
          <Link href="/products" className="hover:text-teal-800">
            المنتجات
          </Link>
          <Link href="/track" className="hover:text-teal-800">
            تتبع طلب
          </Link>
          <Link href="/cart" className="hover:text-teal-800">
            السلة
          </Link>
          <Link href="/contact" className="hover:text-teal-800">
            تواصل معنا
          </Link>
        </div>
      </div>
    </footer>
  )
}
