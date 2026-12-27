export function digitsOnly(phone: string): string {
  const arabic = phone.replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
  return arabic.replace(/\D/g, "")
}

export function isTrackablePhone(phone: string): boolean {
  const digits = digitsOnly(phone)
  return (
    /^01[0125][0-9]{8}$/.test(digits) ||
    /^05[0-9]{8}$/.test(digits) ||
    /^[569][0-9]{7}$/.test(digits) ||
    /^[3567][0-9]{7}$/.test(digits) ||
    /^[36][0-9]{7}$/.test(digits) ||
    /^[79][0-9]{7}$/.test(digits)
  )
}
