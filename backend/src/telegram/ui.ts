export const ORDER_STATUS_AR: Record<string, string> = {
  pending: "قيد الانتظار",
  confirmed: "مؤكد",
  preparing: "تحت التجهيز",
  shipped: "تم الشحن",
  delivered: "تم التسليم",
  cancelled: "ملغي",
};

export function orderStatusAr(status: string): string {
  return ORDER_STATUS_AR[status] || status;
}

export const MANAGER_SHORTCUTS = {
  addProduct: "إضافة منتج",
  products: "المنتجات",
  newOrders: "الطلبات الجديدة",
  stock: "المخزون",
  settings: "إعدادات المتجر",
  menu: "القائمة",
} as const;
