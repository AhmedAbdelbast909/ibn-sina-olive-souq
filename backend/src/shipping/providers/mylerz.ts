import { findGovernorate } from "../governorates.js";
import { carrierFetch, CarrierHttpError, readJson } from "../http.js";
import type { ShipmentRequest, ShipmentResult } from "../types.js";

export type MylerzConfig = {
  baseUrl: string;
  username: string;
  password: string;
  warehouseName?: string;
};

let cachedToken: { value: string; expiresAt: number } | null = null;

async function getToken(config: MylerzConfig): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 30_000) {
    return cachedToken.value;
  }
  const body = new URLSearchParams({
    username: config.username,
    password: config.password,
    grant_type: "password",
  });
  const response = await carrierFetch(`${config.baseUrl.replace(/\/+$/, "")}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const json = (await readJson(response)) as { access_token?: string; expires_in?: number } | null;
  if (!response.ok || !json?.access_token) {
    throw new CarrierHttpError("mylerz_auth_failed", response.status, JSON.stringify(json));
  }
  cachedToken = {
    value: json.access_token,
    expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
  };
  return json.access_token;
}

export async function createMylerzShipment(
  config: MylerzConfig,
  request: ShipmentRequest,
): Promise<ShipmentResult> {
  const destination = findGovernorate(request.governorate);
  if (!destination || destination.country !== "EG") {
    throw new Error("mylerz_egypt_only");
  }
  const token = await getToken(config);
  const payload = [
    {
      Package_Serial: 1,
      Description: request.description.slice(0, 1000),
      Total_Weight: 1,
      Service_Type: "DTD",
      Service: "ND",
      Service_Category: "DELIVERY",
      Payment_Type: "COD",
      COD_Value: String(request.codEgp),
      Special_Notes: request.notes ?? "",
      Customer_Name: request.customerName,
      Mobile_No: request.customerPhone,
      Street: request.address,
      City: request.governorate,
      Neighborhood: request.city,
      Country: "Egypt",
      Currency: "EGP",
      Reference: request.orderNumber,
      WarehouseName: config.warehouseName || undefined,
      Pieces: [{ pieceNo: 1, Weight: 1, Quantity: request.itemsCount }],
    },
  ];

  const response = await carrierFetch(`${config.baseUrl.replace(/\/+$/, "")}/api/Orders/AddOrders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const json = (await readJson(response)) as {
    IsErrorState?: boolean;
    ErrorDescription?: string;
    Value?: { Packages?: Array<{ BarCode?: string; Status?: string; ErrorMessage?: string }> };
  } | null;

  const pack = json?.Value?.Packages?.[0];
  if (!response.ok || json?.IsErrorState || !pack?.BarCode) {
    throw new CarrierHttpError(
      pack?.ErrorMessage || json?.ErrorDescription || "mylerz_create_failed",
      response.status,
      JSON.stringify(json),
    );
  }

  return {
    provider: "mylerz",
    providerShipmentId: pack.BarCode,
    trackingNumber: pack.BarCode,
    status: pack.Status ?? "created",
    raw: json,
  };
}

export function resetMylerzTokenCache(): void {
  cachedToken = null;
}
