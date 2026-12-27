import { openStoreDb } from "./db/client.js";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const PLACEHOLDER_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC";

const STORE_NAME = "احمد ابن سينا";
const LEGACY_STORE_NAMES = new Set(["AutoVerse Store", "AutoVerse", "المتجر"]);

function ensurePlaceholder(uploadDir: string): string {
  mkdirSync(uploadDir, { recursive: true });
  const file = join(uploadDir, "placeholder.png");
  writeFileSync(file, Buffer.from(PLACEHOLDER_PNG, "base64"));
  return `/uploads/placeholder.png`;
}

export function seedStore(databasePath = process.env.DATABASE_PATH ?? "./data/store.sqlite"): void {
  const db = openStoreDb(databasePath);

  const placeholder = ensurePlaceholder(process.env.UPLOAD_DIR ?? "./data/uploads");

  const existing = db.prepare(`SELECT COUNT(*) AS n FROM categories`).get() as { n: number };
  if (Number(existing.n) === 0) {
    const insSetting = db.prepare(`INSERT INTO store_settings (key, value_json) VALUES (?, ?)`);
    insSetting.run("store_name", JSON.stringify(STORE_NAME));
    insSetting.run("shipping_fee_cents", JSON.stringify(5000));
    insSetting.run("low_stock_threshold", JSON.stringify(5));
  }

  syncDemoCatalog(db);
  console.log(
    Number(existing.n) > 0
      ? "Seed already applied; demo catalog refreshed."
      : `Seeded catalog. Fallback image: ${placeholder}`,
  );
  db.close();
}

type DemoProduct = {
  categoryName: string;
  categorySlug: string;
  name: string;
  slug: string;
  desc: string;
  price: number;
  imageUrl: string;
  variants: Array<{ sku: string; name: string; adjust: number; stock: number }>;
};

