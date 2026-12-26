import { findGovernorate } from "../governorates.js";
import { carrierFetch, CarrierHttpError, readJson } from "../http.js";
import type { ShipperProfile } from "../shipper.js";
import type { ShipmentRequest, ShipmentResult } from "../types.js";

export type ZajilConfig = {
  baseUrl: string;
  apiKey: string;
  customerId: string;
  environment: string;
  allowCod: boolean;
  shipper: ShipperProfile;
};

async function zajilCities(config: ZajilConfig): Promise<Array<{ id: number; name: string }>> {
  const response = await carrierFetch(`${config.baseUrl.replace(/\/+$/, "")}/api/cities`, {
    headers: { Authorization: config.apiKey },
  });
  const body = await readJson(response);
  if (!response.ok || !Array.isArray(body)) {
    throw new CarrierHttpError("zajil_cities_failed", response.status, JSON.stringify(body));
  }
  return body as Array<{ id: number; name: string }>;
}

function matchCity(cities: Array<{ id: number; name: string }>, ...needles: string[]): number {
  for (const needle of needles) {
    const found = cities.find((city) => city.name.toLowerCase().includes(needle.toLowerCase()));
    if (found) return found.id;
  }
  throw new Error("zajil_city_unmapped");
}

export async function createZajilShipment(
  config: ZajilConfig,
  request: ShipmentRequest,
): Promise<ShipmentResult> {
  const destination = findGovernorate(request.governorate);
  if (!destination || destination.country !== "SA") {
    throw new Error("zajil_saudi_only");
  }
  if (!config.allowCod) {
    throw new Error("zajil_cod_disabled");
  }
  const cities = await zajilCities(config);
  const receiverCity = matchCity(cities, request.city, destination.nameEn, destination.nameAr);
  const senderCity = matchCity(cities, config.shipper.city, config.shipper.governorate);
  const response = await carrierFetch(`${config.baseUrl.replace(/\/+$/, "")}/api/shipment/create`, {
    method: "POST",
    headers: {
      Authorization: config.apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      referenceNo: request.orderNumber,
      customerId: Number(config.customerId),
      receiverPhoneNumber: request.customerPhone,
      receiverName: request.customerName,
      receiverCity,
      ReceiverAddress: request.address,
      shipmentDescription: request.description.slice(0, 100),
      actualWeight: 1,
      paymentType: 1,
      deliveryService: true,
      totalPieces: 1,
      shipmentValue: request.codEgp,
      opsServiceType: 1,
      totalAmountToPaid: request.codEgp,
      senderPhoneNumber: config.shipper.phone,
      senderName: config.shipper.name,
      senderCity,
      sameDay: 0,
      environment: config.environment,
    }),
  });
  const body = (await readJson(response)) as {
    status?: string;
    refNo?: string;
    message?: string;
  } | null;
  if (!response.ok || body?.status === "Failure" || !body?.refNo) {
    throw new CarrierHttpError(body?.message || "zajil_create_failed", response.status, JSON.stringify(body));
  }
  return {
    provider: "zajil",
    providerShipmentId: body.refNo,
    trackingNumber: body.refNo,
    status: "created",
    raw: body,
  };
}
