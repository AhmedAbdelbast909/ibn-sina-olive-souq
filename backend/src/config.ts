import { z } from "zod";
import { SHIPPING_PROVIDER_IDS } from "./shipping/types.js";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(3000),
  PUBLIC_BASE_URL: z.string().url(),
  WEB_ORIGIN: z.string().url().default("http://localhost:3001"),
  DATABASE_PATH: z.string().default("./data/store.sqlite"),
  UPLOAD_DIR: z.string().default("./data/uploads"),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_OWNER_IDS: z.string().default(""),
  TELEGRAM_MODE: z.enum(["polling", "webhook"]).default("polling"),
  N8N_API_KEY: z.string().optional(),
  CHAT_WEBHOOK_URL: z.preprocess((value) => (value === "" ? undefined : value), z.string().url().optional()),
  CHAT_WEBHOOK_SECRET: z.preprocess((value) => (value === "" ? undefined : value), z.string().optional()),
  SESSION_SECRET: z.string().default("change-me"),
  DEFAULT_SHIPPING_FEE: z.coerce.number().default(5000),
  FREE_SHIPPING_THRESHOLD: z.coerce.number().default(2000000),
  LOW_STOCK_THRESHOLD: z.coerce.number().default(5),
  STORE_NAME: z.string().default("احمد ابن سينا"),
  STORE_WHATSAPP: z.string().optional(),
  STORE_PHONE: z.string().optional(),
  ADMIN_API_KEY: z.string().optional(),
  SHIPPING_PROVIDER: z.enum(SHIPPING_PROVIDER_IDS).default("manual"),
  SHIPPER_NAME: z.string().optional(),
  SHIPPER_PHONE: z.string().optional(),
  SHIPPER_ADDRESS: z.string().optional(),
  SHIPPER_CITY: z.string().optional(),
  SHIPPER_GOVERNORATE: z.string().optional(),
  SHIPPER_COUNTRY: z.string().optional(),
  CARRIER_WEBHOOK_SECRET: z.string().optional(),
  BOSTA_API_KEY: z.string().optional(),
  BOSTA_BASE_URL: z.string().url().default("https://app.bosta.co"),
  BOSTA_WEBHOOK_SECRET: z.string().optional(),
  MYLERZ_BASE_URL: z.string().url().default("https://integration.mylerz.net"),
  MYLERZ_USERNAME: z.string().optional(),
  MYLERZ_PASSWORD: z.string().optional(),
  MYLERZ_WAREHOUSE: z.string().optional(),
  ARAMEX_BASE_URL: z.string().url().default("https://ws.aramex.net/shippingapi.v2/shipping/service_1_0.svc"),
  ARAMEX_USERNAME: z.string().optional(),
  ARAMEX_PASSWORD: z.string().optional(),
  ARAMEX_ACCOUNT_NUMBER: z.string().optional(),
  ARAMEX_ACCOUNT_PIN: z.string().optional(),
  ARAMEX_ACCOUNT_ENTITY: z.string().optional(),
  ARAMEX_ACCOUNT_COUNTRY: z.string().optional(),
  ARAMEX_PRODUCT_TYPE: z.string().default("CDS"),
  JTEXPRESS_BASE_URL: z.string().url().default("https://openapi.jtjms-eg.com"),
  JTEXPRESS_API_ACCOUNT: z.string().optional(),
  JTEXPRESS_PRIVATE_KEY: z.string().optional(),
  JTEXPRESS_CUSTOMER_CODE: z.string().optional(),
  JTEXPRESS_CUSTOMER_PASSWORD: z.string().optional(),
  SHIPBLU_API_KEY: z.string().optional(),
  SHIPBLU_BASE_URL: z.string().url().default("https://api.shipblu.com/api/v1"),
  SHIPBLU_ZONE_ID: z.string().optional(),
  TURBO_BASE_URL: z.string().url().default("https://backoffice.turbo-eg.com/external-api"),
  TURBO_AUTH_KEY: z.string().optional(),
  TURBO_MAIN_CLIENT_CODE: z.string().optional(),
  TURBO_SECOND_CLIENT: z.string().optional(),
  IMILE_BASE_URL: z.string().url().default("https://openapi.imile.com"),
  IMILE_CUSTOMER_ID: z.string().optional(),
  IMILE_API_KEY: z.string().optional(),
  SMSA_PASSKEY: z.string().optional(),
  SMSA_BASE_URL: z.string().url().default("https://track.smsaexpress.com/SECOM/SMSAwebService.asmx"),
  NAQEL_BASE_URL: z
    .string()
    .url()
    .default("https://infotrack.naqelexpress.com/NaqelAPIServices/NaqelAPI/9.0/XMLShippingService.asmx"),
  NAQEL_CLIENT_ID: z.string().optional(),
  NAQEL_PASSWORD: z.string().optional(),
  NAQEL_VERSION: z.string().default("9.0"),
  NAQEL_LOAD_TYPE_ID: z.string().default("36"),
  NAQEL_CURRENCY_ID: z.string().default("1"),
  AYMAKAN_API_TOKEN: z.string().optional(),
  AYMAKAN_BASE_URL: z.string().url().default("https://api.aymakan.net/v2"),
  ZAJIL_API_KEY: z.string().optional(),
  ZAJIL_CUSTOMER_ID: z.string().optional(),
  ZAJIL_BASE_URL: z.string().url().default("https://api.zajil-express.com"),
  ZAJIL_ENVIRONMENT: z.enum(["test", "production"]).default("production"),
  ZAJIL_ALLOW_COD: z.enum(["true", "false"]).default("false"),
});

export type AppConfig = z.infer<typeof envSchema> & {
  ownerIds: number[];
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.parse(env);
  const ownerIds = parsed.TELEGRAM_OWNER_IDS.split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => Number(s))
    .filter((n) => Number.isFinite(n));

  return { ...parsed, ownerIds };
}
