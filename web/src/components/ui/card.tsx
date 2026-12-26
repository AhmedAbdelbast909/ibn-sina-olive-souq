"use client"

import { cn } from "@/lib/ui"

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padded?: boolean
}

export function Card({
  className,
  padded = true,
  children,
  ...props
}: CardProps): React.ReactElement {
  return (
    <div
      {...props}
      className={cn(
        "rounded-xl border border-slate-200 bg-white shadow-sm",
        padded ? "p-5" : "p-0",
        className,
      )}
    >
      {children}
    </div>
  )
}
