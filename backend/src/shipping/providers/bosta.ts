import { findGovernorate } from "../governorates.js";
import { carrierFetch, CarrierHttpError, readJson } from "../http.js";
import type { ShipmentRequest, ShipmentResult, TrackingUpdate } from "../types.js";

const BOSTA_STATE_MAP: Record<number, { status: string; orderStatus?: TrackingUpdate["orderStatus"] }> = {
  10: { status: "created" },
  20: { status: "in_progress" },
  21: { status: "picked_up", orderStatus: "shipped" },
  24: { status: "in_transit", orderStatus: "shipped" },
  30: { status: "in_transit", orderStatus: "shipped" },
  41: { status: "out_for_delivery", orderStatus: "shipped" },
  45: { status: "delivered", orderStatus: "delivered" },
  46: { status: "returned" },
  47: { status: "exception" },
  48: { status: "terminated", orderStatus: "cancelled" },
  49: { status: "cancelled", orderStatus: "cancelled" },
  100: { status: "lost" },
  101: { status: "damaged" },
};

export type BostaConfig = {
  apiKey: string;
  baseUrl: string;
  webhookUrl?: string;
  webhookSecret?: string;
};

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/);
  return {
    firstName: parts[0] || "عميل",
    lastName: parts.slice(1).join(" ") || "المتجر",
  };
}

function firstLine(address: string, city: string, governorate: string): string {
  const line = `${address} ${city} ${governorate}`.trim();
  return line.length > 5 ? line : `${line} عنوان`;
}

export async function createBostaShipment(
  config: BostaConfig,
  request: ShipmentRequest,
): Promise<ShipmentResult> {
  const governorate = findGovernorate(request.governorate);
  if (!governorate) {
    throw new Error("governorate_not_supported");
  }
  if (governorate.country !== "EG" || !governorate.dropOffAvailable) {
    throw new Error("bosta_coverage_unavailable");
  }
  if (request.codEgp > 30000) {
    throw new Error("bosta_cod_limit");
  }

  const names = splitName(request.customerName);
  const payload: Record<string, unknown> = {
    type: 10,
    cod: request.codEgp,
    businessReference: request.orderNumber,
    notes: request.notes ?? undefined,
    receiver: {
      firstName: names.firstName,
      lastName: names.lastName,
      phone: request.customerPhone,
    },
    dropOffAddress: {
      city: governorate.nameEn,
      cityId: governorate.bostaCityId,
      districtName: request.city,
      firstLine: firstLine(request.address, request.city, request.governorate),
    },
    specs: {
      packageType: "SMALL",
      packageDetails: {
        itemsCount: request.itemsCount,
        description: request.description.slice(0, 200),
      },
    },
  };

  if (config.webhookUrl) {
    payload.webhookUrl = config.webhookUrl;
    if (config.webhookSecret) {
      payload.webhookCustomHeaders = { Authorization: config.webhookSecret };
    }
  }

  const response = await carrierFetch(`${config.baseUrl.replace(/\/+$/, "")}/api/v2/deliveries?apiVersion=1`, {
    method: "POST",
    headers: {
      Authorization: config.apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const body = (await readJson(response)) as {
    success?: boolean;
    message?: string;
    data?: { _id?: string; trackingNumber?: string | number; state?: { value?: string } };
  } | null;

  if (!response.ok || body?.success === false || !body?.data?.trackingNumber) {
    throw new CarrierHttpError(
      body?.message || "bosta_create_failed",
      response.status,
      JSON.stringify(body),
    );
  }

  return {
    provider: "bosta",
    providerShipmentId: body.data._id ?? null,
    trackingNumber: String(body.data.trackingNumber),
    status: body.data.state?.value ?? "created",
    raw: body,
  };
}

export function parseBostaWebhook(payload: Record<string, unknown>): TrackingUpdate | null {
  const tracking = payload.trackingNumber;
  if (tracking === undefined || tracking === null) return null;
  const state = Number(payload.state);
  const mapped = BOSTA_STATE_MAP[state] ?? { status: `state_${state}` };
  return {
    trackingNumber: String(tracking),
    providerShipmentId: typeof payload._id === "string" ? payload._id : null,
    status: mapped.status,
    orderStatus: mapped.orderStatus ?? null,
    raw: payload,
  };
}
