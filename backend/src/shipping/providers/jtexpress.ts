import { createHash } from "node:crypto";
import { findGovernorate } from "../governorates.js";
import { carrierFetch, CarrierHttpError, readJson } from "../http.js";
import type { ShipperProfile } from "../shipper.js";
import type { ShipmentRequest, ShipmentResult } from "../types.js";

export type JtExpressConfig = {
  baseUrl: string;
  apiAccount: string;
  privateKey: string;
  customerCode: string;
  customerPassword: string;
  shipper: ShipperProfile;
};

function md5(value: string): string {
  return createHash("md5").update(value, "utf8").digest("hex");
}

function digest(bizContent: string, privateKey: string): string {
  return Buffer.from(md5(bizContent + privateKey), "utf8").toString("base64");
}

function businessDigest(config: JtExpressConfig): string {
  const hashedPwd = md5(`${config.customerPassword}jadada236t2`).toUpperCase();
  return Buffer.from(md5(config.customerCode + hashedPwd + config.privateKey), "utf8").toString("base64");
}

export async function createJtExpressShipment(
  config: JtExpressConfig,
  request: ShipmentRequest,
): Promise<ShipmentResult> {
  const destination = findGovernorate(request.governorate);
  if (!destination || destination.country !== "EG") {
    throw new Error("jtexpress_egypt_only");
  }
  const biz = {
    customerCode: config.customerCode,
    digest: businessDigest(config),
    txlogisticId: request.orderNumber,
    expressType: "EZ",
    orderType: "1",
    serviceType: "01",
    deliveryType: "04",
    payType: "PP_CASH",
    goodsType: "ITN1",
    weight: 1,
    totalQuantity: request.itemsCount,
    itemsValue: request.codEgp,
    priceCurrency: "EGP",
    remark: request.notes ?? "",
    sender: {
      name: config.shipper.name,
      mobile: config.shipper.phone,
      phone: config.shipper.phone,
      countryCode: "EGY",
      prov: config.shipper.governorate,
      city: config.shipper.city,
      area: config.shipper.city,
      street: config.shipper.address,
    },
    receiver: {
      name: request.customerName,
      mobile: request.customerPhone,
      phone: request.customerPhone,
      countryCode: "EGY",
      prov: destination.nameEn,
      city: request.city,
      area: request.city,
      street: request.address,
    },
    items: [
      {
        itemType: "ITN1",
        itemName: request.description.slice(0, 100),
        number: request.itemsCount,
        itemValue: request.codEgp,
        priceCurrency: "EGP",
      },
    ],
  };
  const bizContent = JSON.stringify(biz);
  const response = await carrierFetch(
    `${config.baseUrl.replace(/\/+$/, "")}/webopenplatformapi/api/order/addOrder`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        apiAccount: config.apiAccount,
        digest: digest(bizContent, config.privateKey),
        timestamp: String(Date.now()),
      },
      body: new URLSearchParams({ bizContent }),
    },
  );
  const body = (await readJson(response)) as {
    code?: string | number;
    msg?: string;
    data?: { billCode?: string; txlogisticId?: string };
  } | null;
  if (!response.ok || String(body?.code) !== "1" || !body?.data?.billCode) {
    throw new CarrierHttpError(body?.msg || "jtexpress_create_failed", response.status, JSON.stringify(body));
  }
  return {
    provider: "jtexpress",
    providerShipmentId: body.data.txlogisticId ?? request.orderNumber,
    trackingNumber: body.data.billCode,
    status: "created",
    raw: body,
  };
}
