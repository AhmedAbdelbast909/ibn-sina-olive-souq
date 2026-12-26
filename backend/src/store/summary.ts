import type { StoreDb } from "../db/client.js";

export type SalesSummary = {
  orders_count: number;
  pending_count: number;
  delivered_count: number;
  cancelled_count: number;
  sales_cents: number;
  collected_cents: number;
  uncollected_cents: number;
  shipping_cents: number;
  discount_cents: number;
};

export function getSalesSummary(db: StoreDb): SalesSummary {
  const row = db.prepare(
    `SELECT
       COUNT(*) AS orders_count,
       SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
       SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS delivered_count,
       SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_count,
       SUM(CASE WHEN status != 'cancelled' THEN total_cents ELSE 0 END) AS sales_cents,
       SUM(CASE WHEN paid = 1 THEN total_cents ELSE 0 END) AS collected_cents,
       SUM(CASE WHEN status = 'delivered' AND paid = 0 THEN total_cents ELSE 0 END) AS uncollected_cents,
       SUM(CASE WHEN status != 'cancelled' THEN shipping_cents ELSE 0 END) AS shipping_cents,
       SUM(CASE WHEN status != 'cancelled' THEN discount_cents ELSE 0 END) AS discount_cents
     FROM orders`,
  ).get() as Record<string, number | null>;

  return {
    orders_count: Number(row.orders_count ?? 0),
    pending_count: Number(row.pending_count ?? 0),
    delivered_count: Number(row.delivered_count ?? 0),
    cancelled_count: Number(row.cancelled_count ?? 0),
    sales_cents: Number(row.sales_cents ?? 0),
    collected_cents: Number(row.collected_cents ?? 0),
    uncollected_cents: Number(row.uncollected_cents ?? 0),
    shipping_cents: Number(row.shipping_cents ?? 0),
    discount_cents: Number(row.discount_cents ?? 0),
  };
}
