import { useEffect, useState } from "react"
import { create } from "zustand"
import { persist } from "zustand/middleware"
import type { CartItem } from "@/lib/api"

type CartState = {
  items: CartItem[]
  add: (item: CartItem) => void
  remove: (variantId: number) => void
  setQuantity: (variantId: number, quantity: number) => void
  clear: () => void
  itemCount: () => number
  subtotal: () => number
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      add: (item) => {
        const existing = get().items.find((i) => i.variant_id === item.variant_id)
        if (existing) {
          set({
            items: get().items.map((i) =>
              i.variant_id === item.variant_id
                ? { ...i, quantity: i.quantity + item.quantity }
                : i,
            ),
          })
        } else {
          set({ items: [...get().items, item] })
        }
      },
      remove: (variantId) =>
        set({ items: get().items.filter((i) => i.variant_id !== variantId) }),
      setQuantity: (variantId, quantity) => {
        if (quantity < 1) {
          get().remove(variantId)
          return
        }
        set({
          items: get().items.map((i) =>
            i.variant_id === variantId ? { ...i, quantity } : i,
          ),
        })
      },
      clear: () => set({ items: [] }),
      itemCount: () => get().items.reduce((s, i) => s + i.quantity, 0),
      subtotal: () =>
        get().items.reduce((s, i) => s + i.unit_price_cents * i.quantity, 0),
    }),
    { name: "autoverse-cart" },
  ),
)

export function useCartHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    const unsub = useCartStore.persist.onFinishHydration(() => setHydrated(true))
    setHydrated(useCartStore.persist.hasHydrated())
    return unsub
  }, [])

  return hydrated
}
