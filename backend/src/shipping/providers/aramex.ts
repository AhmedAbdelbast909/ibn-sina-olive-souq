import { findGovernorate } from "../governorates.js";
import { carrierFetch, CarrierHttpError, readJson } from "../http.js";
import type { ShipperProfile } from "../shipper.js";
import type { ShipmentRequest, ShipmentResult } from "../types.js";

export type AramexConfig = {
  baseUrl: string;
  username: string;
  password: string;
  accountNumber: string;
  accountPin: string;
  accountEntity: string;
  accountCountry: string;
  productType: string;
  shipper: ShipperProfile;
};

function money(amount: number, currency: string) {
  return { CurrencyCode: currency, Value: amount };
}

export async function createAramexShipment(
  config: AramexConfig,
  request: ShipmentRequest,
): Promise<ShipmentResult> {
  const destination = findGovernorate(request.governorate);
  if (!destination) throw new Error("governorate_not_supported");
  const currency = destination.country === "EG" ? "EGP" : destination.currency;
  const payload = {
    ClientInfo: {
      UserName: config.username,
      Password: config.password,
      Version: "v1.0",
      AccountNumber: config.accountNumber,
      AccountPin: config.accountPin,
      AccountEntity: config.accountEntity,
      AccountCountryCode: config.accountCountry,
      Source: 24,
    },
    Transaction: { Reference1: request.orderNumber },
    LabelInfo: { ReportID: 9201, ReportType: "URL" },
    Shipments: [
      {
        Reference1: request.orderNumber,
        Shipper: {
          AccountNumber: config.accountNumber,
          PartyAddress: {
            Line1: config.shipper.address,
            City: config.shipper.city,
            CountryCode: config.shipper.country,
          },
          Contact: {
            PersonName: config.shipper.name,
            CompanyName: config.shipper.name,
            PhoneNumber1: config.shipper.phone,
            CellPhone: config.shipper.phone,
          },
        },
        Consignee: {
          PartyAddress: {
            Line1: request.address,
            City: request.city || destination.nameEn,
            StateOrProvinceCode: destination.nameEn,
            CountryCode: destination.country,
          },
          Contact: {
            PersonName: request.customerName,
            CompanyName: request.customerName,
            PhoneNumber1: request.customerPhone,
            CellPhone: request.customerPhone,
          },
        },
        ShippingDateTime: `/Date(${Date.now()})/`,
        Comments: request.notes ?? "",
        Details: {
          Dimensions: { Length: 10, Width: 10, Height: 10, Unit: "CM" },
          ActualWeight: { Unit: "KG", Value: 1 },
          ChargeableWeight: { Unit: "KG", Value: 1 },
          DescriptionOfGoods: request.description.slice(0, 100),
          GoodsOriginCountry: config.shipper.country,
          NumberOfPieces: 1,
          ProductGroup: destination.country === config.shipper.country ? "DOM" : "EXP",
          ProductType: config.productType,
          PaymentType: "P",
          Services: "CODS",
          CashOnDeliveryAmount: money(request.codEgp, currency),
          CustomsValueAmount: money(request.codEgp, currency),
        },
      },
    ],
  };

  const response = await carrierFetch(
    `${config.baseUrl.replace(/\/+$/, "")}/json/CreateShipments`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
    },
  );
  const body = (await readJson(response)) as {
    HasErrors?: boolean;
    Notifications?: Array<{ Message?: string }>;
    Shipments?: Array<{ ID?: string; HasErrors?: boolean }>;
  } | null;
  const shipment = body?.Shipments?.[0];
  if (!response.ok || body?.HasErrors || shipment?.HasErrors || !shipment?.ID) {
    throw new CarrierHttpError(
      body?.Notifications?.[0]?.Message || "aramex_create_failed",
      response.status,
      JSON.stringify(body),
    );
  }
  return {
    provider: "aramex",
    providerShipmentId: shipment.ID,
    trackingNumber: shipment.ID,
    status: "created",
    raw: body,
  };
}
