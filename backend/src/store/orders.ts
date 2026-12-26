import type { StoreDb } from "../db/client.js";
import { transaction } from "../db/client.js";
import { quoteShipping } from "../shipping/rates.js";
import { consumeCoupon, quoteCoupon, restoreCoupon } from "./coupons.js";
import { assertCheckoutAllowed, normalizePhone } from "./risk.js";

type OrderItem = {
  variant_id: number;
  quantity: number;
};

type PlaceOrderInput = {
  idempotencyKey: string;
  customerName: string;
  customerPhone: string;
  customerAddress?: string | null;
  notes?: string | null;
  items: OrderItem[];
  shippingCents: number;
  governorate?: string | null;
  city?: string | null;
  shippingQuote?: {
    fallbackFeeCents: number;
    freeShippingThresholdCents: number;
  };
  couponCode?: string | null;
  enforceRiskChecks?: boolean;
};

export type OrderSummary = {
  id: number;
  number: string;
  customer_name: string;
  customer_phone: string;
  customer_address: string | null;
  notes: string | null;
  status: string;
  subtotal_cents: number;
  shipping_cents: number;
  total_cents: number;
  paid: boolean;
  paid_at: string | null;
  created_at: string;
  discount_cents: number;
  coupon_code: string | null;
  governorate: string | null;
  city: string | null;
  shipping_provider: string | null;
  tracking_number: string | null;
  shipment_status: string | null;
  items: Array<{
    product_id: number | null;
    variant_id: number | null;
    product_name: string;
    variant_name: string | null;
    unit_price_cents: number;
    quantity: number;
    total_cents: number;
  }>;
};

class InsufficientStockError extends Error {
  constructor(public variantId: number, public requested: number, public available: number) {
    super(`Insufficient stock for variant ${variantId}: requested ${requested}, available ${available}`);
    this.name = "InsufficientStockError";
  }
}

export { InsufficientStockError };

function nowIso(): string {
  return new Date().toISOString();
}

function makeOrderNumber(db: StoreDb): string {
  const today = nowIso().slice(0, 10).replace(/-/g, "");
  const row = db.prepare(
    `SELECT COUNT(*) AS n FROM orders WHERE number LIKE ?`,
  ).get(`AV-${today}-%`) as { n: number };
  const seq = Number(row.n) + 1;
  return `AV-${today}-${String(seq).padStart(4, "0")}`;
}

