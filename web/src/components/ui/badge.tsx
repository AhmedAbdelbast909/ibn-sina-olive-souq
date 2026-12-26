"use client"

import { cn } from "@/lib/ui"

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "default" | "success" | "warning" | "outline"
}

const variants = {
  default: "bg-slate-100 text-slate-700 border border-slate-200",
  success: "bg-emerald-100 text-emerald-800 border border-emerald-200",
  warning: "bg-amber-100 text-amber-800 border border-amber-200",
  outline: "bg-transparent text-slate-600 border border-slate-300",
}

export function Badge({
  className,
  variant = "default",
  children,
  ...props
}: BadgeProps): React.ReactElement {
  return (
    <span
      {...props}
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
        variants[variant],
        className,
      )}
    >
      {children}
    </span>
  )
}
