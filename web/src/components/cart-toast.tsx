"use client"

import { createContext, useCallback, useContext, useMemo, useState } from "react"
import Link from "next/link"

type ToastState = {
  message: string
} | null

const CartToastContext = createContext<{
  showAdded: (productName: string) => void
} | null>(null)

export function CartToastProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [toast, setToast] = useState<ToastState>(null)

  const showAdded = useCallback((productName: string) => {
    setToast({ message: `${productName} اتضاف للسلة` })
    window.setTimeout(() => setToast(null), 2800)
  }, [])

  const value = useMemo(() => ({ showAdded }), [showAdded])

  return (
    <CartToastContext.Provider value={value}>
      {children}
      {toast && (
        <div className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md rounded-2xl border border-teal-200 bg-white p-3 shadow-lg md:bottom-6">
          <p className="text-sm font-semibold text-stone-900">{toast.message}</p>
          <div className="mt-2 flex gap-2">
            <Link href="/cart" className="rounded-xl bg-teal-800 px-3 py-2 text-sm font-semibold text-white">
              عرض السلة
            </Link>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm font-semibold text-stone-700"
            >
              كمّل تسوق
            </button>
          </div>
        </div>
      )}
    </CartToastContext.Provider>
  )
}

export function useCartToast(): { showAdded: (productName: string) => void } {
  const ctx = useContext(CartToastContext)
  return ctx ?? { showAdded: () => undefined }
}
