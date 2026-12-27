"use client"

import { useEffect, useState } from "react"
import { useCartCatalogSync, useCartStore } from "@/lib/cart"
import { useSettings } from "@/hooks/use-settings"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { ShoppingCart, Menu, Store, X, Search } from "lucide-react"

const links = [
  { href: "/", label: "الرئيسية" },
  { href: "/categories", label: "الأقسام" },
  { href: "/products", label: "المنتجات" },
  { href: "/track", label: "تتبع طلب" },
]

export function Header(): React.ReactElement {
  const { itemCount } = useCartStore()
  const { data: settings } = useSettings()
  useCartCatalogSync()
  const router = useRouter()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [search, setSearch] = useState("")

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  useEffect(() => {
    const next = search.trim()
    if (!next) return
    const handle = window.setTimeout(() => {
      router.push(`/products?search=${encodeURIComponent(next)}`)
      setOpen(false)
    }, 350)
    return () => window.clearTimeout(handle)
  }, [search, router])

  const goSearch = (raw: string) => {
    const next = raw.trim()
    if (!next) return
    setSearch(next)
    router.push(`/products?search=${encodeURIComponent(next)}`)
    setOpen(false)
  }

  const submitSearch = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const value = String(new FormData(e.currentTarget).get("search") || search)
    goSearch(value)
  }

  const searchOnEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return
    e.preventDefault()
    goSearch(e.currentTarget.value)
  }

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-label="القائمة"
          className="inline-flex size-10 items-center justify-center rounded-full text-stone-700 md:hidden"
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>

        <Link href="/" className="mx-auto flex min-w-0 items-center gap-2 font-bold text-stone-900 md:mx-0">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-teal-800 text-white">
            <Store className="size-5" />
          </span>
          <span className="truncate text-base">{settings?.name || "المتجر"}</span>
        </Link>

        <nav className="ms-4 hidden items-center gap-4 text-sm font-medium text-stone-600 md:flex">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className="hover:text-teal-800">
              {link.label}
            </Link>
          ))}
        </nav>

        <form action="/products" method="get" onSubmit={submitSearch} className="relative ms-auto hidden w-[280px] md:flex md:items-center md:gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-stone-400" />
            <input
              type="search"
              name="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onInput={(e) => setSearch(e.currentTarget.value)}
              onKeyDown={searchOnEnter}
              placeholder="ابحث عن منتج"
              aria-label="بحث المتجر من الكمبيوتر"
              className="block w-full rounded-xl border border-stone-300 bg-white py-2 ps-9 pe-3 text-sm outline-none focus:border-teal-800"
            />
          </div>
          <button type="submit" aria-label="تنفيذ بحث المتجر من الكمبيوتر" className="rounded-xl bg-teal-800 px-3 py-2 text-sm font-semibold text-white">
            بحث
          </button>
        </form>

        <Link
          href="/cart"
          className="relative ms-auto hidden size-10 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-700 md:inline-flex"
          aria-label="السلة"
        >
          <ShoppingCart className="size-5" />
          {mounted && itemCount() > 0 && (
            <span className="absolute -top-1 start-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
              {itemCount()}
            </span>
          )}
        </Link>
      </div>

      <form action="/products" method="get" onSubmit={submitSearch} className="flex items-center gap-2 border-t border-stone-100 px-4 py-2 md:hidden">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5">
          <Search className="size-4 shrink-0 text-stone-400" />
          <input
            type="search"
            name="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onInput={(e) => setSearch(e.currentTarget.value)}
            onKeyDown={searchOnEnter}
            placeholder="ابحث عن منتج"
            aria-label="بحث المتجر من الموبايل"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </label>
        <button type="submit" aria-label="تنفيذ بحث المتجر من الموبايل" className="rounded-xl bg-teal-800 px-3 py-2.5 text-sm font-semibold text-white">
          بحث
        </button>
      </form>

      {open && (
        <div className="border-t border-stone-100 bg-white px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-xl px-3 py-3 text-sm font-medium text-stone-700 hover:bg-stone-50"
              >
                {link.label}
              </Link>
            ))}
            <Link href="/cart" className="rounded-xl px-3 py-3 text-sm font-medium text-stone-700 hover:bg-stone-50">
              سلة التسوق
            </Link>
          </nav>
        </div>
      )}
    </header>
  )
}
