import { afterEach, describe, expect, it, vi } from "vitest";
import { unlinkSync } from "node:fs";
import { loadConfig } from "../src/config.js";
import { buildApp } from "../src/app.js";
import { openStoreDb } from "../src/db/client.js";
import { placeOrder } from "../src/store/orders.js";
import { quoteShipping } from "../src/shipping/rates.js";
import { applyBostaWebhook, shipOrder } from "../src/shipping/service.js";
import { createBostaShipment } from "../src/shipping/providers/bosta.js";

function setupDb() {
  const path = `./data/test-ship-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`;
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

function testConfig(databasePath: string) {
  return loadConfig({
    NODE_ENV: "test",
    PUBLIC_BASE_URL: "http://localhost:3000",
    WEB_ORIGIN: "http://localhost:3001",
    DATABASE_PATH: databasePath,
    UPLOAD_DIR: "./data/uploads",
    ADMIN_API_KEY: "admin-test-key",
    SHIPPING_PROVIDER: "manual",
    BOSTA_WEBHOOK_SECRET: "bosta-webhook-secret",
    DEFAULT_SHIPPING_FEE: "5000",
    FREE_SHIPPING_THRESHOLD: "50000",
  });
}

describe("shipping rates", () => {
  it("quotes Cairo cheaper than Aswan and applies free shipping", () => {
    const { db, path } = setupDb();
    try {
      const cairo = quoteShipping(db, "القاهرة", 10000, 5000, 50000);
      const aswan = quoteShipping(db, "أسوان", 10000, 5000, 50000);
      expect(cairo.fee_cents).toBe(5000);
      expect(aswan.fee_cents).toBe(8500);
      const free = quoteShipping(db, "القاهرة", 50000, 5000, 50000);
      expect(free.fee_cents).toBe(0);
      expect(free.free).toBe(true);
    } finally {
      teardown(db, path);
    }
  });

  it("rejects unknown governorates", () => {
    const { db, path } = setupDb();
    try {
      expect(() => quoteShipping(db, "باريس", 10000, 5000, 50000)).toThrow("governorate_required");
    } finally {
      teardown(db, path);
    }
  });

  it("quotes Gulf destinations", () => {
    const { db, path } = setupDb();
    try {
      const riyadh = quoteShipping(db, "الرياض", 10000, 5000, 50000);
      expect(riyadh.fee_cents).toBe(15000);
    } finally {
      teardown(db, path);
    }
  });
});

describe("order shipping quote", () => {
  it("computes shipping on the server from the governorate", () => {
    const { db, path, variantId } = setupDb();
    try {
      const order = placeOrder(db, {
        idempotencyKey: "ship-quote-1",
        customerName: "أحمد علي",
        customerPhone: "01000000000",
        customerAddress: "شارع التحرير عمارة 12",
        governorate: "أسوان",
        city: "أسوان",
        items: [{ variant_id: variantId, quantity: 1 }],
        shippingCents: 1,
        shippingQuote: { fallbackFeeCents: 5000, freeShippingThresholdCents: 500000 },
      });
      expect(order.shipping_cents).toBe(8500);
      expect(order.total_cents).toBe(108500);
      expect(order.governorate).toBe("أسوان");
      expect(order.paid).toBe(false);
    } finally {
      teardown(db, path);
    }
  });
});

describe("manual shipment and COD safety", () => {
  it("creates a manual shipment without marking the order paid", async () => {
    const { db, path, variantId } = setupDb();
    try {
      const order = placeOrder(db, {
        idempotencyKey: "ship-manual-1",
        customerName: "أحمد علي",
        customerPhone: "01000000000",
        customerAddress: "شارع التحرير عمارة 12",
        governorate: "القاهرة",
        city: "مدينة نصر",
        items: [{ variant_id: variantId, quantity: 1 }],
        shippingCents: 5000,
      });
      const config = testConfig(path);
      const shipped = await shipOrder(db, config, order.number, { provider: "manual" });
      expect(shipped.order.status).toBe("shipped");
      expect(shipped.order.paid).toBe(false);
      expect(shipped.order.paid_at).toBeNull();
      expect(shipped.order.tracking_number).toBe(`MAN-${order.number}`);
    } finally {
      teardown(db, path);
    }
  });

  it("marks delivered from a Bosta webhook and keeps the order unpaid", async () => {
    const { db, path, variantId } = setupDb();
    try {
      const order = placeOrder(db, {
        idempotencyKey: "ship-hook-1",
        customerName: "أحمد علي",
        customerPhone: "01000000000",
        customerAddress: "شارع التحرير عمارة 12",
        governorate: "القاهرة",
        city: "مدينة نصر",
        items: [{ variant_id: variantId, quantity: 1 }],
        shippingCents: 5000,
      });
      const config = testConfig(path);
      await shipOrder(db, config, order.number, {
        provider: "manual",
        trackingNumber: "48089608",
      });

      const first = applyBostaWebhook(db, {
        _id: "bosta-1",
        trackingNumber: 48089608,
        state: 45,
        timeStamp: 1689252908261,
      });
      expect(first.duplicate).toBe(false);
      expect(first.order?.status).toBe("delivered");
      expect(first.order?.paid).toBe(false);
      expect(first.order?.paid_at).toBeNull();

      const second = applyBostaWebhook(db, {
        _id: "bosta-1",
        trackingNumber: 48089608,
        state: 45,
        timeStamp: 1689252908261,
      });
      expect(second.duplicate).toBe(true);
    } finally {
      teardown(db, path);
    }
  });
});

describe("Bosta coverage", () => {
  it("refuses North Sinai drop-off", async () => {
    await expect(
      createBostaShipment(
        { apiKey: "unused", baseUrl: "https://app.bosta.co" },
        {
          orderNumber: "AV-1",
          customerName: "أحمد علي",
          customerPhone: "01000000000",
          governorate: "شمال سيناء",
          city: "العريش",
          address: "شارع الجيش عمارة 4",
          itemsCount: 1,
          description: "منتج",
          codEgp: 100,
        },
      ),
    ).rejects.toThrow("bosta_coverage_unavailable");
  });
});

describe("shipping HTTP", () => {
  const apps: Array<{ close: () => Promise<void>; path: string; db: ReturnType<typeof setupDb>["db"] }> = [];

  afterEach(async () => {
    vi.unstubAllGlobals();
    while (apps.length) {
      const current = apps.pop();
      if (!current) break;
      await current.close();
      current.db.close();
      try {
        unlinkSync(current.path);
      } catch {
        // ignore
      }
    }
  });

  async function start() {
    const setup = setupDb();
    const config = testConfig(setup.path);
    const built = await buildApp(config, setup.db);
    await built.app.ready();
    apps.push({
      path: setup.path,
      db: setup.db,
      close: async () => {
        await built.app.close();
      },
    });
    return { ...setup, app: built.app };
  }

  it("lists Egyptian and Gulf carriers", async () => {
    const { app } = await start();
    const res = await app.inject({ method: "GET", url: "/api/store/shipping/providers" });
    expect(res.statusCode).toBe(200);
    const ids = res.json().data.map((item: { id: string }) => item.id);
    expect(ids).toEqual(expect.arrayContaining(["bosta", "aramex", "jtexpress", "smsa", "naqel", "egyptpost"]));
  });

  it("returns a public quote and governorate list", async () => {
    const { app } = await start();
    const list = await app.inject({ method: "GET", url: "/api/store/shipping/governorates" });
    expect(list.statusCode).toBe(200);
    expect(list.json().data.some((item: { name: string }) => item.name === "الرياض")).toBe(true);
    const quote = await app.inject({
      method: "GET",
      url: "/api/store/shipping/quote?governorate=%D8%A7%D9%84%D9%82%D8%A7%D9%87%D8%B1%D8%A9&subtotal_cents=10000",
    });
    expect(quote.statusCode).toBe(200);
    expect(quote.json()).toMatchObject({ governorate: "القاهرة", fee_cents: 5000 });
  });

  it("rejects admin ship without the API key", async () => {
    const { app } = await start();
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/orders/AV-1/ship",
      payload: { provider: "manual" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("rejects Bosta webhooks with a bad secret", async () => {
    const { app } = await start();
    const res = await app.inject({
      method: "POST",
      url: "/api/webhooks/bosta",
      headers: { authorization: "wrong-secret" },
      payload: { trackingNumber: 1, state: 45 },
    });
    expect(res.statusCode).toBe(401);
  });

  it("places an order through the store API using the governorate quote", async () => {
    const { app, variantId } = await start();
    const res = await app.inject({
      method: "POST",
      url: "/api/store/orders",
      headers: { "idempotency-key": "http-order-1" },
      payload: {
        customer_name: "أحمد علي",
        customer_phone: "01000000000",
        customer_address: "شارع التحرير عمارة 12",
        governorate: "أسوان",
        city: "أسوان",
        items: [{ variant_id: variantId, quantity: 1 }],
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      shipping_cents: 0,
      paid: false,
      governorate: "أسوان",
    });
  });

  it("ships Egypt Post only when a tracking number is provided", async () => {
    const { db, path, variantId } = setupDb();
    try {
      const order = placeOrder(db, {
        idempotencyKey: "ship-post-1",
        customerName: "أحمد علي",
        customerPhone: "01000000000",
        customerAddress: "شارع التحرير عمارة 12",
        governorate: "القاهرة",
        city: "مدينة نصر",
        items: [{ variant_id: variantId, quantity: 1 }],
        shippingCents: 5000,
      });
      const config = testConfig(path);
      await expect(shipOrder(db, config, order.number, { provider: "egyptpost" })).rejects.toThrow(
        "egyptpost_tracking_required",
      );
      const shipped = await shipOrder(db, config, order.number, {
        provider: "egyptpost",
        trackingNumber: "EP123",
      });
      expect(shipped.order.tracking_number).toBe("EP123");
      expect(shipped.order.paid).toBe(false);
    } finally {
      teardown(db, path);
    }
  });

  it("creates an Aramex COD shipment from a mocked API", async () => {
    const { db, path, variantId } = setupDb();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ HasErrors: false, Shipments: [{ ID: "ARX123", HasErrors: false }] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    try {
      const order = placeOrder(db, {
        idempotencyKey: "ship-aramex-1",
        customerName: "أحمد علي",
        customerPhone: "01000000000",
        customerAddress: "شارع التحرير عمارة 12",
        governorate: "القاهرة",
        city: "مدينة نصر",
        items: [{ variant_id: variantId, quantity: 1 }],
        shippingCents: 5000,
      });
      const config = loadConfig({
        NODE_ENV: "test",
        PUBLIC_BASE_URL: "http://localhost:3000",
        WEB_ORIGIN: "http://localhost:3001",
        DATABASE_PATH: path,
        UPLOAD_DIR: "./data/uploads",
        ADMIN_API_KEY: "admin-test-key",
        SHIPPING_PROVIDER: "aramex",
        ARAMEX_USERNAME: "user",
        ARAMEX_PASSWORD: "pass",
        ARAMEX_ACCOUNT_NUMBER: "123",
        ARAMEX_ACCOUNT_PIN: "456",
        ARAMEX_ACCOUNT_ENTITY: "CAI",
        ARAMEX_ACCOUNT_COUNTRY: "EG",
      });
      const shipped = await shipOrder(db, config, order.number, { provider: "aramex" });
      expect(shipped.order.tracking_number).toBe("ARX123");
      expect(shipped.order.paid).toBe(false);
    } finally {
      vi.unstubAllGlobals();
      teardown(db, path);
    }
  });
});
