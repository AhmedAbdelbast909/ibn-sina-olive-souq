import type { AppConfig } from "../config.js";
import { isCarrierConfigured } from "./catalog.js";
import { createAccountShipment } from "./providers/account.js";
import { createAramexShipment } from "./providers/aramex.js";
import { createAyMakanShipment } from "./providers/aymakan.js";
import { createBostaShipment } from "./providers/bosta.js";
import { createImileShipment } from "./providers/imile.js";
import { createJtExpressShipment } from "./providers/jtexpress.js";
import { createManualShipment } from "./providers/manual.js";
import { createMylerzShipment } from "./providers/mylerz.js";
import { createNaqelShipment } from "./providers/naqel.js";
import { createShipBluShipment } from "./providers/shipblu.js";
import { createSmsaShipment } from "./providers/smsa.js";
import { createTurboShipment } from "./providers/turbo.js";
import { createZajilShipment } from "./providers/zajil.js";
import { shipperFromConfig } from "./shipper.js";
import type { ShipmentRequest, ShipmentResult, ShippingProviderId } from "./types.js";

export async function createWithProvider(
  config: AppConfig,
  provider: ShippingProviderId,
  request: ShipmentRequest,
  trackingNumber?: string,
): Promise<ShipmentResult> {
  if (provider === "manual") {
    return createManualShipment(request, trackingNumber);
  }
  if (["egyptpost", "r2s", "sprint", "wassel", "movex"].includes(provider)) {
    return createAccountShipment(provider, request, trackingNumber);
  }
  if (!isCarrierConfigured(config, provider)) {
    throw new Error(`${provider}_not_configured`);
  }

  const shipper = shipperFromConfig(config);

  if (provider === "bosta") {
    return createBostaShipment(
      {
        apiKey: config.BOSTA_API_KEY!,
        baseUrl: config.BOSTA_BASE_URL,
        webhookUrl: `${config.PUBLIC_BASE_URL.replace(/\/+$/, "")}/api/webhooks/bosta`,
        webhookSecret: config.BOSTA_WEBHOOK_SECRET,
      },
      request,
    );
  }
  if (provider === "mylerz") {
    return createMylerzShipment(
      {
        baseUrl: config.MYLERZ_BASE_URL,
        username: config.MYLERZ_USERNAME!,
        password: config.MYLERZ_PASSWORD!,
        warehouseName: config.MYLERZ_WAREHOUSE,
      },
      request,
    );
  }
  if (provider === "aramex") {
    return createAramexShipment(
      {
        baseUrl: config.ARAMEX_BASE_URL,
        username: config.ARAMEX_USERNAME!,
        password: config.ARAMEX_PASSWORD!,
        accountNumber: config.ARAMEX_ACCOUNT_NUMBER!,
        accountPin: config.ARAMEX_ACCOUNT_PIN!,
        accountEntity: config.ARAMEX_ACCOUNT_ENTITY!,
        accountCountry: config.ARAMEX_ACCOUNT_COUNTRY!,
        productType: config.ARAMEX_PRODUCT_TYPE,
        shipper,
      },
      request,
    );
  }
  if (provider === "jtexpress") {
    return createJtExpressShipment(
      {
        baseUrl: config.JTEXPRESS_BASE_URL,
        apiAccount: config.JTEXPRESS_API_ACCOUNT!,
        privateKey: config.JTEXPRESS_PRIVATE_KEY!,
        customerCode: config.JTEXPRESS_CUSTOMER_CODE!,
        customerPassword: config.JTEXPRESS_CUSTOMER_PASSWORD!,
        shipper,
      },
      request,
    );
  }
  if (provider === "shipblu") {
    return createShipBluShipment(
      {
        apiKey: config.SHIPBLU_API_KEY!,
        baseUrl: config.SHIPBLU_BASE_URL,
        zoneId: config.SHIPBLU_ZONE_ID,
      },
      request,
    );
  }
  if (provider === "turbo") {
    return createTurboShipment(
      {
        baseUrl: config.TURBO_BASE_URL,
        authKey: config.TURBO_AUTH_KEY!,
        mainClientCode: config.TURBO_MAIN_CLIENT_CODE,
        secondClient: config.TURBO_SECOND_CLIENT,
        shipper,
      },
      request,
    );
  }
  if (provider === "imile") {
    return createImileShipment(
      {
        baseUrl: config.IMILE_BASE_URL,
        customerId: config.IMILE_CUSTOMER_ID!,
        apiKey: config.IMILE_API_KEY!,
        shipper,
      },
      request,
    );
  }
  if (provider === "smsa") {
    return createSmsaShipment({ baseUrl: config.SMSA_BASE_URL, passKey: config.SMSA_PASSKEY! }, request);
  }
  if (provider === "naqel") {
    return createNaqelShipment(
      {
        baseUrl: config.NAQEL_BASE_URL,
        clientId: config.NAQEL_CLIENT_ID!,
        password: config.NAQEL_PASSWORD!,
        version: config.NAQEL_VERSION,
        loadTypeId: config.NAQEL_LOAD_TYPE_ID,
        currencyId: config.NAQEL_CURRENCY_ID,
        shipper,
      },
      request,
    );
  }
  if (provider === "aymakan") {
    return createAyMakanShipment(
      { baseUrl: config.AYMAKAN_BASE_URL, apiToken: config.AYMAKAN_API_TOKEN!, shipper },
      request,
    );
  }
  if (provider === "zajil") {
    return createZajilShipment(
      {
        baseUrl: config.ZAJIL_BASE_URL,
        apiKey: config.ZAJIL_API_KEY!,
        customerId: config.ZAJIL_CUSTOMER_ID!,
        environment: config.ZAJIL_ENVIRONMENT,
        allowCod: config.ZAJIL_ALLOW_COD === "true",
        shipper,
      },
      request,
    );
  }
  throw new Error("shipping_provider_invalid");
}
