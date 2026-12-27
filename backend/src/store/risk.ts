import type { StoreDb } from "../db/client.js";
import { findGovernorate, type DestinationCountry } from "../shipping/governorates.js";

const PHONE_BY_COUNTRY: Record<DestinationCountry, RegExp> = {
  EG: /^01[0125][0-9]{8}$/,
  SA: /^05[0-9]{8}$/,
  AE: /^05[0-9]{8}$/,
  KW: /^[569][0-9]{7}$/,
  QA: /^[3567][0-9]{7}$/,
  BH: /^[36][0-9]{7}$/,
  OM: /^[79][0-9]{7}$/,
};

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function isValidPhone(phone: string, country: DestinationCountry = "EG"): boolean {
  return PHONE_BY_COUNTRY[country].test(normalizePhone(phone));
}

export function assertCheckoutAllowed(
  db: StoreDb,
  input: { phone: string; address?: string | null; customerName: string; governorate?: string | null },
): string {
  const phone = normalizePhone(input.phone);
  const destination = input.governorate ? findGovernorate(input.governorate) : undefined;
  const country = destination?.country ?? "EG";
  if (!isValidPhone(phone, country)) throw new Error("phone_invalid");
  if (!input.customerName.trim() || input.customerName.trim().length < 3) {
    throw new Error("customer_name_invalid");
  }
  if (!input.address || input.address.trim().length < 8) {
    throw new Error("address_too_short");
  }

  const blocked = db.prepare(`SELECT phone FROM blocked_phones WHERE phone = ?`).get(phone);
  if (blocked) throw new Error("phone_blocked");

  const recent = db.prepare(
    `SELECT COUNT(*) AS n FROM orders
     WHERE customer_phone = ? AND created_at >= datetime('now', '-1 day')`,
  ).get(phone) as { n: number };
  if (Number(recent.n) >= 3) throw new Error("too_many_orders");

  const open = db.prepare(
    `SELECT COUNT(*) AS n FROM orders
     WHERE customer_phone = ? AND status IN ('pending', 'confirmed', 'preparing')`,
  ).get(phone) as { n: number };
  if (Number(open.n) >= 2) throw new Error("open_orders_limit");

  return phone;
}

export function blockPhone(db: StoreDb, phone: string, reason?: string): void {
  db.prepare(
    `INSERT INTO blocked_phones (phone, reason) VALUES (?, ?)
     ON CONFLICT(phone) DO UPDATE SET reason = excluded.reason`,
  ).run(normalizePhone(phone), reason ?? null);
}

export function unblockPhone(db: StoreDb, phone: string): void {
  db.prepare(`DELETE FROM blocked_phones WHERE phone = ?`).run(normalizePhone(phone));
}

export function listBlockedPhones(db: StoreDb): Array<{ phone: string; reason: string | null }> {
  return db.prepare(`SELECT phone, reason FROM blocked_phones ORDER BY created_at DESC`).all() as Array<{
    phone: string;
    reason: string | null;
  }>;
}
