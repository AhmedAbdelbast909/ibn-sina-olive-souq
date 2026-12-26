import { openStoreDb } from "./db/client.js";
import { writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const PLACEHOLDER_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGMAAQAABQABD9ottAAAAABJRU5ErkJggg==";

function ensurePlaceholder(uploadDir: string): string {
  mkdirSync(uploadDir, { recursive: true });
  const file = join(uploadDir, "placeholder.png");
  if (!existsSync(file)) {
    writeFileSync(file, Buffer.from(PLACEHOLDER_PNG, "base64"));
  }
  return `/uploads/placeholder.png`;
}

function seed(): void {
  const db = openStoreDb(process.env.DATABASE_PATH ?? "./data/store.sqlite");

  const placeholder = ensurePlaceholder(process.env.UPLOAD_DIR ?? "./data/uploads");

  const existing = db.prepare(`SELECT COUNT(*) AS n FROM categories`).get() as { n: number };
  if (Number(existing.n) > 0) {
    console.log("Seed already applied; skipping.");
    return;
  }

  const insCat = db.prepare(`INSERT INTO categories (name, slug) VALUES (?, ?)`);
  const insProd = db.prepare(
    `INSERT INTO products (category_id, name, slug, description, base_price_cents, is_active) VALUES (?, ?, ?, ?, ?, 1)`,
  );
  const insImg = db.prepare(
    `INSERT INTO product_images (product_id, url, alt_text, sort_order) VALUES (?, ?, ?, 0)`,
  );
  const insVar = db.prepare(
    `INSERT INTO product_variants (product_id, sku, name, price_adjust_cents, stock) VALUES (?, ?, ?, ?, ?)`,
  );

  const phoneCat = insCat.run("هواتف", "phones").lastInsertRowid as number;
  const tabCat = insCat.run("أجهزة لوحية", "tablets").lastInsertRowid as number;
  const accCat = insCat.run("إكسسوارات", "accessories").lastInsertRowid as number;

  const products: Array<{
    cat: number;
    name: string;
    slug: string;
    desc: string;
    price: number;
    imageAlt: string;
    variants: Array<{ sku: string | null; name: string; adjust: number; stock: number }>;
  }> = [
    {
      cat: phoneCat,
      name: "هاتف Samsung Galaxy A55",
      slug: "samsung-galaxy-a55",
      desc: "شاشة 6.6 بوصة، كود أربع كاميرات، بطارية كبيرة تدوم اليوم كله.",
      price: 1500000,
      imageAlt: "هاتف Samsung Galaxy A55",
      variants: [
        { sku: "SGA55-128", name: "128 جيجا", adjust: 0, stock: 5 },
        { sku: "SGA55-256", name: "256 جيجا", adjust: 200000, stock: 3 },
      ],
    },
    {
      cat: tabCat,
      name: "أبل iPad generación العاشرة",
      slug: "ipad-10th-gen",
      desc: "شاشة 10.9 بوصة، مناسب للمذاكرة والعمل الخفيف، بطارية طويلة.",
      price: 1200000,
      imageAlt: "iPad generation 10",
      variants: [
        { sku: "IP10-64", name: "64 جيجا واي فاي", adjust: 0, stock: 4 },
        { sku: "IP10-256", name: "256 جيجا واي فاي", adjust: 300000, stock: 2 },
      ],
    },
    {
      cat: accCat,
      name: "سماعات لاسلكية بلوتوث",
      slug: "wireless-earbuds",
      desc: "سماعات أذن لاسلكية مع غطاء شحن، صوت نقي وميكروفون للمكالمات.",
      price: 80000,
      imageAlt: "سماعات لاسلكية",
      variants: [
        { sku: "EW-BLK", name: "أسود", adjust: 0, stock: 10 },
        { sku: "EW-WHT", name: "أبيض", adjust: 0, stock: 10 },
      ],
    },
  ];

  const insSetting = db.prepare(
    `INSERT INTO store_settings (key, value_json) VALUES (?, ?)`,
  );
  insSetting.run("store_name", JSON.stringify("AutoVerse Store"));
  insSetting.run("shipping_fee_cents", JSON.stringify(5000));
  insSetting.run("low_stock_threshold", JSON.stringify(5));

  for (const p of products) {
    const prodId = Number(
      insProd.run(
        p.cat,
        p.name,
        p.slug,
        p.desc,
        p.price,
      ).lastInsertRowid,
    );
    insImg.run(prodId, placeholder, p.imageAlt);
    for (const v of p.variants) {
      insVar.run(prodId, v.sku, v.name, v.adjust, v.stock);
    }
  }

  console.log(`Seeded ${products.length} products with placeholder image: ${placeholder}`);
}

seed();
