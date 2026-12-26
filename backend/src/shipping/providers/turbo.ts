import { findGovernorate } from "../governorates.js";
import { carrierFetch, CarrierHttpError, readJson } from "../http.js";
import type { ShipperProfile } from "../shipper.js";
import type { ShipmentRequest, ShipmentResult } from "../types.js";

export type TurboConfig = {
  baseUrl: string;
  authKey: string;
  mainClientCode?: string;
  secondClient?: string;
  shipper: ShipperProfile;
};

export async function createTurboShipment(
  config: TurboConfig,
  request: ShipmentRequest,
): Promise<ShipmentResult> {
  const destination = findGovernorate(request.governorate);
  if (!destination || destination.country !== "EG") {
    throw new Error("turbo_egypt_only");
  }
  const response = await carrierFetch(`${config.baseUrl.replace(/\/+$/, "")}/add-order`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      authentication_key: config.authKey,
      main_client_code: config.mainClientCode,
      second_client: config.secondClient,
      receiver: request.customerName,
      phone1: request.customerPhone,
      phone2: "",
      api_followup_phone: config.shipper.phone,
      government: destination.nameAr,
      area: request.city,
      address: request.address,
      notes: request.notes ?? "",
      invoice_number: request.orderNumber,
      order_summary: request.description.slice(0, 200),
      amount_to_be_collected: request.codEgp,
      return_amount: 0,
      is_order: 0,
      return_summary: "",
      can_open: 1,
    }),
  });
  const body = (await readJson(response)) as {
    success?: boolean | number;
    result?: { code?: string; bar_code?: string };
    message?: string;
  } | null;
  const tracking = body?.result?.bar_code || body?.result?.code;
  if (!response.ok || body?.success === false || body?.success === 0 || !tracking) {
    throw new CarrierHttpError(body?.message || "turbo_create_failed", response.status, JSON.stringify(body));
  }
  return {
    provider: "turbo",
    providerShipmentId: body?.result?.code ?? tracking,
    trackingNumber: tracking,
    status: "created",
    raw: body,
  };
}
