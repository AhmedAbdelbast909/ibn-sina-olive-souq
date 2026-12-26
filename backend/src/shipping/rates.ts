import type { StoreDb } from "../db/client.js";
import { defaultFeeForGovernorate, findGovernorate, GOVERNORATES } from "./governorates.js";

export type ShippingQuote = {
  governorate: string;
  fee_cents: number;
  free: boolean;
  eta_days: string;
};

const ETA: Record<string, string> = {
  cairo: "1-2 أيام",
  alex: "2-3 أيام",
  delta: "2-4 أيام",
  canal: "2-4 أيام",
  upper: "3-5 أيام",
  remote: "4-7 أيام",
  gulf: "5-10 أيام",
};

export function listGovernorates() {
  return GOVERNORATES.map((item) => ({
    name: item.nameAr,
    country: item.country,
    drop_off_available: item.dropOffAvailable,
  }));
}

export function quoteShipping(
  db: StoreDb,
  governorateName: string,
  subtotalCents: number,
  fallbackFeeCents: number,
  freeShippingThresholdCents: number,
): ShippingQuote {
  const governorate = findGovernorate(governorateName);
  if (!governorate) {
    throw new Error("governorate_required");
  }

  const stored = db.prepare(`SELECT value_json FROM store_settings WHERE key = ?`).get(
    `shipping_fee_${governorate.nameAr}`,
  ) as { value_json: string } | undefined;
  const storedFee = stored ? Number(JSON.parse(stored.value_json)) : NaN;
  const fee = Number.isFinite(storedFee)
    ? storedFee
    : defaultFeeForGovernorate(governorate.nameAr, fallbackFeeCents);
  const free = freeShippingThresholdCents > 0 && subtotalCents >= freeShippingThresholdCents;

  return {
    governorate: governorate.nameAr,
    fee_cents: free ? 0 : fee,
    free,
    eta_days: ETA[governorate.zone],
  };
}
