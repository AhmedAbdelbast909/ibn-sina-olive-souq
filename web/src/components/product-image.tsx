import { imageUrl } from "@/lib/api"

type ProductImageProps = {
  src?: string | null
  alt: string
  className?: string
}

export function ProductImage({ src, alt, className }: ProductImageProps): React.ReactElement {
  if (!src) {
    return <div className={className} />
  }
  return (
    // Product files are served by the store API, not the Next.js host.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={imageUrl(src)} alt={alt} className={className} />
  )
}