const DEMO_PRODUCTS: DemoProduct[] = [
  {
    categoryName: "زيت زيتون",
    categorySlug: "olive-oil",
    name: "زيت زيتون بكر ممتاز",
    slug: "extra-virgin-olive-oil",
    desc: "زيت زيتون بكر ممتاز معصور على البارد، طعمه فاكهي وخفيف، مناسب للسلطات والتغميس والاستخدام اليومي.",
    price: 24900,
    imageUrl: "/products/olive-oil.svg",
    variants: [
      { sku: "EVOO-500", name: "500 مل", adjust: 0, stock: 18 },
      { sku: "EVOO-1000", name: "1 لتر", adjust: 18000, stock: 12 },
    ],
  },
  {
    categoryName: "زيت زيتون",
    categorySlug: "olive-oil",
    name: "زيت زيتون عضوي",
    slug: "organic-olive-oil",
    desc: "زيت زيتون عضوي من ثمار مختارة، مناسب للي بيدور على منتج طبيعي للاستخدام اليومي.",
    price: 32900,
    imageUrl: "/products/organic-oil.svg",
    variants: [{ sku: "ORG-750", name: "750 مل", adjust: 0, stock: 10 }],
  },
  {
    categoryName: "زيت زيتون",
    categorySlug: "olive-oil",
    name: "زيت زيتون للطبخ",
    slug: "cooking-olive-oil",
    desc: "زيت زيتون مناسب للطبخ والقلي الخفيف، عبوة عملية للمطبخ اليومي.",
    price: 18900,
    imageUrl: "/products/cooking-oil.svg",
    variants: [
      { sku: "COOK-1L", name: "1 لتر", adjust: 0, stock: 20 },
      { sku: "COOK-2L", name: "2 لتر", adjust: 15000, stock: 8 },
    ],
  },
  {
    categoryName: "زيت زيتون",
    categorySlug: "olive-oil",
    name: "عبوة عائلية زيت زيتون بكر",
    slug: "family-olive-oil",
    desc: "عبوة 4 لتر من زيت الزيتون البكر، مناسبة للبيت والعزومات والاستخدام الكتير.",
    price: 69900,
    imageUrl: "/products/family-oil.svg",
    variants: [{ sku: "FAM-4L", name: "4 لتر", adjust: 0, stock: 6 }],
  },
  {
    categoryName: "زيتون",
    categorySlug: "olives",
    name: "زيتون أخضر مخلل",
    slug: "pickled-green-olives",
    desc: "زيتون أخضر مخلل بطعم متوازن، جاهز للتقديم مع الفطار أو السلطات.",
    price: 6500,
    imageUrl: "/products/green-olives.svg",
    variants: [
      { sku: "GRN-500", name: "500 جم", adjust: 0, stock: 16 },
      { sku: "GRN-1000", name: "1 كجم", adjust: 5000, stock: 10 },
    ],
  },
  {
    categoryName: "زيتون",
    categorySlug: "olives",
    name: "زيتون أسود مخلل",
    slug: "pickled-black-olives",
    desc: "زيتون أسود مخلل طري، مناسب للسندوتشات والسلطات والأطباق الجانبية.",
    price: 7000,
    imageUrl: "/products/black-olives.svg",
    variants: [
      { sku: "BLK-500", name: "500 جم", adjust: 0, stock: 16 },
      { sku: "BLK-1000", name: "1 كجم", adjust: 5500, stock: 10 },
    ],
  },
  {
    categoryName: "زيتون",
    categorySlug: "olives",
    name: "زيتون كالاماتا",
    slug: "kalamata-olives",
    desc: "زيتون كالاماتا بطعم غني، مناسب للتقديم والضيافة والسلطات.",
    price: 9500,
    imageUrl: "/products/kalamata.svg",
    variants: [{ sku: "KAL-500", name: "500 جم", adjust: 0, stock: 9 }],
  },
  {
    categoryName: "عناية طبيعية",
    categorySlug: "natural-care",
    name: "صابون زيت الزيتون",
    slug: "olive-oil-soap",
    desc: "صابون طبيعي بزيت الزيتون، لطيف على البشرة ومناسب للاستخدام اليومي.",
    price: 4500,
    imageUrl: "/products/olive-soap.svg",
    variants: [
      { sku: "SOAP-1", name: "قطعة واحدة", adjust: 0, stock: 24 },
      { sku: "SOAP-3", name: "3 قطع", adjust: 8000, stock: 12 },
    ],
  },
  {
    categoryName: "عناية طبيعية",
    categorySlug: "natural-care",
    name: "كريم يدين بزيت الزيتون",
    slug: "olive-hand-cream",
    desc: "كريم يدين بزيت الزيتون، بيرطب البشرة وريحته خفيفة.",
    price: 7500,
    imageUrl: "/products/olive-cream.svg",
    variants: [{ sku: "CRM-50", name: "50 مل", adjust: 0, stock: 14 }],
  },
  {
    categoryName: "هدايا ومؤن",
    categorySlug: "gifts",
    name: "زعتر بزيت الزيتون",
    slug: "zaatar-olive-oil",
    desc: "خلطة زعتر بزيت الزيتون، جاهزة للفطار والسندوتشات.",
    price: 8500,
    imageUrl: "/products/zaatar.svg",
    variants: [{ sku: "ZTR-250", name: "250 جم", adjust: 0, stock: 15 }],
  },
  {
    categoryName: "هدايا ومؤن",
    categorySlug: "gifts",
    name: "علبة هدية زيت زيتون",
    slug: "olive-oil-gift-box",
    desc: "علبة هدية فيها زجاجة زيت زيتون بكر مع عبوة زيتون، مناسبة للمناسبات.",
    price: 89900,
    imageUrl: "/products/olive-gift.svg",
    variants: [{ sku: "GIFT-1", name: "علبة كاملة", adjust: 0, stock: 7 }],
  },
];

