import "./globals.css"
import type { Metadata } from "next"
import { Cairo } from "next/font/google"
import { Header } from "@/components/layout/header"
import { Footer } from "@/components/layout/footer"
import { WhatsAppFloat } from "@/components/layout/whatsapp-float"
import { MobileNav } from "@/components/layout/mobile-nav"
import { CartToastProvider } from "@/components/cart-toast"
import { StoreChat } from "@/components/store-chat"
import { getStoreSettings } from "@/lib/server-store"

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "600", "700"],
  display: "swap",
})

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getStoreSettings().catch(() => null)
  const name = settings?.name?.trim() || "المتجر"
  return {
    title: name,
    description: `${name} لزيت الزيتون والمنتجات الطبيعية.`,
  }
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}): React.ReactElement {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <link rel="icon" href="/products/olive-mark.svg" type="image/svg+xml" />
      </head>
      <body className={`${cairo.className} min-h-screen bg-[#f4f6f5] text-stone-900 antialiased`}>
        <CartToastProvider>
          <Header />
          <main className="min-h-[70vh] pb-52 md:pb-0">{children}</main>
          <Footer />
          <WhatsAppFloat />
          <MobileNav />
          <StoreChat />
        </CartToastProvider>
      </body>
    </html>
  )
}
