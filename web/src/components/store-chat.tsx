"use client"

import { useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { MessageCircle, Send, X } from "lucide-react"
import { storeApi } from "@/lib/api"
import { useSettings } from "@/hooks/use-settings"

type ChatMessage = { role: "user" | "agent"; text: string }

function sessionId(): string {
  const key = "av_chat_session"
  const existing = sessionStorage.getItem(key)
  if (existing) return existing
  const next = crypto.randomUUID()
  sessionStorage.setItem(key, next)
  return next
}

export function StoreChat(): React.ReactElement {
  const router = useRouter()
  const pathname = usePathname()
  const { data: settings } = useSettings()
  const storeName = settings?.name?.trim() || "المتجر"
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "agent", text: "أهلاً بيك. اسأل عن أي منتج، وأنا أفتحلك صفحته ورا الشات." },
  ])

  useEffect(() => {
    setMessages((current) => {
      if (current.length !== 1 || current[0]?.role !== "agent") return current
      return [{ role: "agent", text: `أهلاً بيك في ${storeName}. اسأل عن أي منتج، وأنا أفتحلك صفحته ورا الشات.` }]
    })
  }, [storeName])
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, open])

  const send = async () => {
    const message = text.trim()
    if (!message || busy) return
    setText("")
    setMessages((current) => [...current, { role: "user", text: message }])
    setBusy(true)
    try {
      const result = await storeApi.chat({
        message,
        session_id: sessionId(),
        page: pathname,
      })
      setMessages((current) => [...current, { role: "agent", text: result.reply }])
      const action = result.actions[0]
      if (action?.type === "open_product") router.push(`/product/${action.slug}`)
      if (action?.type === "open_path") router.push(action.path)
    } catch (err) {
      setMessages((current) => [
        ...current,
        { role: "agent", text: err instanceof Error ? err.message : "معرفتش أرد دلوقتي. جرّب تاني." },
      ])
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-24 end-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-teal-800 text-white shadow-xl md:bottom-6"
        aria-label="افتح شات المتجر"
      >
        <MessageCircle className="size-6" />
      </button>

      {open && (
        <section className="fixed inset-x-3 bottom-24 z-50 mx-auto flex h-[min(70vh,560px)] max-w-md flex-col overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl md:inset-x-auto md:end-6 md:bottom-24">
          <header className="flex items-center justify-between bg-teal-900 px-4 py-3 text-white">
            <div>
              <p className="text-sm font-bold">مساعد المتجر</p>
              <p className="text-xs text-teal-100">اسأل، وأنا أفتحلك الصفحة ورا الشات</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="اقفل الشات" className="rounded-full p-1 hover:bg-white/10">
              <X className="size-5" />
            </button>
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto bg-stone-50 px-3 py-3">
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-6 ${
                  message.role === "user" ? "ms-auto bg-teal-800 text-white" : "bg-white text-stone-800 shadow-sm"
                }`}
              >
                {message.text}
              </div>
            ))}
            <div ref={endRef} />
          </div>
          <form
            className="flex items-center gap-2 border-t border-stone-200 bg-white p-3"
            onSubmit={(event) => {
              event.preventDefault()
              void send()
            }}
          >
            <input
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="اسأل عن منتج أو الشحن"
              aria-label="رسالة الشات"
              className="min-w-0 flex-1 rounded-2xl border border-stone-200 px-3 py-2.5 text-sm outline-none focus:border-teal-700"
            />
            <button
              type="submit"
              disabled={busy || !text.trim()}
              className="flex size-11 items-center justify-center rounded-2xl bg-teal-800 text-white disabled:bg-stone-300"
              aria-label="إرسال"
            >
              <Send className="size-4" />
            </button>
          </form>
        </section>
      )}
    </>
  )
}
