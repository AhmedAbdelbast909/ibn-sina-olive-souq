import type { ShipmentRequest, ShipmentResult, ShippingProviderId } from "../types.js";

export function createAccountShipment(
  provider: ShippingProviderId,
  request: ShipmentRequest,
  trackingNumber?: string,
): ShipmentResult {
  const tracking = trackingNumber?.trim();
  if (!tracking) {
    throw new Error(`${provider}_tracking_required`);
  }
  return {
    provider,
    providerShipmentId: tracking,
    trackingNumber: tracking,
    status: "created",
    raw: { trackingNumber: tracking, provider },
  };
}
