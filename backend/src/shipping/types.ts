export const SHIPPING_PROVIDER_IDS = [
  "manual",
  "bosta",
  "mylerz",
  "aramex",
  "jtexpress",
  "shipblu",
  "turbo",
  "imile",
  "smsa",
  "naqel",
  "aymakan",
  "zajil",
  "egyptpost",
  "r2s",
  "sprint",
  "wassel",
  "movex",
] as const;

export type ShippingProviderId = (typeof SHIPPING_PROVIDER_IDS)[number];

export function isShippingProviderId(value: string): value is ShippingProviderId {
  return (SHIPPING_PROVIDER_IDS as readonly string[]).includes(value);
}

export type ShipmentRequest = {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  governorate: string;
  city: string;
  address: string;
  notes?: string | null;
  itemsCount: number;
  description: string;
  codEgp: number;
};

export type ShipmentResult = {
  provider: ShippingProviderId;
  providerShipmentId: string | null;
  trackingNumber: string;
  status: string;
  raw: unknown;
};

export type TrackingUpdate = {
  trackingNumber: string;
  providerShipmentId?: string | null;
  status: string;
  orderStatus?: "shipped" | "delivered" | "cancelled" | null;
  raw: unknown;
};
