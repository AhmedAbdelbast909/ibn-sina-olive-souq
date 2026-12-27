import { imageUrl } from "@/lib/api"

type ProductImageProps = {
  src?: string | null
  alt: string
  className?: string
}

export function ProductImage({ src, alt, className }: ProductImageProps): React.ReactElement {
  const usable = src && !src.endsWith("/uploads/placeholder.png") && src !== "/uploads/placeholder.png"
  if (!usable) {
    return (
      <div className={`flex items-center justify-center bg-stone-100 text-stone-400 ${className ?? ""}`}>
        <span className="text-xs">صورة المنتج</span>
      </div>
    )
  }
  return (
    // Product files are served by the store API or the storefront public folder.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={imageUrl(src)} alt={alt} className={className} />
  )
}
