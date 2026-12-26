import { findGovernorate } from "../governorates.js";
import { carrierFetch, CarrierHttpError, readJson } from "../http.js";
import type { ShipmentRequest, ShipmentResult } from "../types.js";

export type ShipBluConfig = {
  apiKey: string;
  baseUrl: string;
  zoneId?: string;
};

async function shipbluGet(config: ShipBluConfig, path: string): Promise<unknown> {
  const response = await carrierFetch(`${config.baseUrl.replace(/\/+$/, "")}${path}`, {
    headers: { Authorization: `Api-Key ${config.apiKey}` },
  });
  const body = await readJson(response);
  if (!response.ok) {
    throw new CarrierHttpError("shipblu_lookup_failed", response.status, JSON.stringify(body));
  }
  return body;
}

function asList(body: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(body)) return body as Array<Record<string, unknown>>;
  if (body && typeof body === "object" && Array.isArray((body as { results?: unknown }).results)) {
    return (body as { results: Array<Record<string, unknown>> }).results;
  }
  return [];
}

function matchesName(value: unknown, needle: string): boolean {
  return typeof value === "string" && value.toLowerCase().includes(needle.toLowerCase());
}

async function resolveZoneId(config: ShipBluConfig, request: ShipmentRequest): Promise<number> {
  if (config.zoneId && Number.isFinite(Number(config.zoneId))) {
    return Number(config.zoneId);
  }
  const destination = findGovernorate(request.governorate);
  if (!destination || destination.country !== "EG") {
    throw new Error("shipblu_egypt_only");
  }
  const governorates = asList(await shipbluGet(config, "/governorates/"));
  const governorate = governorates.find(
    (item) => matchesName(item.name, destination.nameAr) || matchesName(item.name, destination.nameEn),
  );
  if (!governorate?.id) throw new Error("shipblu_governorate_unmapped");
  const cities = asList(await shipbluGet(config, `/governorates/${governorate.id}/cities/`));
  const city =
    cities.find((item) => matchesName(item.name, request.city)) ??
    cities[0];
  if (!city?.id) throw new Error("shipblu_city_unmapped");
  const zones = asList(await shipbluGet(config, `/cities/${city.id}/zones/`));
  const zone = zones.find((item) => matchesName(item.name, request.city)) ?? zones[0];
  if (!zone?.id) throw new Error("shipblu_zone_unmapped");
  return Number(zone.id);
}

export async function createShipBluShipment(
  config: ShipBluConfig,
  request: ShipmentRequest,
): Promise<ShipmentResult> {
  const zone = await resolveZoneId(config, request);
  const line1 = request.address.trim().length >= 5 ? request.address.trim() : `${request.address} عنوان`;
  const response = await carrierFetch(`${config.baseUrl.replace(/\/+$/, "")}/delivery-orders/`, {
    method: "POST",
    headers: {
      Authorization: `Api-Key ${config.apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": request.orderNumber,
    },
    body: JSON.stringify({
      customer: {
        full_name: request.customerName,
        phone: request.customerPhone,
        address: {
          line_1: line1,
          line_2: `${request.city} ${request.governorate}`.trim() || "تفاصيل العنوان",
          zone,
        },
      },
      packages: [{ package_size: 1, description: request.description.slice(0, 100) }],
      cash_amount: request.codEgp,
      declared_value: request.codEgp,
      merchant_order_reference: request.orderNumber,
      order_notes: request.notes ?? "",
    }),
  });
  const body = (await readJson(response)) as {
    id?: number;
    tracking_number?: string;
    status?: string;
    detail?: string;
  } | null;
  if (!response.ok || !body?.tracking_number) {
    throw new CarrierHttpError(body?.detail || "shipblu_create_failed", response.status, JSON.stringify(body));
  }
  return {
    provider: "shipblu",
    providerShipmentId: body.id ? String(body.id) : body.tracking_number,
    trackingNumber: body.tracking_number,
    status: body.status ?? "created",
    raw: body,
  };
}
