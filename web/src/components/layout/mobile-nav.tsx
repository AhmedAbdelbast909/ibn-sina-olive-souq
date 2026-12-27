"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Home, LayoutGrid, Package, ShoppingCart, Search } from "lucide-react"
import { useCartHydrated, useCartStore } from "@/lib/cart"

const items = [
  { href: "/", label: "الرئيسية", icon: Home },
  { href: "/categories", label: "الأقسام", icon: LayoutGrid },
  { href: "/products", label: "المنتجات", icon: Package },
  { href: "/cart", label: "السلة", icon: ShoppingCart },
  { href: "/track", label: "تتبع", icon: Search },
]

export function MobileNav(): React.ReactElement {
  const pathname = usePathname()
  const hydrated = useCartHydrated()
  const count = useCartStore((state) => state.itemCount())

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className="grid grid-cols-5">
        {items.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href || pathname.startsWith(`${item.href}/`)
          const Icon = item.icon
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  active ? "text-teal-800" : "text-stone-500"
                }`}
              >
                <Icon className="size-5" />
                <span>{item.label}</span>
                {item.href === "/cart" && hydrated && count > 0 && (
                  <span className="absolute top-1 start-1/2 ms-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                    {count}
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
