import { describe, expect, it } from "vitest";
import { openStoreDb } from "../src/db/client.js";
import { placeOrder } from "../src/store/orders.js";
import { cancelOrder } from "../src/store/orders.js";
import { getOrderByNumber } from "../src/store/orders.js";
import { InsufficientStockError } from "../src/store/orders.js";
import { getVariantStock } from "../src/store/products.js";
import { listCategories } from "../src/store/settings.js";
import { unlinkSync } from "node:fs";

function setupDb() {
  const path = `./data/test-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`;
  const db = openStoreDb(path);
  const catId = Number(
    db
      .prepare(`INSERT INTO categories (name, slug) VALUES (?, ?)`)
      .run("هواتف", "phones").lastInsertRowid,
  );
  const prodId = Number(
    db
      .prepare(
        `INSERT INTO products (category_id, name, slug, description, base_price_cents, is_active) VALUES (?, ?, ?, ?, ?, 1)`,
      )
      .run(catId, "منتج تجريبي", "test-product", "وصف تجريبي", 100000).lastInsertRowid,
  );
  const variantId = Number(
    db
      .prepare(
        `INSERT INTO product_variants (product_id, sku, name, price_adjust_cents, stock) VALUES (?, ?, ?, ?, 5)`,
      )
      .run(prodId, "SKU-1", "النموذج القياسي", 0).lastInsertRowid,
  );
  return { db, path, variantId };
}

function teardown(db: ReturnType<typeof setupDb>["db"], path: string): void {
  db.close();
  try {
    unlinkSync(path);
  } catch {
    // ignore
  }
}

describe("store domain", () => {
  it("places a COD order as pending and unpaid", () => {
    const { db, path, variantId } = setupDb();
    try {
      const order = placeOrder(db, {
        idempotencyKey: "key-1",
        customerName: "أحمد علي",
        customerPhone: "01000000000",
        customerAddress: "القاهرة، مصر",
        items: [{ variant_id: variantId, quantity: 2 }],
        shippingCents: 5000,
      });
      expect(order.status).toBe("pending");
      expect(order.paid).toBe(false);
      expect(order.paid_at).toBeNull();
      expect(order.total_cents).toBe(100000 * 2 + 5000);
      expect(getVariantStock(db, variantId)).toBe(3);
    } finally {
      teardown(db, path);
    }
  });

  it("stock cannot go negative", () => {
    const { db, path, variantId } = setupDb();
    try {
      expect(() =>
        placeOrder(db, {
          idempotencyKey: "key-neg",
          customerName: "أحمد علي",
          customerPhone: "01000000000",
          items: [{ variant_id: variantId, quantity: 999 }],
          shippingCents: 0,
        }),
      ).toThrow(InsufficientStockError);
      expect(getVariantStock(db, variantId)).toBe(5);
    } finally {
      teardown(db, path);
    }
  });

  it("duplicate Idempotency-Key does not create two orders", () => {
    const { db, path, variantId } = setupDb();
    try {
      const first = placeOrder(db, {
        idempotencyKey: "idem-1",
        customerName: "أحمد علي",
        customerPhone: "01000000000",
        items: [{ variant_id: variantId, quantity: 1 }],
        shippingCents: 0,
      });
      const second = placeOrder(db, {
        idempotencyKey: "idem-1",
        customerName: "شخص آخر",
        customerPhone: "01111111111",
        items: [{ variant_id: variantId, quantity: 5 }],
        shippingCents: 0,
      });
      expect(second.id).toBe(first.id);
      expect(second.number).toBe(first.number);
      const all = db
        .prepare(`SELECT COUNT(*) AS n FROM orders WHERE idempotency_key = ?`)
        .get("idem-1") as { n: number };
      expect(all.n).toBe(1);
      expect(getVariantStock(db, variantId)).toBe(4);
    } finally {
      teardown(db, path);
    }
  });

  it("cancel restores stock", () => {
    const { db, path, variantId } = setupDb();
    try {
      const order = placeOrder(db, {
        idempotencyKey: "key-cancel",
        customerName: "أحمد علي",
        customerPhone: "01000000000",
        items: [{ variant_id: variantId, quantity: 3 }],
        shippingCents: 0,
      });
      expect(getVariantStock(db, variantId)).toBe(2);

      const cancelled = cancelOrder(db, order.number);
      expect(cancelled?.status).toBe("cancelled");
      expect(getVariantStock(db, variantId)).toBe(5);
    } finally {
      teardown(db, path);
    }
  });

  it("order confirmation lookup requires matching phone", () => {
    const { db, path, variantId } = setupDb();
    try {
      placeOrder(db, {
        idempotencyKey: "key-lookup",
        customerName: "أحمد علي",
        customerPhone: "01000000000",
        items: [{ variant_id: variantId, quantity: 1 }],
        shippingCents: 0,
      });
      const found = getOrderByNumber(db, "AV-UNKNOWN", "01000000000");
      expect(found).toBeNull();
    } finally {
      teardown(db, path);
    }
  });

  it("lists categories", () => {
    const { db, path } = setupDb();
    try {
      const cats = listCategories(db);
      expect(cats.length).toBeGreaterThan(0);
      expect(cats[0].slug).toBe("phones");
    } finally {
      teardown(db, path);
    }
  });
});
