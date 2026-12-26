import type { AppConfig } from "../config.js";
import type { ShippingProviderId } from "./types.js";

export type CarrierRegion = "egypt" | "gulf" | "both";
export type CarrierMode = "api" | "account";

export type CarrierInfo = {
  id: ShippingProviderId;
  nameAr: string;
  region: CarrierRegion;
  mode: CarrierMode;
  configured: boolean;
};

function has(...values: Array<string | undefined>): boolean {
  return values.every((value) => Boolean(value && value.trim()));
}

export function isCarrierConfigured(config: AppConfig, id: ShippingProviderId): boolean {
  switch (id) {
    case "manual":
      return true;
    case "bosta":
      return has(config.BOSTA_API_KEY);
    case "mylerz":
      return has(config.MYLERZ_USERNAME, config.MYLERZ_PASSWORD);
    case "aramex":
      return has(
        config.ARAMEX_USERNAME,
        config.ARAMEX_PASSWORD,
        config.ARAMEX_ACCOUNT_NUMBER,
        config.ARAMEX_ACCOUNT_PIN,
        config.ARAMEX_ACCOUNT_ENTITY,
        config.ARAMEX_ACCOUNT_COUNTRY,
      );
    case "jtexpress":
      return has(
        config.JTEXPRESS_API_ACCOUNT,
        config.JTEXPRESS_PRIVATE_KEY,
        config.JTEXPRESS_CUSTOMER_CODE,
        config.JTEXPRESS_CUSTOMER_PASSWORD,
      );
    case "shipblu":
      return has(config.SHIPBLU_API_KEY);
    case "turbo":
      return has(config.TURBO_AUTH_KEY);
    case "imile":
      return has(config.IMILE_CUSTOMER_ID, config.IMILE_API_KEY);
    case "smsa":
      return has(config.SMSA_PASSKEY);
    case "naqel":
      return has(config.NAQEL_CLIENT_ID, config.NAQEL_PASSWORD);
    case "aymakan":
      return has(config.AYMAKAN_API_TOKEN);
    case "zajil":
      return has(config.ZAJIL_API_KEY, config.ZAJIL_CUSTOMER_ID);
    case "egyptpost":
    case "r2s":
    case "sprint":
    case "wassel":
    case "movex":
      return true;
    default:
      return false;
  }
}

const CARRIERS: Array<Omit<CarrierInfo, "configured">> = [
  { id: "manual", nameAr: "شحن يدوي", region: "both", mode: "account" },
  { id: "bosta", nameAr: "بوسطة", region: "egypt", mode: "api" },
  { id: "mylerz", nameAr: "مايلرز", region: "egypt", mode: "api" },
  { id: "aramex", nameAr: "أرامكس", region: "both", mode: "api" },
  { id: "jtexpress", nameAr: "جي آند تي", region: "egypt", mode: "api" },
  { id: "shipblu", nameAr: "شيب بلو", region: "egypt", mode: "api" },
  { id: "turbo", nameAr: "تيربو", region: "egypt", mode: "api" },
  { id: "imile", nameAr: "آي مايل", region: "both", mode: "api" },
  { id: "smsa", nameAr: "سمسا", region: "gulf", mode: "api" },
  { id: "naqel", nameAr: "ناقل", region: "gulf", mode: "api" },
  { id: "aymakan", nameAr: "أي مكان", region: "gulf", mode: "api" },
  { id: "zajil", nameAr: "زاجل", region: "gulf", mode: "api" },
  { id: "egyptpost", nameAr: "البريد المصري / وصّلها", region: "egypt", mode: "account" },
  { id: "r2s", nameAr: "آر تو إس", region: "egypt", mode: "account" },
  { id: "sprint", nameAr: "سبرنت", region: "egypt", mode: "account" },
  { id: "wassel", nameAr: "وصّل", region: "egypt", mode: "account" },
  { id: "movex", nameAr: "موفكس", region: "egypt", mode: "account" },
];

export function listCarriers(config: AppConfig): CarrierInfo[] {
  return CARRIERS.map((carrier) => ({
    ...carrier,
    configured: isCarrierConfigured(config, carrier.id),
  }));
}

export function carrierNameAr(id: ShippingProviderId): string {
  return CARRIERS.find((item) => item.id === id)?.nameAr ?? id;
}
