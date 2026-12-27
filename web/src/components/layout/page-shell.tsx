import { cn } from "@/lib/ui"

export function PageShell({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}): React.ReactElement {
  return <div className={cn("mx-auto w-full max-w-5xl px-4 py-5", className)}>{children}</div>
}
