import type { StoreDb } from "../db/client.js";
import { getProductById, type Product } from "./products.js";

export type ProductDraftVariant = {
  name: string;
  stock: number;
  priceAdjustCents?: number;
  sku?: string | null;
};

export type CreateProductInput = {
  name: string;
  description?: string | null;
  priceCents: number;
  categoryId?: number | null;
  categoryName?: string | null;
  variants?: ProductDraftVariant[];
  imageUrls?: string[];
  active?: boolean;
};

function slugify(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || `product-${Date.now()}`;
}

function uniqueSlug(db: StoreDb, name: string): string {
  const base = slugify(name);
  let slug = base;
  let i = 2;
  while (db.prepare(`SELECT id FROM products WHERE slug = ?`).get(slug)) {
    slug = `${base}-${i}`;
    i += 1;
  }
  return slug;
}

export function ensureCategory(db: StoreDb, name: string): number {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("category_name_required");
  const slug = slugify(trimmed);
  const existing = db.prepare(`SELECT id FROM categories WHERE slug = ? OR name = ?`).get(slug, trimmed) as
    | { id: number }
    | undefined;
  if (existing) return existing.id;
  return Number(db.prepare(`INSERT INTO categories (name, slug) VALUES (?, ?)`).run(trimmed, slug).lastInsertRowid);
}

export function createProduct(db: StoreDb, input: CreateProductInput): Product {
  const name = input.name.trim();
  if (name.length < 2) throw new Error("product_name_invalid");
  if (!Number.isInteger(input.priceCents) || input.priceCents < 0) throw new Error("product_price_invalid");

  const categoryId =
    input.categoryId ??
    (input.categoryName ? ensureCategory(db, input.categoryName) : null);
  const slug = uniqueSlug(db, name);
  const productId = Number(
    db
      .prepare(
        `INSERT INTO products (category_id, name, slug, description, base_price_cents, is_active)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(categoryId, name, slug, input.description?.trim() || null, input.priceCents, input.active === false ? 0 : 1)
      .lastInsertRowid,
  );

  const variants = input.variants?.length
    ? input.variants
    : [{ name: "افتراضي", stock: 0, priceAdjustCents: 0 }];
  for (const variant of variants) {
    if (!Number.isInteger(variant.stock) || variant.stock < 0) throw new Error("stock_invalid");
    db.prepare(
      `INSERT INTO product_variants (product_id, sku, name, price_adjust_cents, stock) VALUES (?, ?, ?, ?, ?)`,
    ).run(productId, variant.sku ?? null, variant.name.trim() || "افتراضي", variant.priceAdjustCents ?? 0, variant.stock);
  }

  (input.imageUrls ?? []).forEach((url, index) => {
    db.prepare(
      `INSERT INTO product_images (product_id, url, alt_text, sort_order) VALUES (?, ?, ?, ?)`,
    ).run(productId, url, name, index);
  });

  const product = getProductById(db, productId);
  if (!product) throw new Error("product_create_failed");
  return product;
}

export function updateProduct(
  db: StoreDb,
  id: number,
  patch: {
    name?: string;
    description?: string | null;
    priceCents?: number;
    categoryId?: number | null;
    active?: boolean;
  },
): Product | null {
  const current = getProductById(db, id);
  if (!current) return null;
  const name = patch.name?.trim() || current.name;
  if (name.length < 2) throw new Error("product_name_invalid");
  const price = patch.priceCents ?? current.base_price_cents;
  if (!Number.isInteger(price) || price < 0) throw new Error("product_price_invalid");
  db.prepare(
    `UPDATE products
     SET name = ?, description = ?, base_price_cents = ?, category_id = ?, is_active = ?
     WHERE id = ?`,
  ).run(
    name,
    patch.description === undefined ? current.description : patch.description,
    price,
    patch.categoryId === undefined ? current.category_id : patch.categoryId,
    patch.active === undefined ? (current.is_active ? 1 : 0) : patch.active ? 1 : 0,
    id,
  );
  return getProductById(db, id);
}

export function archiveProduct(db: StoreDb, id: number): Product | null {
  return updateProduct(db, id, { active: false });
}

export function setVariantStock(db: StoreDb, variantId: number, stock: number): { variant_id: number; stock: number } {
  if (!Number.isInteger(stock) || stock < 0) throw new Error("stock_invalid");
  const result = db.prepare(`UPDATE product_variants SET stock = ? WHERE id = ?`).run(stock, variantId);
  if (Number(result.changes) !== 1) throw new Error("variant_not_found");
  return { variant_id: variantId, stock };
}

export function addProductImage(db: StoreDb, productId: number, url: string, alt?: string): void {
  const product = getProductById(db, productId);
  if (!product) throw new Error("product_not_found");
  db.prepare(
    `INSERT INTO product_images (product_id, url, alt_text, sort_order) VALUES (?, ?, ?, ?)`,
  ).run(productId, url, alt ?? product.name, product.images.length);
}

export function addProductVariant(
  db: StoreDb,
  productId: number,
  name: string,
  stock: number,
): Product {
  const product = getProductById(db, productId);
  if (!product) throw new Error("product_not_found");
  const variantName = name.trim();
  if (!variantName) throw new Error("variant_name_required");
  if (!Number.isInteger(stock) || stock < 0) throw new Error("stock_invalid");
  db.prepare(
    `INSERT INTO product_variants (product_id, sku, name, price_adjust_cents, stock) VALUES (?, ?, ?, 0, ?)`,
  ).run(productId, null, variantName, stock);
  const updated = getProductById(db, productId);
  if (!updated) throw new Error("product_not_found");
  return updated;
}

export function renameCategory(db: StoreDb, id: number, name: string): { id: number; name: string; slug: string } {
  const trimmed = name.trim();
  if (trimmed.length < 2) throw new Error("category_name_required");
  const current = db.prepare(`SELECT id, name, slug FROM categories WHERE id = ?`).get(id) as
    | { id: number; name: string; slug: string }
    | undefined;
  if (!current) throw new Error("category_not_found");
  db.prepare(`UPDATE categories SET name = ? WHERE id = ?`).run(trimmed, id);
  return { ...current, name: trimmed };
}

export function deleteCategoryIfEmpty(db: StoreDb, id: number): void {
  const current = db.prepare(`SELECT id FROM categories WHERE id = ?`).get(id) as { id: number } | undefined;
  if (!current) throw new Error("category_not_found");
  const used = db.prepare(`SELECT COUNT(*) AS n FROM products WHERE category_id = ?`).get(id) as { n: number };
  if (Number(used.n) > 0) throw new Error("category_not_empty");
  db.prepare(`DELETE FROM categories WHERE id = ?`).run(id);
}

export function listInventory(db: StoreDb): Array<{
  product_id: number;
  product_name: string;
  variant_id: number;
  variant_name: string;
  stock: number;
  active: boolean;
}> {
  return db
    .prepare(
      `SELECT p.id AS product_id, p.name AS product_name, v.id AS variant_id, v.name AS variant_name, v.stock, p.is_active AS active
       FROM product_variants v
       JOIN products p ON p.id = v.product_id
       ORDER BY p.name ASC, v.id ASC`,
    )
    .all()
    .map((row) => {
      const item = row as Record<string, unknown>;
      return {
        product_id: Number(item.product_id),
        product_name: String(item.product_name),
        variant_id: Number(item.variant_id),
        variant_name: String(item.variant_name),
        stock: Number(item.stock),
        active: Number(item.active) === 1,
      };
    });
}
