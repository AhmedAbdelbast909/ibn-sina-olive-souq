"use client"

import { cn } from "@/lib/ui"

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
}

export function Input({
  className,
  label,
  error,
  id,
  ...props
}: InputProps): React.ReactElement {
  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={id}
          className="block text-sm font-medium text-slate-700 mb-1 ps-1"
        >
          {label}
        </label>
      )}
      <input
        id={id}
        className={cn(
          "block w-full rounded-lg border border-slate-300 bg-white ps-3 pe-3 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-none disabled:bg-slate-100 disabled:cursor-not-allowed text-start",
          error && "border-red-500 focus:border-red-500 focus:ring-red-500",
          className,
        )}
        {...props}
      />
      {error && (
        <p className="mt-1 text-xs text-red-600 ps-1">{error}</p>
      )}
    </div>
  )
}
