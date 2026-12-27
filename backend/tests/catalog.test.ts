import { describe, expect, it } from "vitest";
import { mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadConfig } from "../src/config.js";
import { buildApp } from "../src/app.js";
import { openStoreDb } from "../src/db/client.js";
import {
  addProductVariant,
  archiveProduct,
  createProduct,
  deleteCategoryIfEmpty,
  ensureCategory,
  renameCategory,
  setVariantStock,
} from "../src/store/catalog.js";
import { createCoupon, listCoupons, setCouponActive } from "../src/store/coupons.js";
import { blockPhone, listBlockedPhones, unblockPhone } from "../src/store/risk.js";
import { getProduct, listProducts } from "../src/store/products.js";
import { getSettings, updateSetting } from "../src/store/settings.js";
import { isTelegramOwner } from "../src/telegram/bot.js";

function setupDb() {
  const path = `./data/test-catalog-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`;
  const db = openStoreDb(path);
  return { db, path };
}

function teardown(db: ReturnType<typeof setupDb>["db"], path: string): void {
  db.close();
  try {
    unlinkSync(path);
  } catch {
    // ignore
  }
}

describe("catalog and integrations", () => {
  it("creates, hides archived products from the storefront, and rejects negative stock", () => {
    const { db, path } = setupDb();
    try {
      const product = createProduct(db, {
        name: "سماعة تجربة",
        priceCents: 25000,
        categoryName: "إكسسوارات",
        variants: [{ name: "أسود", stock: 4 }],
      });
      expect(product.slug).toBeTruthy();
      expect(listProducts(db, {}).total).toBe(1);
      expect(() => setVariantStock(db, product.variants[0].id, -1)).toThrow("stock_invalid");
      archiveProduct(db, product.id);
      expect(getProduct(db, product.slug)).toBeNull();
      expect(listProducts(db, { includeInactive: true }).total).toBe(1);
    } finally {
      teardown(db, path);
    }
  });

  it("lets the owner manage variants, categories, coupons, blocked phones, and tagline", () => {
    const { db, path } = setupDb();
    try {
      const product = createProduct(db, {
        name: "زيت تجربة",
        priceCents: 18000,
        categoryName: "زيوت",
        variants: [{ name: "افتراضي", stock: 3 }],
      });
      const withVariant = addProductVariant(db, product.id, "٥٠٠ مل", 6);
      expect(withVariant.variants.map((variant) => variant.name)).toContain("٥٠٠ مل");

      const categoryId = ensureCategory(db, "هدايا");
      expect(renameCategory(db, categoryId, "علب هدايا").name).toBe("علب هدايا");
      deleteCategoryIfEmpty(db, categoryId);
      expect(() => deleteCategoryIfEmpty(db, product.category_id!)).toThrow("category_not_empty");

      const coupon = createCoupon(db, { code: "SAVE10", kind: "percent", value: 10 });
      expect(setCouponActive(db, coupon.code, false)?.active).toBe(false);
      expect(listCoupons(db)[0]?.active).toBe(false);

      blockPhone(db, "01012345678", "تجربة");
      expect(listBlockedPhones(db)).toHaveLength(1);
      unblockPhone(db, "01012345678");
      expect(listBlockedPhones(db)).toHaveLength(0);

      updateSetting(db, "store_tagline", "وصف جديد للصفحة");
      expect(getSettings(db, {
        storeName: "المتجر",
        shippingFeeCents: 5000,
        freeShippingThresholdCents: 50000,
        lowStockThreshold: 5,
      }).tagline).toBe("وصف جديد للصفحة");
    } finally {
      teardown(db, path);
    }
  });

  it("closes the store for checkout and keeps Telegram owner-only", async () => {
    const { db, path } = setupDb();
    const product = createProduct(db, {
      name: "منتج مقفول",
      priceCents: 10000,
      variants: [{ name: "افتراضي", stock: 2 }],
    });
    updateSetting(db, "store_open", false);
    const config = loadConfig({
      NODE_ENV: "test",
      PUBLIC_BASE_URL: "http://localhost:3000",
      DATABASE_PATH: path,
      N8N_API_KEY: "n8n-test-key",
      TELEGRAM_OWNER_IDS: "111,222",
    });
    expect(isTelegramOwner(config, 111)).toBe(true);
    expect(isTelegramOwner(config, 999)).toBe(false);
    expect(getSettings(db, {
      storeName: "AutoVerse",
      shippingFeeCents: 5000,
      freeShippingThresholdCents: 50000,
      lowStockThreshold: 5,
    }).store_open).toBe(false);

    const { app } = await buildApp(config, db);
    try {
      const closed = await app.inject({
        method: "POST",
        url: "/api/store/orders",
        headers: { "idempotency-key": "closed-1" },
        payload: {
          customer_name: "أحمد علي",
          customer_phone: "01000000000",
          customer_address: "شارع التحرير عمارة 12",
          governorate: "القاهرة",
          city: "مدينة نصر",
          items: [{ variant_id: product.variants[0].id, quantity: 1 }],
        },
      });
      expect(closed.statusCode).toBe(409);
      expect(closed.json()).toMatchObject({ error: "store_closed" });

      const denied = await app.inject({ method: "GET", url: "/api/v1/health" });
      expect(denied.statusCode).toBe(401);

      const health = await app.inject({
        method: "GET",
        url: "/api/v1/health",
        headers: { authorization: "Bearer n8n-test-key" },
      });
      expect(health.statusCode).toBe(200);

      const created = await app.inject({
        method: "POST",
        url: "/api/v1/products",
        headers: { authorization: "Bearer n8n-test-key" },
        payload: { name: "منتج n8n", price_cents: 15000, variants: [{ name: "افتراضي", stock: 3 }] },
      });
      expect(created.statusCode).toBe(200);
      const inventory = await app.inject({
        method: "GET",
        url: "/api/v1/inventory",
        headers: { authorization: "Bearer n8n-test-key" },
      });
      expect(inventory.statusCode).toBe(200);
      expect((inventory.json() as { data: unknown[] }).data.length).toBeGreaterThan(0);
    } finally {
      await app.close();
      teardown(db, path);
    }
  });

  it("looks up a storefront order without putting the phone in the URL", async () => {
    const { db, path } = setupDb();
    const product = createProduct(db, {
      name: "منتج تتبع",
      priceCents: 20000,
      variants: [{ name: "افتراضي", stock: 2 }],
    });
    const config = loadConfig({
      NODE_ENV: "test",
      PUBLIC_BASE_URL: "http://localhost:3000",
      DATABASE_PATH: path,
    });
    const { app } = await buildApp(config, db);
    try {
      const created = await app.inject({
        method: "POST",
        url: "/api/store/orders",
        headers: { "idempotency-key": "lookup-1" },
        payload: {
          customer_name: "أحمد علي",
          customer_phone: "01012345678",
          customer_address: "شارع التحرير عمارة 12",
          governorate: "القاهرة",
          city: "مدينة نصر",
          items: [{ variant_id: product.variants[0].id, quantity: 1 }],
        },
      });
      expect(created.statusCode).toBe(200);
      const number = (created.json() as { number: string }).number;
      const lookup = await app.inject({
        method: "POST",
        url: `/api/store/orders/${number}/lookup`,
        payload: { phone: "01012345678" },
      });
      expect(lookup.statusCode).toBe(200);
      expect(lookup.json()).toMatchObject({ number, customer_phone: "01012345678" });
      const denied = await app.inject({
        method: "POST",
        url: `/api/store/orders/${number}/lookup`,
        payload: { phone: "01000000000" },
      });
      expect(denied.statusCode).toBe(404);
    } finally {
      await app.close();
      teardown(db, path);
    }
  });

  it("serves uploaded product images with the correct content type", async () => {
    const { db, path } = setupDb();
    const uploadDir = `./data/test-uploads-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    mkdirSync(uploadDir, { recursive: true });
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC",
      "base64",
    );
    writeFileSync(join(uploadDir, "placeholder.png"), png);
    const config = loadConfig({
      NODE_ENV: "test",
      PUBLIC_BASE_URL: "http://localhost:3000",
      DATABASE_PATH: path,
      UPLOAD_DIR: uploadDir,
    });
    const { app } = await buildApp(config, db);
    try {
      const image = await app.inject({ method: "GET", url: "/uploads/placeholder.png" });
      expect(image.statusCode).toBe(200);
      expect(image.headers["content-type"]).toBe("image/png");
      expect(image.rawPayload.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    } finally {
      await app.close();
      teardown(db, path);
      try {
        unlinkSync(join(uploadDir, "placeholder.png"));
      } catch {
        // ignore
      }
    }
  });
});
