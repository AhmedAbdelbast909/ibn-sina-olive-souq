import { type ClassValue, clsx as clsxFn } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsxFn(inputs))
}

function resolveApiUrl(): string {
  if (typeof window !== "undefined") {
    return window.location.origin
  }
  if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL
  }
  return "http://localhost:3000"
}

const API_URL = resolveApiUrl()

export function apiUrl(path: string): string {
  const base = API_URL.replace(/\/+$/, "")
  const p = path.startsWith("/") ? path : `/${path}`
  return `${base}/api/store${p}`
}

export function imageUrl(src?: string | null, width?: number): string {
  if (!src) return ""
  const base = API_URL.replace(/\/+$/, "")
  const url = src.startsWith("http") ? src : `${base}${src}`
  if (width) return `${url}?w=${width}`
  return url
}

export function imageLoader({
  src,
  width,
  quality,
}: {
  src: string
  width: number
  quality?: number
}): string {
  return imageUrl(src, width)
}

export type Product = {
  id: number
  category_id: number | null
  name: string
  slug: string
  description: string | null
  base_price_cents: number
  is_active: boolean
  created_at: string
  images: Array<{ id: number; url: string; alt_text: string | null; sort_order: number }>
  variants: Array<{
    id: number
    sku: string | null
    name: string
    price_adjust_cents: number
    stock: number
  }>
}

export type Category = { id: number; name: string; slug: string }

export type Settings = {
  name: string
  whatsapp?: string | null
  phone?: string | null
  shipping_fee_cents: number
  free_shipping_threshold_cents: number
  low_stock_threshold: number
  store_open?: boolean
}

export type ShippingQuote = {
  governorate: string
  fee_cents: number
  free: boolean
  eta_days: string
}

export type GovernorateOption = {
  name: string
  country?: string
  drop_off_available: boolean
}

export type OrderItem = {
  product_id: number | null
  variant_id: number | null
  product_name: string
  variant_name: string | null
  unit_price_cents: number
  quantity: number
  total_cents: number
}

export type Order = {
  id: number
  number: string
  customer_name: string
  customer_phone: string
  customer_address: string | null
  notes: string | null
  status: string
  subtotal_cents: number
  shipping_cents: number
  total_cents: number
  paid: boolean
  paid_at: string | null
  created_at: string
  discount_cents?: number
  coupon_code?: string | null
  governorate?: string | null
  city?: string | null
  shipping_provider?: string | null
  tracking_number?: string | null
  shipment_status?: string | null
  items: OrderItem[]
}

export type CartItem = {
  variant_id: number
  product_id: number | null
  product_name: string
  variant_name: string | null
  unit_price_cents: number
  quantity: number
}

async function fetchJson(path: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(apiUrl(path), {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error || `request failed (${res.status})`)
  }
  return res.json()
}

export const storeApi = {
  listProducts: (params?: { search?: string; category?: string; page?: number; perPage?: number }) => {
    const qs = new URLSearchParams()
    if (params?.search) qs.set("search", params.search)
    if (params?.category) qs.set("category", params.category)
    if (params?.page) qs.set("page", String(params.page))
    if (params?.perPage) qs.set("perPage", String(params.perPage))
    return fetchJson(`/products?${qs.toString()}`) as Promise<{
      data: Product[]
      total: number
    }>
  },
  getProduct: (slug: string) => fetchJson(`/products/${encodeURIComponent(slug)}`) as Promise<Product>,
  listCategories: () => fetchJson(`/categories`) as Promise<Category[]>,
  getSettings: () => fetchJson(`/settings`) as Promise<Settings>,
  placeOrder: (body: {
    customer_name: string
    customer_phone: string
    customer_address?: string | null
    governorate: string
    city: string
    notes?: string | null
    coupon_code?: string | null
    items: Array<{ variant_id: number; quantity: number }>
    idempotencyKey: string
  }) =>
    fetchJson(`/orders`, {
      method: "POST",
      body: JSON.stringify({
        customer_name: body.customer_name,
        customer_phone: body.customer_phone,
        customer_address: body.customer_address ?? null,
        governorate: body.governorate,
        city: body.city,
        notes: body.notes ?? null,
        coupon_code: body.coupon_code ?? null,
        items: body.items,
      }),
      headers: { "Idempotency-Key": body.idempotencyKey },
    }) as Promise<Order>,
  getOrder: (number: string, phone: string) =>
    fetchJson(`/orders/${encodeURIComponent(number)}?phone=${encodeURIComponent(phone)}`) as Promise<Order>,
  listGovernorates: () =>
    fetchJson(`/shipping/governorates`) as Promise<{ data: GovernorateOption[] }>,
  quoteShipping: (governorate: string, subtotalCents: number) =>
    fetchJson(
      `/shipping/quote?governorate=${encodeURIComponent(governorate)}&subtotal_cents=${encodeURIComponent(String(subtotalCents))}`,
    ) as Promise<ShippingQuote>,
  quoteCoupon: (code: string, subtotalCents: number) =>
    fetchJson(`/coupons/quote`, {
      method: "POST",
      body: JSON.stringify({ code, subtotal_cents: subtotalCents }),
    }) as Promise<{ code: string; discount_cents: number }>,
}

const CHECKOUT_ERRORS: Record<string, string> = {
  phone_invalid: "أدخل رقم موبايل مصري صالح",
  customer_name_invalid: "اكتب الاسم بالكامل",
  address_too_short: "العنوان لازم يكون أوضح من كده",
  phone_blocked: "الرقم ده مش متاح للطلب حالياً",
  too_many_orders: "وصلت للحد اليومي من الطلبات",
  open_orders_limit: "عندك طلبات مفتوحة بالفعل",
  coupon_invalid: "كود الخصم غير صحيح",
  coupon_expired: "كود الخصم منتهي",
  coupon_exhausted: "كود الخصم خلص",
  coupon_min_subtotal: "الطلب أقل من الحد الأدنى للكوبون",
  coupon_code_required: "اكتب كود الخصم",
  insufficient_stock: "الكمية المطلوبة مش متاحة",
  store_closed: "المتجر مقفول حالياً",
}

export function checkoutErrorMessage(error: string): string {
  return CHECKOUT_ERRORS[error] || error
}

export function formatPrice(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100)
}

export function formatPriceWithSymbol(cents: number): string {
  return `${formatPrice(cents)} ج.م`
}

export function parseEGP(amount: string): number {
  return Math.round(Number(amount) * 100)
}