export function placeOrder(db: StoreDb, input: PlaceOrderInput): OrderSummary {
  const existing = db.prepare(
    `SELECT id FROM orders WHERE idempotency_key = ?`,
  ).get(input.idempotencyKey) as { id: number } | undefined;
  if (existing) {
    const existingOrder = getOrderById(db, existing.id);
    if (!existingOrder) throw new Error("idempotency order not found");
    return existingOrder;
  }

  const phone = input.enforceRiskChecks
    ? assertCheckoutAllowed(db, {
        phone: input.customerPhone,
        address: input.customerAddress,
        customerName: input.customerName,
        governorate: input.governorate,
      })
    : input.customerPhone;

  return transaction(db, () => {
    // Lock and validate stock, compute totals.
    let subtotal = 0;
    const resolved: Array<{
      variantId: number;
      productId: number | null;
      productName: string;
      variantName: string | null;
      unitPriceCents: number;
      quantity: number;
    }> = [];

    for (const item of input.items) {
      const variant = db.prepare(
        `SELECT v.id, v.product_id, v.name, v.stock, v.price_adjust_cents, p.name AS product_name, p.base_price_cents
         FROM product_variants v
         LEFT JOIN products p ON p.id = v.product_id
         WHERE v.id = ?`,
      ).get(item.variant_id) as {
        id: number;
        product_id: number | null;
        name: string | null;
        stock: number;
        price_adjust_cents: number;
        product_name: string | null;
        base_price_cents: number;
      } | undefined;

      if (!variant) {
        throw new Error(`Variant ${item.variant_id} not found`);
      }
      if (!Number.isInteger(item.quantity) || item.quantity < 1) {
        throw new Error(`Invalid quantity for variant ${item.variant_id}`);
      }
      if (variant.stock < item.quantity) {
        throw new InsufficientStockError(variant.id, item.quantity, variant.stock);
      }

      const unitPriceCents = Number(variant.base_price_cents) + Number(variant.price_adjust_cents);
      subtotal += unitPriceCents * item.quantity;
      resolved.push({
        variantId: variant.id,
        productId: variant.product_id,
        productName: variant.product_name ?? "منتج",
        variantName: variant.name,
        unitPriceCents,
        quantity: item.quantity,
      });
    }

    const governorate = input.governorate?.trim() || null;
    const city = input.city?.trim() || null;
    const shippingCents =
      governorate && input.shippingQuote
        ? quoteShipping(
            db,
            governorate,
            subtotal,
            input.shippingQuote.fallbackFeeCents,
            input.shippingQuote.freeShippingThresholdCents,
          ).fee_cents
        : input.shippingCents;
    let discountCents = 0;
    let couponCode: string | null = null;
    if (input.couponCode?.trim()) {
      const quoted = quoteCoupon(db, input.couponCode, subtotal);
      discountCents = quoted.discount_cents;
      couponCode = quoted.coupon.code;
    }
    const total = subtotal - discountCents + shippingCents;
    const number = makeOrderNumber(db);

    const info = db.prepare(
      `INSERT INTO orders (number, customer_name, customer_phone, customer_address, notes, status, subtotal_cents, shipping_cents, total_cents, paid, paid_at, idempotency_key, governorate, city, discount_cents, coupon_code)
       VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, 0, NULL, ?, ?, ?, ?, ?)`,
    ).run(
      number,
      input.customerName,
      phone,
      input.customerAddress ?? null,
      input.notes ?? null,
      subtotal,
      shippingCents,
      total,
      input.idempotencyKey,
      governorate,
      city,
      discountCents,
      couponCode,
    );
    if (couponCode) consumeCoupon(db, couponCode);
    const orderId = Number(info.lastInsertRowid);

    for (const r of resolved) {
      db.prepare(
        `UPDATE product_variants SET stock = stock - ? WHERE id = ? AND stock >= ?`,
      ).run(r.quantity, r.variantId, r.quantity);

      db.prepare(
        `INSERT INTO order_items (order_id, product_id, variant_id, product_name, variant_name, unit_price_cents, quantity, total_cents)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        orderId,
        r.productId,
        r.variantId,
        r.productName,
        r.variantName,
        r.unitPriceCents,
        r.quantity,
        r.unitPriceCents * r.quantity,
      );
    }

    const order = getOrderById(db, orderId);
    if (!order) throw new Error("order was not created");
    return order;
  });
}

export function cancelOrder(db: StoreDb, orderNumber: string): OrderSummary | null {
  const order = getOrderByNumber(db, orderNumber);
  if (!order) return null;
  if (order.status === "cancelled") return order;

  return transaction(db, () => {
    // Restore stock for each item.
    const items = db.prepare(
      `SELECT variant_id, quantity FROM order_items WHERE order_id = ?`,
    ).all(order.id) as { variant_id: number; quantity: number }[];
    for (const item of items) {
      db.prepare(
        `UPDATE product_variants SET stock = stock + ? WHERE id = ?`,
      ).run(item.quantity, item.variant_id);
    }

    db.prepare(`UPDATE orders SET status = 'cancelled' WHERE id = ?`).run(order.id);
    if (order.coupon_code) restoreCoupon(db, order.coupon_code);
    return getOrderById(db, order.id);
  });
}

export function getOrderByNumber(
  db: StoreDb,
  number: string,
  phone?: string | null,
): OrderSummary | null {
  if (phone != null) {
    const lookupPhone = normalizePhone(phone);
    if (!lookupPhone) return null;
    const row =
      db.prepare(`SELECT * FROM orders WHERE number = ? AND customer_phone = ?`).get(number, lookupPhone) ??
      db.prepare(`SELECT * FROM orders WHERE number = ? AND customer_phone = ?`).get(number, phone);
    if (!row) return null;
    return mapOrderRow(db, row);
  }
  const row = db.prepare(`SELECT * FROM orders WHERE number = ?`).get(number);
  if (!row) return null;
  return mapOrderRow(db, row);
}

export function getOrderById(db: StoreDb, id: number): OrderSummary | null {
  const row = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(id);
  if (!row) return null;
  return mapOrderRow(db, row as Record<string, unknown>);
}

export function searchOrders(db: StoreDb, query: string): OrderSummary[] {
  const q = query.trim();
  if (!q) return [];
  const rows = db
    .prepare(
      `SELECT * FROM orders
       WHERE number = ? OR customer_phone = ? OR customer_phone LIKE ? OR customer_name LIKE ?
       ORDER BY id DESC LIMIT 10`,
    )
    .all(q, q.replace(/\D/g, "") || q, `%${q.replace(/\D/g, "") || q}%`, `%${q}%`) as Record<string, unknown>[];
  return rows.map((row) => mapOrderRow(db, row));
}

export function listOrders(
  db: StoreDb,
  args: { status?: string; page?: number; perPage?: number } = {},
): { data: OrderSummary[]; total: number } {
  const page = args.page && args.page > 0 ? args.page : 1;
  const perPage = Math.min(args.perPage && args.perPage > 0 ? args.perPage : 20, 50);
  const status = args.status?.trim();
  const totalRow = status
    ? (db.prepare(`SELECT COUNT(*) AS n FROM orders WHERE status = ?`).get(status) as { n: number })
    : (db.prepare(`SELECT COUNT(*) AS n FROM orders`).get() as { n: number });
  const rows = status
    ? (db.prepare(`SELECT * FROM orders WHERE status = ? ORDER BY id DESC LIMIT ? OFFSET ?`).all(
        status,
        perPage,
        (page - 1) * perPage,
      ) as Record<string, unknown>[])
    : (db.prepare(`SELECT * FROM orders ORDER BY id DESC LIMIT ? OFFSET ?`).all(
        perPage,
        (page - 1) * perPage,
      ) as Record<string, unknown>[]);
  return {
    total: Number(totalRow.n),
    data: rows.map((row) => mapOrderRow(db, row)),
  };
}

export function prepareOrder(db: StoreDb, orderNumber: string): OrderSummary | null {
  const order = getOrderByNumber(db, orderNumber);
  if (!order) return null;
  if (order.status === "cancelled") throw new Error("order_cancelled");
  if (order.status === "pending") confirmOrder(db, orderNumber);
  if (["confirmed", "preparing"].includes(getOrderByNumber(db, orderNumber)?.status ?? "")) {
    db.prepare(`UPDATE orders SET status = 'preparing' WHERE id = ? AND status IN ('confirmed', 'preparing')`).run(
      order.id,
    );
  }
  return getOrderById(db, order.id);
}

export function collectPayment(db: StoreDb, orderNumber: string): OrderSummary | null {
  const order = getOrderByNumber(db, orderNumber);
  if (!order) return null;
  if (order.status !== "delivered") throw new Error("collect_requires_delivery");
  if (order.paid) return order;
  db.prepare(`UPDATE orders SET paid = 1, paid_at = ? WHERE id = ? AND paid = 0`).run(
    new Date().toISOString(),
    order.id,
  );
  return getOrderById(db, order.id);
}

export function confirmOrder(db: StoreDb, orderNumber: string): OrderSummary | null {
  const order = getOrderByNumber(db, orderNumber);
  if (!order) return null;
  if (order.status === "cancelled") {
    throw new Error("order_cancelled");
  }
  if (order.status === "pending") {
    db.prepare(`UPDATE orders SET status = 'confirmed' WHERE id = ? AND status = 'pending'`).run(order.id);
  }
  return getOrderById(db, order.id);
}

export function markOrderShipped(
  db: StoreDb,
  orderId: number,
  shipment: { provider: string; trackingNumber: string; status: string },
): void {
  db.prepare(
    `UPDATE orders
     SET status = CASE WHEN status IN ('pending', 'confirmed', 'preparing') THEN 'shipped' ELSE status END,
         shipping_provider = ?,
         tracking_number = ?,
         shipment_status = ?
     WHERE id = ?`,
  ).run(shipment.provider, shipment.trackingNumber, shipment.status, orderId);
}

export function applyFulfillmentStatus(
  db: StoreDb,
  orderId: number,
  nextStatus: "shipped" | "delivered" | "cancelled",
  shipmentStatus: string,
): OrderSummary | null {
  const order = getOrderById(db, orderId);
  if (!order) return null;
  if (order.status === "cancelled" || order.status === "delivered") {
    db.prepare(`UPDATE orders SET shipment_status = ? WHERE id = ?`).run(shipmentStatus, orderId);
    return getOrderById(db, orderId);
  }

  if (nextStatus === "cancelled") {
    cancelOrder(db, order.number);
    db.prepare(`UPDATE orders SET shipment_status = ? WHERE id = ?`).run(shipmentStatus, orderId);
    return getOrderById(db, orderId);
  }

  const allowed =
    nextStatus === "delivered"
      ? ["pending", "confirmed", "preparing", "shipped"]
      : ["pending", "confirmed", "preparing"];
  if (allowed.includes(order.status) || (nextStatus === "shipped" && order.status === "shipped")) {
    db.prepare(`UPDATE orders SET status = ?, shipment_status = ? WHERE id = ?`).run(
      nextStatus === "shipped" && order.status === "shipped" ? "shipped" : nextStatus,
      shipmentStatus,
      orderId,
    );
  } else {
    db.prepare(`UPDATE orders SET shipment_status = ? WHERE id = ?`).run(shipmentStatus, orderId);
  }
  return getOrderById(db, orderId);
}

function mapOrderRow(db: StoreDb, row: Record<string, unknown>): OrderSummary {
  const items = db.prepare(
    `SELECT product_id, variant_id, product_name, variant_name, unit_price_cents, quantity, total_cents
     FROM order_items WHERE order_id = ? ORDER BY id ASC`,
   ).all(row.id as unknown as number) as unknown[];
  return {
    id: row.id as number,
    number: row.number as string,
    customer_name: row.customer_name as string,
    customer_phone: row.customer_phone as string,
    customer_address: row.customer_address as string | null,
    notes: row.notes as string | null,
    status: row.status as string,
    subtotal_cents: Number(row.subtotal_cents),
    shipping_cents: Number(row.shipping_cents),
    total_cents: Number(row.total_cents),
    paid: row.paid === 1,
    paid_at: row.paid_at as string | null,
    created_at: row.created_at as string,
    discount_cents: Number(row.discount_cents ?? 0),
    coupon_code: (row.coupon_code as string | null) ?? null,
    governorate: (row.governorate as string | null) ?? null,
    city: (row.city as string | null) ?? null,
    shipping_provider: (row.shipping_provider as string | null) ?? null,
    tracking_number: (row.tracking_number as string | null) ?? null,
    shipment_status: (row.shipment_status as string | null) ?? null,
    items: items as unknown as OrderSummary["items"],
  };
}
