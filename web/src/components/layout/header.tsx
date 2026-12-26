"use client"

import React, { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { useCartStore } from "@/lib/cart"
import { useSettings } from "@/hooks/use-settings"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ShoppingCart, Menu, Store, X, Search } from "lucide-react"

export function Header(): React.ReactElement {
  const { itemCount } = useCartStore()
  const { data: settings } = useSettings()
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [mounted, setMounted] = useState(false)
  const [search, setSearch] = useState("")

  useEffect(() => {
    setMounted(true)
  }, [])

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (!search.trim()) return
    router.push(`/products?search=${encodeURIComponent(search.trim())}`)
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80">
      <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-6">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setOpen((o) => !o)}
          aria-label="القائمة"
          className="rounded-full size-9 md:hidden"
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </Button>

        <Link
          href="/"
          className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-600 text-white">
            <Store className="size-5" />
          </div>
          <span>{settings?.name || "AutoVerse"}</span>
        </Link>

        <div className="flex items-center gap-3">
          <form onSubmit={submitSearch} className="relative hidden md:block w-[260px]">
            <Search className="absolute inset-y-0 start-3 h-full size-5 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث عن منتجات..."
              className="block w-full rounded-lg border border-slate-300 bg-white ps-10 pe-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-none"
            />
          </form>
          <Link
            href="/cart"
            className="relative inline-flex size-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            aria-label="السلة"
          >
            <ShoppingCart className="size-5" />
            {mounted && itemCount() > 0 && (
              <span className="absolute -start-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white text-[10px] font-bold shadow">
                {itemCount()}
              </span>
            )}
          </Link>
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex flex-col" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <div className="relative w-full max-w-md bg-white border-l border-slate-200 shadow-2xl p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-lg font-bold">القائمة</span>
              <Button variant="ghost" size="sm" onClick={() => setOpen(false)} aria-label="إغلاق">
                <X className="size-5" />
              </Button>
            </div>
            <form onSubmit={submitSearch}>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث عن منتج..."
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
              />
            </form>
            <nav className="flex flex-col gap-2">
              <Link href="/" className="block ps-3 pe-3 py-2.5 rounded-lg hover:bg-slate-50 text-slate-700">
                الرئيسية
              </Link>
              <Link href="/categories" className="block ps-3 pe-3 py-2.5 rounded-lg hover:bg-slate-50 text-slate-700">
                الأقسام
              </Link>
              <Link href="/products" className="block ps-3 pe-3 py-2.5 rounded-lg hover:bg-slate-50 text-slate-700">
                المنتجات
              </Link>
              <Link href="/track" className="block ps-3 pe-3 py-2.5 rounded-lg hover:bg-slate-50 text-slate-700">
                تتبع طلب
              </Link>
              <Link href="/cart" className="block ps-3 pe-3 py-2.5 rounded-lg hover:bg-slate-50 text-slate-700">
                سلة التسوق
              </Link>
            </nav>
          </div>
        </div>
      )}
    </header>
  )
}
