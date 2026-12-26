import { findGovernorate } from "../governorates.js";
import { carrierFetch, CarrierHttpError, readJson } from "../http.js";
import type { ShipperProfile } from "../shipper.js";
import type { ShipmentRequest, ShipmentResult } from "../types.js";

export type AyMakanConfig = {
  baseUrl: string;
  apiToken: string;
  shipper: ShipperProfile;
};

export async function createAyMakanShipment(
  config: AyMakanConfig,
  request: ShipmentRequest,
): Promise<ShipmentResult> {
  const destination = findGovernorate(request.governorate);
  if (!destination || destination.country !== "SA") {
    throw new Error("aymakan_saudi_only");
  }
  const response = await carrierFetch(`${config.baseUrl.replace(/\/+$/, "")}/shipping/create`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: config.apiToken,
    },
    body: JSON.stringify({
      requested_by: config.shipper.name,
      declared_value: request.codEgp,
      declared_value_currency: "SAR",
      reference: request.orderNumber,
      service_type: "ONP",
      is_cod: 1,
      cod_amount: request.codEgp,
      currency: "SAR",
      delivery_name: request.customerName,
      delivery_city: request.city || destination.nameEn,
      delivery_address: request.address,
      delivery_country: "SA",
      delivery_phone: request.customerPhone,
      delivery_description: request.description.slice(0, 100),
      collection_name: config.shipper.name,
      collection_city: config.shipper.city,
      collection_address: config.shipper.address,
      collection_country: "SA",
      collection_phone: config.shipper.phone,
      weight: 1,
      pieces: 1,
      items_count: request.itemsCount,
    }),
  });
  const body = (await readJson(response)) as {
    success?: boolean;
    shipping?: { tracking_number?: string };
    message?: string;
  } | null;
  if (!response.ok || !body?.shipping?.tracking_number) {
    throw new CarrierHttpError(body?.message || "aymakan_create_failed", response.status, JSON.stringify(body));
  }
  return {
    provider: "aymakan",
    providerShipmentId: body.shipping.tracking_number,
    trackingNumber: body.shipping.tracking_number,
    status: "created",
    raw: body,
  };
}
