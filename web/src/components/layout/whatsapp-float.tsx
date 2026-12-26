"use client"

import { Button } from "@/components/ui/button"
import { useSettings } from "@/hooks/use-settings"
import { MessageCircle } from "lucide-react"

export function WhatsAppFloat(): React.ReactElement | null {
  const { data: settings, isLoading } = useSettings()
  const number = settings?.whatsapp

  if (isLoading || !number) return null

  const clean = number.replace(/\s/g, "")
  const text = encodeURIComponent("أهلاً، أريد الاستفسار عن منتج من متجر AutoVerse")
  const href = `https://wa.me/${clean}?text=${text}`

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="fixed bottom-4 start-4 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-green-500 text-white shadow-lg hover:bg-green-600 transition-all active:scale-95"
      aria-label="تواصل معنا عبر واتساب"
    >
      <MessageCircle className="size-6" />
    </a>
  )
}
