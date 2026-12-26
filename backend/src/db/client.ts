import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { MIGRATIONS } from "./schema.js";

export type StoreDb = DatabaseSync;

export function openStoreDb(databasePath: string): StoreDb {
  mkdirSync(dirname(databasePath), { recursive: true });
  const db = new DatabaseSync(databasePath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec(MIGRATIONS);
  ensureOrderShippingColumns(db);
  ensureShippingIndexes(db);
  return db;
}

function ensureShippingIndexes(db: StoreDb): void {
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_shipments_order_id ON shipments(order_id);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_shipments_tracking ON shipments(tracking_number);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_orders_tracking ON orders(tracking_number);`);
}

function ensureOrderShippingColumns(db: StoreDb): void {
  const columns = db.prepare(`PRAGMA table_info(orders)`).all() as Array<{ name: string }>;
  const names = new Set(columns.map((column) => column.name));
  const additions: Array<[string, string]> = [
    ["governorate", "TEXT"],
    ["city", "TEXT"],
    ["shipping_provider", "TEXT"],
    ["tracking_number", "TEXT"],
    ["shipment_status", "TEXT"],
    ["discount_cents", "INTEGER NOT NULL DEFAULT 0"],
    ["coupon_code", "TEXT"],
  ];
  for (const [name, type] of additions) {
    if (!names.has(name)) {
      db.exec(`ALTER TABLE orders ADD COLUMN ${name} ${type}`);
    }
  }
}

export function transaction<T>(db: StoreDb, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore rollback failures
    }
    throw err;
  }
}

export function appendAudit(
  db: StoreDb,
  row: {
    actorTelegramId?: number | null;
    action: string;
    resourceType?: string | null;
    resourceId?: string | null;
    payload?: unknown;
  },
): void {
  db.prepare(
    `INSERT INTO audit_logs (actor_telegram_id, action, resource_type, resource_id, payload_json)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(
    row.actorTelegramId ?? null,
    row.action,
    row.resourceType ?? null,
    row.resourceId ?? null,
    row.payload ? JSON.stringify(row.payload) : null,
  );
}
