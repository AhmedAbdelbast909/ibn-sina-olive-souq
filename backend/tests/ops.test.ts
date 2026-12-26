import { describe, expect, it } from "vitest";
import { unlinkSync } from "node:fs";
import { loadConfig } from "../src/config.js";
import { buildApp } from "../src/app.js";
import { openStoreDb } from "../src/db/client.js";
import { createCoupon } from "../src/store/coupons.js";
import {
  cancelOrder,
  collectPayment,
  confirmOrder,
  placeOrder,
} from "../src/store/orders.js";
import { blockPhone } from "../src/store/risk.js";
import { getSalesSummary } from "../src/store/summary.js";
import { markOrderDelivered } from "../src/shipping/service.js";

function setupDb() {
  const path = `./data/test-ops-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`;
  const db = openStoreDb(path);
  const catId = Number(
    db.prepare(`INSERT INTO categories (name, slug) VALUES (?, ?)`).run("هواتف", "phones").lastInsertRowid,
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
        `INSERT INTO product_variants (product_id, sku, name, price_adjust_cents, stock) VALUES (?, ?, ?, ?, 8)`,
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

describe("competitive store operations", () => {
  it("applies a percent coupon and keeps COD unpaid", () => {
    const { db, path, variantId } = setupDb();
    try {
      createCoupon(db, { code: "save10", kind: "percent", value: 10 });
      const order = placeOrder(db, {
        idempotencyKey: "coupon-1",
        customerName: "أحمد علي",
        customerPhone: "01000000000",
        customerAddress: "شارع التحرير عمارة 12",
        items: [{ variant_id: variantId, quantity: 1 }],
        shippingCents: 5000,
        couponCode: "SAVE10",
      });
      expect(order.discount_cents).toBe(10000);
      expect(order.coupon_code).toBe("SAVE10");
      expect(order.total_cents).toBe(100000 - 10000 + 5000);
      expect(order.paid).toBe(false);
    } finally {
      teardown(db, path);
    }
  });

  it("rejects invalid Egyptian phones on the public checkout path", () => {
    const { db, path, variantId } = setupDb();
    try {
      expect(() =>
        placeOrder(db, {
          idempotencyKey: "bad-phone",
          customerName: "أحمد علي",
          customerPhone: "12345",
          customerAddress: "شارع التحرير عمارة 12",
          items: [{ variant_id: variantId, quantity: 1 }],
          shippingCents: 0,
          enforceRiskChecks: true,
        }),
      ).toThrow("phone_invalid");
    } finally {
      teardown(db, path);
    }
  });

  it("blocks a phone and restores coupon usage on cancel", () => {
    const { db, path, variantId } = setupDb();
    try {
      createCoupon(db, { code: "SAVE10", kind: "percent", value: 10, maxUses: 1 });
      blockPhone(db, "01000000000", "fake");
      expect(() =>
        placeOrder(db, {
          idempotencyKey: "blocked-1",
          customerName: "أحمد علي",
          customerPhone: "01000000000",
          customerAddress: "شارع التحرير عمارة 12",
          items: [{ variant_id: variantId, quantity: 1 }],
          shippingCents: 0,
          enforceRiskChecks: true,
        }),
      ).toThrow("phone_blocked");

      const order = placeOrder(db, {
        idempotencyKey: "coupon-cancel",
        customerName: "منى حسن",
        customerPhone: "01100000000",
        customerAddress: "شارع التحرير عمارة 12",
        items: [{ variant_id: variantId, quantity: 1 }],
        shippingCents: 0,
        couponCode: "SAVE10",
        enforceRiskChecks: true,
      });
      cancelOrder(db, order.number);
      const reused = placeOrder(db, {
        idempotencyKey: "coupon-reuse",
        customerName: "منى حسن",
        customerPhone: "01100000000",
        customerAddress: "شارع التحرير عمارة 12",
        items: [{ variant_id: variantId, quantity: 1 }],
        shippingCents: 0,
        couponCode: "SAVE10",
        enforceRiskChecks: true,
      });
      expect(reused.coupon_code).toBe("SAVE10");
    } finally {
      teardown(db, path);
    }
  });

  it("collects cash only after delivery", () => {
    const { db, path, variantId } = setupDb();
    try {
      const order = placeOrder(db, {
        idempotencyKey: "collect-1",
        customerName: "أحمد علي",
        customerPhone: "01000000000",
        items: [{ variant_id: variantId, quantity: 1 }],
        shippingCents: 0,
      });
      expect(() => collectPayment(db, order.number)).toThrow("collect_requires_delivery");
      confirmOrder(db, order.number);
      markOrderDelivered(db, order.number);
      const delivered = collectPayment(db, order.number);
      expect(delivered?.status).toBe("delivered");
      expect(delivered?.paid).toBe(true);
      const summary = getSalesSummary(db);
      expect(summary.collected_cents).toBe(order.total_cents);
      expect(summary.uncollected_cents).toBe(0);
    } finally {
      teardown(db, path);
    }
  });

  it("exposes coupon quotes and admin collection over HTTP", async () => {
    const { db, path, variantId } = setupDb();
    const config = loadConfig({
      NODE_ENV: "test",
      PUBLIC_BASE_URL: "http://localhost:3000",
      WEB_ORIGIN: "http://localhost:3001",
      DATABASE_PATH: path,
      UPLOAD_DIR: "./data/uploads",
      ADMIN_API_KEY: "admin-test-key",
      SHIPPING_PROVIDER: "manual",
    });
    const { app } = await buildApp(config, db);
    try {
      createCoupon(db, { code: "SAVE10", kind: "percent", value: 10 });
      const quote = await app.inject({
        method: "POST",
        url: "/api/store/coupons/quote",
        payload: { code: "save10", subtotal_cents: 100000 },
      });
      expect(quote.statusCode).toBe(200);
      expect(quote.json()).toMatchObject({ code: "SAVE10", discount_cents: 10000 });

      const placed = await app.inject({
        method: "POST",
        url: "/api/store/orders",
        headers: { "idempotency-key": "ops-http-1" },
        payload: {
          customer_name: "أحمد علي",
          customer_phone: "01000000000",
          customer_address: "شارع التحرير عمارة 12",
          governorate: "القاهرة",
          city: "مدينة نصر",
          coupon_code: "SAVE10",
          items: [{ variant_id: variantId, quantity: 1 }],
        },
      });
      expect(placed.statusCode).toBe(200);
      const order = placed.json() as { number: string; paid: boolean; discount_cents: number };
      expect(order.paid).toBe(false);
      expect(order.discount_cents).toBe(10000);

      const collectEarly = await app.inject({
        method: "POST",
        url: `/api/admin/orders/${order.number}/collect`,
        headers: { authorization: "Bearer admin-test-key" },
      });
      expect(collectEarly.statusCode).toBe(409);

      await app.inject({
        method: "POST",
        url: `/api/admin/orders/${order.number}/confirm`,
        headers: { authorization: "Bearer admin-test-key" },
      });
      await app.inject({
        method: "POST",
        url: `/api/admin/orders/${order.number}/deliver`,
        headers: { authorization: "Bearer admin-test-key" },
      });
      const collected = await app.inject({
        method: "POST",
        url: `/api/admin/orders/${order.number}/collect`,
        headers: { authorization: "Bearer admin-test-key" },
      });
      expect(collected.statusCode).toBe(200);
      expect(collected.json()).toMatchObject({ paid: true, status: "delivered" });
    } finally {
      await app.close();
      teardown(db, path);
    }
  });
});
