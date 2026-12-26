import "./globals.css"
import type { Metadata } from "next"
import { Header } from "@/components/layout/header"
import { Footer } from "@/components/layout/footer"
import { WhatsAppFloat } from "@/components/layout/whatsapp-float"

export const metadata: Metadata = {
  title: "AutoVerse Store | الدفع عند الاستلام",
  description: "متجر AutoVerse للأجهزة والهواتف والإكسسوارات. الدفع عند الاستلام.",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}): React.ReactElement {
  return (
    <html lang="ar" dir="rtl" className="font-arabic">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.ico" />
      </head>
      <body className="antialiased min-h-screen bg-slate-50 text-slate-900">
        <Header />
        <main className="min-h-[70vh]">{children}</main>
        <Footer />
        <WhatsAppFloat />
      </body>
    </html>
  )
}