function ensureCategory(db: ReturnType<typeof openStoreDb>, name: string, slug: string): number {
  const row = db.prepare(`SELECT id FROM categories WHERE slug = ?`).get(slug) as { id: number } | undefined;
  if (row) {
    db.prepare(`UPDATE categories SET name = ? WHERE id = ?`).run(name, row.id);
    return row.id;
  }
  return Number(db.prepare(`INSERT INTO categories (name, slug) VALUES (?, ?)`).run(name, slug).lastInsertRowid);
}

function syncStoreName(db: ReturnType<typeof openStoreDb>): void {
  const row = db.prepare(`SELECT value_json FROM store_settings WHERE key = ?`).get("store_name") as
    | { value_json: string }
    | undefined;
  const current = row ? (JSON.parse(row.value_json) as unknown) : null;
  if (typeof current === "string" && current.trim() && !LEGACY_STORE_NAMES.has(current.trim())) {
    return;
  }
  db.prepare(
    `INSERT INTO store_settings (key, value_json, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
  ).run("store_name", JSON.stringify(STORE_NAME));
}

export function syncDemoCatalog(db: ReturnType<typeof openStoreDb>): void {
  syncStoreName(db);
  const tagline = db.prepare(`SELECT value_json FROM store_settings WHERE key = ?`).get("store_tagline") as
    | { value_json: string }
    | undefined;
  if (!tagline) {
    db.prepare(
      `INSERT INTO store_settings (key, value_json, updated_at)
       VALUES (?, ?, datetime('now'))`,
    ).run(
      "store_tagline",
      JSON.stringify("زيت زيتون ومنتجات طبيعية مختارة، بأسعار واضحة وتوصيل لحد باب البيت."),
    );
  }
  const keepSlugs = new Set(DEMO_PRODUCTS.map((product) => product.slug));

  for (const product of DEMO_PRODUCTS) {
    const categoryId = ensureCategory(db, product.categoryName, product.categorySlug);
    const existing = db.prepare(`SELECT id FROM products WHERE slug = ?`).get(product.slug) as { id: number } | undefined;
    let productId = existing?.id;
    if (!productId) {
      productId = Number(
        db
          .prepare(
            `INSERT INTO products (category_id, name, slug, description, base_price_cents, is_active) VALUES (?, ?, ?, ?, ?, 1)`,
          )
          .run(categoryId, product.name, product.slug, product.desc, product.price).lastInsertRowid,
      );
      const insertVariant = db.prepare(
        `INSERT INTO product_variants (product_id, sku, name, price_adjust_cents, stock) VALUES (?, ?, ?, ?, ?)`,
      );
      for (const variant of product.variants) {
        insertVariant.run(productId, variant.sku, variant.name, variant.adjust, variant.stock);
      }
    } else {
      db.prepare(
        `UPDATE products SET category_id = ?, name = ?, description = ?, base_price_cents = ?, is_active = 1 WHERE id = ?`,
      ).run(categoryId, product.name, product.desc, product.price, productId);
      for (const variant of product.variants) {
        const found = db
          .prepare(`SELECT id FROM product_variants WHERE product_id = ? AND sku = ?`)
          .get(productId, variant.sku) as { id: number } | undefined;
        if (!found) {
          db.prepare(
            `INSERT INTO product_variants (product_id, sku, name, price_adjust_cents, stock) VALUES (?, ?, ?, ?, ?)`,
          ).run(productId, variant.sku, variant.name, variant.adjust, variant.stock);
        }
      }
    }
    db.prepare(`DELETE FROM product_images WHERE product_id = ?`).run(productId);
    db.prepare(`INSERT INTO product_images (product_id, url, alt_text, sort_order) VALUES (?, ?, ?, 0)`).run(
      productId,
      product.imageUrl,
      product.name,
    );
  }

  const leftovers = db.prepare(`SELECT id, slug FROM products`).all() as Array<{ id: number; slug: string }>;
  for (const product of leftovers) {
    if (!keepSlugs.has(product.slug)) {
      db.prepare(`UPDATE products SET is_active = 0 WHERE id = ?`).run(product.id);
    }
  }
}

const isDirectRun = process.argv[1]?.includes("seed");
if (isDirectRun) {
  seedStore();
}
