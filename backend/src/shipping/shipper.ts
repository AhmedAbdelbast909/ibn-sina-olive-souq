import type { AppConfig } from "../config.js";

export type ShipperProfile = {
  name: string;
  phone: string;
  address: string;
  city: string;
  governorate: string;
  country: string;
};

export function shipperFromConfig(config: AppConfig): ShipperProfile {
  return {
    name: config.SHIPPER_NAME || config.STORE_NAME,
    phone: config.SHIPPER_PHONE || config.STORE_PHONE || "01000000000",
    address: config.SHIPPER_ADDRESS || "عنوان المتجر",
    city: config.SHIPPER_CITY || "القاهرة",
    governorate: config.SHIPPER_GOVERNORATE || "القاهرة",
    country: config.SHIPPER_COUNTRY || "EG",
  };
}
