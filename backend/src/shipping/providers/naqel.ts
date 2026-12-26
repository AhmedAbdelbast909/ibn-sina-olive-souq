import { findGovernorate } from "../governorates.js";
import { carrierFetch, CarrierHttpError } from "../http.js";
import type { ShipperProfile } from "../shipper.js";
import { readText, xmlEscape, xmlTag } from "../xml.js";
import type { ShipmentRequest, ShipmentResult } from "../types.js";

export type NaqelConfig = {
  baseUrl: string;
  clientId: string;
  password: string;
  version: string;
  loadTypeId: string;
  currencyId: string;
  shipper: ShipperProfile;
};

export async function createNaqelShipment(
  config: NaqelConfig,
  request: ShipmentRequest,
): Promise<ShipmentResult> {
  const destination = findGovernorate(request.governorate);
  if (!destination || destination.country === "EG") {
    throw new Error("naqel_gulf_only");
  }
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <CreateWaybillAlt xmlns="http://tempuri.org/">
      <_ManifestShipmentDetailsAlt>
        <ClientInfo>
          <ClientAddress>
            <PhoneNumber>${xmlEscape(config.shipper.phone)}</PhoneNumber>
            <FirstAddress>${xmlEscape(config.shipper.address)}</FirstAddress>
            <CountryCode>${xmlEscape(config.shipper.country)}</CountryCode>
            <CityCode>${xmlEscape(config.shipper.city)}</CityCode>
            <ShipperName>${xmlEscape(config.shipper.name)}</ShipperName>
          </ClientAddress>
          <ClientContact>
            <Name>${xmlEscape(config.shipper.name)}</Name>
            <PhoneNumber>${xmlEscape(config.shipper.phone)}</PhoneNumber>
            <MobileNo>${xmlEscape(config.shipper.phone)}</MobileNo>
          </ClientContact>
          <ClientID>${xmlEscape(config.clientId)}</ClientID>
          <Password>${xmlEscape(config.password)}</Password>
          <Version>${xmlEscape(config.version)}</Version>
        </ClientInfo>
        <ConsigneeInfoAlt>
          <ConsigneeName>${xmlEscape(request.customerName)}</ConsigneeName>
          <Mobile>${xmlEscape(request.customerPhone)}</Mobile>
          <PhoneNumber>${xmlEscape(request.customerPhone)}</PhoneNumber>
          <Address>${xmlEscape(request.address)}</Address>
          <CountryName>${xmlEscape(destination.countryName)}</CountryName>
          <ProvinceName>${xmlEscape(destination.nameEn)}</ProvinceName>
          <CityName>${xmlEscape(request.city || destination.nameEn)}</CityName>
        </ConsigneeInfoAlt>
        <CurrenyID>${xmlEscape(config.currencyId)}</CurrenyID>
        <BillingType>5</BillingType>
        <PicesCount>1</PicesCount>
        <Weight>1</Weight>
        <DeliveryInstruction>${xmlEscape(request.notes ?? "")}</DeliveryInstruction>
        <CODCharge>${request.codEgp}</CODCharge>
        <CreateBooking>false</CreateBooking>
        <isRTO>false</isRTO>
        <GeneratePiecesBarCodes>false</GeneratePiecesBarCodes>
        <LoadTypeID>${xmlEscape(config.loadTypeId)}</LoadTypeID>
        <DeclareValue>${request.codEgp}</DeclareValue>
        <GoodDesc>${xmlEscape(request.description.slice(0, 200))}</GoodDesc>
        <RefNo>${xmlEscape(request.orderNumber)}</RefNo>
        <Width>1</Width>
        <Length>1</Length>
        <Height>1</Height>
        <InsuredValue>0</InsuredValue>
      </_ManifestShipmentDetailsAlt>
    </CreateWaybillAlt>
  </soap:Body>
</soap:Envelope>`;

  const response = await carrierFetch(config.baseUrl, {
    method: "POST",
    headers: {
      "Content-Type": "text/xml; charset=utf-8",
      SOAPAction: "http://tempuri.org/CreateWaybillAlt",
    },
    body: xml,
  });
  const text = await readText(response);
  const hasError = xmlTag(text, "HasError");
  const waybill = xmlTag(text, "WaybillNo");
  const message = xmlTag(text, "Message");
  if (!response.ok || hasError === "true" || !waybill || waybill === "0") {
    throw new CarrierHttpError(message || "naqel_create_failed", response.status, text.slice(0, 500));
  }
  return {
    provider: "naqel",
    providerShipmentId: waybill,
    trackingNumber: waybill,
    status: "created",
    raw: { waybill, message },
  };
}
