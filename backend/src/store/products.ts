import type { StoreDb } from "../db/client.js";
import type { SQLInputValue } from "node:sqlite";

type ProductRow = {
  id: number;
  category_id: number | null;
  name: string;
  slug: string;
  description: string | null;
  base_price_cents: number;
  is_active: number;
  created_at: string;
};

export type ProductImage = {
  id: number;
  url: string;
  alt_text: string | null;
  sort_order: number;
};

export type ProductVariant = {
  id: number;
  sku: string | null;
  name: string;
  price_adjust_cents: number;
  stock: number;
};

export type Product = {
  id: number;
  category_id: number | null;
  name: string;
  slug: string;
  description: string | null;
  base_price_cents: number;
  is_active: boolean;
  created_at: string;
  images: ProductImage[];
  variants: ProductVariant[];
};

function toProduct(row: ProductRow): Product {
  return {
    id: row.id,
    category_id: row.category_id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    base_price_cents: row.base_price_cents,
    is_active: row.is_active === 1,
    created_at: row.created_at,
    images: [],
    variants: [],
  };
}

export function listProducts(
  db: StoreDb,
  { search, category, page = 1, perPage = 20, includeInactive = false }: {
    search?: string;
    category?: string;
    page?: number;
    perPage?: number;
    includeInactive?: boolean;
  },
): { data: Product[]; total: number } {
  const named: Record<string, SQLInputValue> = {};
  let where = includeInactive ? "WHERE 1 = 1" : "WHERE p.is_active = 1";

  if (search) {
    where += " AND (p.name LIKE :search OR p.description LIKE :search)";
    named.search = `%${search}%`;
  }
  if (category) {
    where += " AND c.slug = :category";
    named.category = category;
  }

  const countRow = db.prepare(
    `SELECT COUNT(*) AS n FROM products p LEFT JOIN categories c ON c.id = p.category_id ${where}`,
  ).get(named) as { n: number };
  const total = Number(countRow.n);

  named.limit = perPage;
  named.offset = (page - 1) * perPage;
  const rows = db.prepare(
    `SELECT p.*, c.slug AS category_slug
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     ${where}
     ORDER BY p.created_at DESC
     LIMIT :limit OFFSET :offset`,
  ).all(named) as ProductRow[];

  const data = rows.map((row) => {
    const product = toProduct(row);
    product.images = db.prepare(
      `SELECT id, url, alt_text, sort_order FROM product_images WHERE product_id = ? ORDER BY sort_order ASC, id ASC`,
    ).all(row.id) as ProductImage[];
    product.variants = db.prepare(
      `SELECT id, sku, name, price_adjust_cents, stock FROM product_variants WHERE product_id = ? ORDER BY id ASC`,
    ).all(row.id) as ProductVariant[];
    return product;
  });

  return { data, total };
}

export function getProduct(db: StoreDb, slug: string): Product | null {
  const row = db.prepare(
    `SELECT p.* FROM products p WHERE p.slug = ? AND p.is_active = 1`,
  ).get(slug) as ProductRow | undefined;
  if (!row) return null;
  const product = toProduct(row);
  product.images = db.prepare(
    `SELECT id, url, alt_text, sort_order FROM product_images WHERE product_id = ? ORDER BY sort_order ASC, id ASC`,
  ).all(row.id) as ProductImage[];
  product.variants = db.prepare(
    `SELECT id, sku, name, price_adjust_cents, stock FROM product_variants WHERE product_id = ? ORDER BY id ASC`,
  ).all(row.id) as ProductVariant[];
  return product;
}

export function getProductById(db: StoreDb, id: number): Product | null {
  const row = db.prepare(`SELECT p.* FROM products p WHERE p.id = ?`).get(id) as ProductRow | undefined;
  if (!row) return null;
  const product = toProduct(row);
  product.images = db.prepare(
    `SELECT id, url, alt_text, sort_order FROM product_images WHERE product_id = ? ORDER BY sort_order ASC, id ASC`,
  ).all(row.id) as ProductImage[];
  product.variants = db.prepare(
    `SELECT id, sku, name, price_adjust_cents, stock FROM product_variants WHERE product_id = ? ORDER BY id ASC`,
  ).all(row.id) as ProductVariant[];
  return product;
}

export function getVariantStock(db: StoreDb, variantId: number): number | null {
  const row = db.prepare(
    `SELECT stock FROM product_variants WHERE id = ?`,
  ).get(variantId) as { stock: number } | undefined;
  return row ? row.stock : null;
}
