import Link from "next/link"

export function Footer(): React.ReactElement {
  return (
    <footer className="mt-12 border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-8 text-sm text-slate-600 md:flex-row md:items-center md:justify-between">
        <p>الدفع عند الاستلام فقط. هنأكد الطلب على الموبايل قبل الشحن.</p>
        <div className="flex gap-4">
          <Link href="/products" className="hover:text-amber-700">
            المنتجات
          </Link>
          <Link href="/track" className="hover:text-amber-700">
            تتبع طلب
          </Link>
          <Link href="/cart" className="hover:text-amber-700">
            السلة
          </Link>
        </div>
      </div>
    </footer>
  )
}
