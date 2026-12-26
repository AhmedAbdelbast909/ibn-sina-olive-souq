import type { ShipmentRequest, ShipmentResult } from "../types.js";

export function createManualShipment(request: ShipmentRequest, trackingNumber?: string): ShipmentResult {
  const tracking = trackingNumber?.trim() || `MAN-${request.orderNumber}`;
  return {
    provider: "manual",
    providerShipmentId: tracking,
    trackingNumber: tracking,
    status: "created",
    raw: { trackingNumber: tracking },
  };
}
