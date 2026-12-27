import type { StoreDb } from "../db/client.js";

export type Coupon = {
  id: number;
  code: string;
  kind: "percent" | "fixed";
  value: number;
  min_subtotal_cents: number;
  max_uses: number | null;
  used_count: number;
  active: boolean;
  expires_at: string | null;
};

function mapCoupon(row: Record<string, unknown>): Coupon {
  return {
    id: Number(row.id),
    code: String(row.code),
    kind: row.kind === "fixed" ? "fixed" : "percent",
    value: Number(row.value),
    min_subtotal_cents: Number(row.min_subtotal_cents),
    max_uses: row.max_uses == null ? null : Number(row.max_uses),
    used_count: Number(row.used_count),
    active: Number(row.active) === 1,
    expires_at: (row.expires_at as string | null) ?? null,
  };
}

export function normalizeCouponCode(code: string): string {
  return code.trim().toUpperCase();
}

export function getCoupon(db: StoreDb, code: string): Coupon | null {
  const row = db.prepare(`SELECT * FROM coupons WHERE code = ?`).get(normalizeCouponCode(code)) as
    | Record<string, unknown>
    | undefined;
  return row ? mapCoupon(row) : null;
}

export function listCoupons(db: StoreDb): Coupon[] {
  return (db.prepare(`SELECT * FROM coupons ORDER BY id DESC`).all() as Record<string, unknown>[]).map(mapCoupon);
}

export function createCoupon(
  db: StoreDb,
  input: {
    code: string;
    kind: "percent" | "fixed";
    value: number;
    minSubtotalCents?: number;
    maxUses?: number | null;
  },
): Coupon {
  const code = normalizeCouponCode(input.code);
  if (!code) throw new Error("coupon_code_required");
  if (!Number.isInteger(input.value) || input.value <= 0) throw new Error("coupon_value_invalid");
  if (input.kind === "percent" && input.value > 90) throw new Error("coupon_percent_too_high");
  db.prepare(
    `INSERT INTO coupons (code, kind, value, min_subtotal_cents, max_uses, active)
     VALUES (?, ?, ?, ?, ?, 1)`,
  ).run(code, input.kind, input.value, input.minSubtotalCents ?? 0, input.maxUses ?? null);
  const coupon = getCoupon(db, code);
  if (!coupon) throw new Error("coupon_create_failed");
  return coupon;
}

export function quoteCoupon(db: StoreDb, code: string, subtotalCents: number): { coupon: Coupon; discount_cents: number } {
  const coupon = getCoupon(db, code);
  if (!coupon || !coupon.active) throw new Error("coupon_invalid");
  if (coupon.expires_at && Date.parse(coupon.expires_at) < Date.now()) throw new Error("coupon_expired");
  if (coupon.max_uses != null && coupon.used_count >= coupon.max_uses) throw new Error("coupon_exhausted");
  if (subtotalCents < coupon.min_subtotal_cents) throw new Error("coupon_min_subtotal");
  const discount =
    coupon.kind === "percent"
      ? Math.floor((subtotalCents * coupon.value) / 100)
      : Math.min(coupon.value, subtotalCents);
  return { coupon, discount_cents: discount };
}

export function setCouponActive(db: StoreDb, code: string, active: boolean): Coupon | null {
  db.prepare(`UPDATE coupons SET active = ? WHERE code = ?`).run(active ? 1 : 0, normalizeCouponCode(code));
  return getCoupon(db, code);
}

export function consumeCoupon(db: StoreDb, code: string): void {
  const result = db.prepare(
    `UPDATE coupons
     SET used_count = used_count + 1
     WHERE code = ? AND active = 1 AND (max_uses IS NULL OR used_count < max_uses)`,
  ).run(normalizeCouponCode(code));
  if (Number(result.changes) !== 1) throw new Error("coupon_exhausted");
}

export function restoreCoupon(db: StoreDb, code: string): void {
  db.prepare(
    `UPDATE coupons SET used_count = CASE WHEN used_count > 0 THEN used_count - 1 ELSE 0 END WHERE code = ?`,
  ).run(normalizeCouponCode(code));
}
