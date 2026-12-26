import { findGovernorate } from "../governorates.js";
import { carrierFetch, CarrierHttpError, readJson } from "../http.js";
import type { ShipperProfile } from "../shipper.js";
import type { ShipmentRequest, ShipmentResult } from "../types.js";

export type ImileConfig = {
  baseUrl: string;
  customerId: string;
  apiKey: string;
  shipper: ShipperProfile;
};

let cachedToken: { value: string; expiresAt: number } | null = null;

function envelope(config: ImileConfig, param: unknown, accessToken?: string) {
  return {
    customerId: config.customerId,
    sign: config.apiKey,
    signMethod: "SimpleKey",
    format: "json",
    version: "1.0.0",
    timestamp: Date.now(),
    timeZone: "+2",
    accessToken,
    param,
  };
}

async function getToken(config: ImileConfig): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 30_000) {
    return cachedToken.value;
  }
  const response = await carrierFetch(`${config.baseUrl.replace(/\/+$/, "")}/auth/accessToken/grant`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(envelope(config, { grantType: "clientCredential" })),
  });
  const body = (await readJson(response)) as {
    code?: string | number;
    message?: string;
    data?: { accessToken?: string; expiresIn?: number };
  } | null;
  if (!response.ok || !body?.data?.accessToken) {
    throw new CarrierHttpError(body?.message || "imile_auth_failed", response.status, JSON.stringify(body));
  }
  cachedToken = {
    value: body.data.accessToken,
    expiresAt: Date.now() + (body.data.expiresIn ?? 7200) * 1000,
  };
  return body.data.accessToken;
}

export async function createImileShipment(
  config: ImileConfig,
  request: ShipmentRequest,
): Promise<ShipmentResult> {
  const destination = findGovernorate(request.governorate);
  if (!destination) throw new Error("governorate_not_supported");
  const token = await getToken(config);
  const response = await carrierFetch(`${config.baseUrl.replace(/\/+$/, "")}/client/order/createB2cOrder`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(
      envelope(
        config,
        {
          orderCode: request.orderNumber,
          orderType: "100",
          deliveryType: "Delivery",
          consignor: config.shipper.name,
          consignorContact: config.shipper.name,
          consignorPhone: config.shipper.phone,
          consignorCountry: config.shipper.country === "EG" ? "EGY" : config.shipper.country,
          consignorCity: config.shipper.city,
          consignorAddress: config.shipper.address,
          consigneeContact: request.customerName,
          consigneePhone: request.customerPhone,
          consigneeCountry: destination.imileCountry,
          consigneeProvince: destination.nameEn,
          consigneeCity: request.city || destination.nameEn,
          consigneeAddress: request.address,
          paymentMethod: 200,
          goodsValue: request.codEgp,
          collectingMoney: request.codEgp,
          totalCount: request.itemsCount,
          totalWeight: 1,
          skuName: request.description.slice(0, 100),
          currency: "Local",
          skuDetailList: [
            {
              skuName: request.description.slice(0, 100),
              skuQty: request.itemsCount,
              skuGoodsValue: request.codEgp,
            },
          ],
        },
        token,
      ),
    ),
  });
  const body = (await readJson(response)) as {
    code?: string | number;
    message?: string;
    data?: { expressNo?: string; waybillNo?: string };
  } | null;
  const tracking = body?.data?.expressNo || body?.data?.waybillNo;
  if (!response.ok || String(body?.code) !== "200" || !tracking) {
    throw new CarrierHttpError(body?.message || "imile_create_failed", response.status, JSON.stringify(body));
  }
  return {
    provider: "imile",
    providerShipmentId: tracking,
    trackingNumber: tracking,
    status: "created",
    raw: body,
  };
}

export function resetImileTokenCache(): void {
  cachedToken = null;
}
