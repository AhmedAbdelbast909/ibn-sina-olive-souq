import type { StoreDb } from "../db/client.js";
import type { CategoryDto, SettingsDto } from "../routes/store.js";

export interface SettingsInput {
  storeName: string;
  whatsapp?: string | null;
  phone?: string | null;
  shippingFeeCents: number;
  freeShippingThresholdCents: number;
  lowStockThreshold: number;
}

export function getSettings(db: StoreDb, input: SettingsInput): SettingsDto {
  const row = (key: string) => {
    const r = db.prepare(`SELECT value_json FROM store_settings WHERE key = ?`).get(key) as {
      value_json: string;
    } | undefined;
    return r ? JSON.parse(r.value_json) : undefined;
  };

  const storedName = row("store_name");
  const storedWhatsapp = row("whatsapp");
  const storedPhone = row("phone");
  const storedShipping = row("shipping_fee_cents");
  const storedFreeShipping = row("free_shipping_threshold_cents");
  const storedLowStock = row("low_stock_threshold");
  const storedOpen = row("store_open");
  const storedTagline = row("store_tagline");

  return {
    name: typeof storedName === "string" ? storedName : input.storeName,
    whatsapp:
      typeof storedWhatsapp === "string"
        ? storedWhatsapp
        : input.whatsapp ?? undefined,
    phone: typeof storedPhone === "string" ? storedPhone : input.phone ?? undefined,
    shipping_fee_cents:
      typeof storedShipping === "number" ? storedShipping : input.shippingFeeCents,
    free_shipping_threshold_cents:
      typeof storedFreeShipping === "number"
        ? storedFreeShipping
        : input.freeShippingThresholdCents,
    low_stock_threshold:
      typeof storedLowStock === "number" ? storedLowStock : input.lowStockThreshold,
    store_open: storedOpen === false ? false : true,
    tagline: typeof storedTagline === "string" ? storedTagline : undefined,
  };
}

export function updateSetting(db: StoreDb, key: string, value: unknown): void {
  db.prepare(
    `INSERT INTO store_settings (key, value_json, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
  ).run(key, JSON.stringify(value));
}

export function listCategories(db: StoreDb): CategoryDto[] {
  return db.prepare(`SELECT id, name, slug FROM categories ORDER BY name ASC`).all() as unknown as CategoryDto[];
}

export function listStorefrontCategories(db: StoreDb): CategoryDto[] {
  return db
    .prepare(
      `SELECT c.id, c.name, c.slug
       FROM categories c
       WHERE EXISTS (
         SELECT 1 FROM products p WHERE p.category_id = c.id AND p.is_active = 1
       )
       ORDER BY c.name ASC`,
    )
    .all() as unknown as CategoryDto[];
}
