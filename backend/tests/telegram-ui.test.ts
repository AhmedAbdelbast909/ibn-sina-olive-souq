import { describe, expect, it } from "vitest";
import { MANAGER_SHORTCUTS, orderStatusAr } from "../src/telegram/ui.js";

describe("telegram manager labels", () => {
  it("shows Arabic order statuses for the owner", () => {
    expect(orderStatusAr("pending")).toBe("قيد الانتظار");
    expect(orderStatusAr("preparing")).toBe("تحت التجهيز");
    expect(orderStatusAr("shipped")).toBe("تم الشحن");
    expect(orderStatusAr("delivered")).toBe("تم التسليم");
  });

  it("keeps persistent manager shortcut labels in Arabic", () => {
    expect(MANAGER_SHORTCUTS.addProduct).toBe("إضافة منتج");
    expect(MANAGER_SHORTCUTS.products).toBe("المنتجات");
    expect(MANAGER_SHORTCUTS.newOrders).toBe("الطلبات الجديدة");
    expect(MANAGER_SHORTCUTS.stock).toBe("المخزون");
    expect(MANAGER_SHORTCUTS.settings).toBe("إعدادات المتجر");
    expect(MANAGER_SHORTCUTS.menu).toBe("القائمة");
  });
});
