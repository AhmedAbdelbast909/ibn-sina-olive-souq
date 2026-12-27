import { Droplets, Gift, LayoutGrid, Leaf, Sparkles, type LucideIcon } from "lucide-react"

const ICONS: Record<string, LucideIcon> = {
  "olive-oil": Droplets,
  olives: Leaf,
  "natural-care": Sparkles,
  gifts: Gift,
}

export function categoryIcon(slug: string): LucideIcon {
  return ICONS[slug] || LayoutGrid
}
