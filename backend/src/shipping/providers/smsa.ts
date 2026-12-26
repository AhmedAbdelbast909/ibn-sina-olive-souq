import { findGovernorate } from "../governorates.js";
import { carrierFetch, CarrierHttpError } from "../http.js";
import { readText, xmlEscape, xmlTag } from "../xml.js";
import type { ShipmentRequest, ShipmentResult } from "../types.js";

export type SmsaConfig = {
  baseUrl: string;
  passKey: string;
};

export async function createSmsaShipment(
  config: SmsaConfig,
  request: ShipmentRequest,
): Promise<ShipmentResult> {
  const destination = findGovernorate(request.governorate);
  if (!destination || destination.country === "EG") {
    throw new Error("smsa_gulf_only");
  }
  const sentDate = new Date().toISOString().slice(0, 10);
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <addShipment xmlns="http://track.smsaexpress.com/secom/">
      <passKey>${xmlEscape(config.passKey)}</passKey>
      <refNo>${xmlEscape(request.orderNumber)}</refNo>
      <sentDate>${sentDate}</sentDate>
      <idNo></idNo>
      <cName>${xmlEscape(request.customerName)}</cName>
      <cntry>${xmlEscape(destination.country)}</cntry>
      <cCity>${xmlEscape(request.city || destination.nameEn)}</cCity>
      <cZip></cZip>
      <cPOBox></cPOBox>
      <cMobile>${xmlEscape(request.customerPhone)}</cMobile>
      <cTel1>${xmlEscape(request.customerPhone)}</cTel1>
      <cTel2></cTel2>
      <cAddr1>${xmlEscape(request.address)}</cAddr1>
      <cAddr2>${xmlEscape(request.governorate)}</cAddr2>
      <shipType>DLV</shipType>
      <PCs>1</PCs>
      <cEmail></cEmail>
      <carrValue>0</carrValue>
      <carrCurr>${xmlEscape(destination.currency)}</carrCurr>
      <codAmt>${request.codEgp}</codAmt>
      <weight>1</weight>
      <custVal>${request.codEgp}</custVal>
      <custCurr>${xmlEscape(destination.currency)}</custCurr>
      <insrAmt>0</insrAmt>
      <insrCurr>${xmlEscape(destination.currency)}</insrCurr>
      <itemDesc>${xmlEscape(request.description.slice(0, 100))}</itemDesc>
      <ShortCode></ShortCode>
      <codCurr>${xmlEscape(destination.currency)}</codCurr>
    </addShipment>
  </soap:Body>
</soap:Envelope>`;

  const response = await carrierFetch(config.baseUrl, {
    method: "POST",
    headers: {
      "Content-Type": "text/xml; charset=utf-8",
      SOAPAction: "http://track.smsaexpress.com/secom/addShipment",
    },
    body: xml,
  });
  const text = await readText(response);
  const tracking = xmlTag(text, "addShipmentResult");
  if (!response.ok || !tracking || /fail|error|invalid/i.test(tracking)) {
    throw new CarrierHttpError(tracking || "smsa_create_failed", response.status, text.slice(0, 500));
  }
  return {
    provider: "smsa",
    providerShipmentId: tracking,
    trackingNumber: tracking,
    status: "created",
    raw: { trackingNumber: tracking },
  };
}
