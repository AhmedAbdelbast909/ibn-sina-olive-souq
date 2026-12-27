const CHECKOUT_KEY = "av_checkout_details"
const LAST_ORDER_KEY = "av_last_order"

export type CheckoutMemory = {
  customer_name: string
  customer_phone: string
  governorate: string
  city: string
  customer_address: string
}

export type LastOrderMemory = {
  number: string
  phone: string
}

function readJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function readCheckoutMemory(): CheckoutMemory | null {
  return readJson<CheckoutMemory>(CHECKOUT_KEY)
}

export function saveCheckoutMemory(value: CheckoutMemory): void {
  if (typeof window === "undefined") return
  window.localStorage.setItem(CHECKOUT_KEY, JSON.stringify(value))
}

export function readLastOrder(): LastOrderMemory | null {
  return readJson<LastOrderMemory>(LAST_ORDER_KEY)
}

export function saveLastOrder(value: LastOrderMemory): void {
  if (typeof window === "undefined") return
  window.localStorage.setItem(LAST_ORDER_KEY, JSON.stringify(value))
}
