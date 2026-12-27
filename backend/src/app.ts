import Fastify from "fastify";
import rateLimit from "@fastify/rate-limit";
import type { AppConfig } from "./config.js";
import { openStoreDb, type StoreDb } from "./db/client.js";
import { registerStoreRoutes } from "./routes/store.js";
import { registerChatRoutes } from "./routes/chat.js";
import { registerAdminOpsRoutes, registerPublicCouponRoute } from "./routes/admin.js";
import { registerV1Routes } from "./routes/v1.js";
import {
  registerAdminShippingRoutes,
  registerCarrierWebhooks,
  registerPublicShippingRoutes,
} from "./routes/shipping.js";
import { listProducts, getProduct } from "./store/products.js";
import { placeOrder, cancelOrder, getOrderByNumber, type OrderSummary } from "./store/orders.js";
import { getSettings, listStorefrontCategories, type SettingsInput } from "./store/settings.js";
import { createTelegramBot, type TelegramRuntime } from "./telegram/bot.js";
import { webhookCallback } from "grammy";
import { createReadStream, existsSync, statSync } from "node:fs";
import { join, resolve, sep } from "node:path";

export type BuiltApp = {
  app: ReturnType<typeof Fastify>;
  db: StoreDb;
  telegram: TelegramRuntime | null;
};

export async function buildApp(config: AppConfig, db = openStoreDb(config.DATABASE_PATH)): Promise<BuiltApp> {
  const settingsInput: SettingsInput = {
    storeName: config.STORE_NAME,
    whatsapp: config.STORE_WHATSAPP ?? undefined,
    phone: config.STORE_PHONE ?? undefined,
    shippingFeeCents: config.DEFAULT_SHIPPING_FEE,
    freeShippingThresholdCents: config.FREE_SHIPPING_THRESHOLD,
    lowStockThreshold: config.LOW_STOCK_THRESHOLD,
  };

  const app = Fastify({
    logger:
      config.NODE_ENV === "test"
        ? false
        : {
            redact: [
              "req.headers.authorization",
              "req.headers.x-admin-key",
              "req.headers.x-bosta-secret",
              "req.headers.x-carrier-secret",
            ],
          },
  });

  await app.register(rateLimit, { max: 120, timeWindow: "1 minute" });

  app.addHook("onRequest", async (request, reply) => {
    const origin = request.headers.origin;
    const allowedOrigins = new Set([config.WEB_ORIGIN, config.PUBLIC_BASE_URL]);
    if (origin && allowedOrigins.has(origin)) {
      reply.header("access-control-allow-origin", origin);
      reply.header("vary", "Origin");
      reply.header("access-control-allow-headers", "Content-Type, Idempotency-Key, Authorization, X-Admin-Key");
      reply.header("access-control-allow-methods", "GET,POST,PATCH,OPTIONS");
    }
    if (request.method === "OPTIONS") {
      return reply.code(204).send();
    }
  });

  app.get("/health", async () => ({
    ok: true,
    database: "sqlite",
    telegram: Boolean(config.TELEGRAM_BOT_TOKEN),
    shipping_provider: config.SHIPPING_PROVIDER,
  }));

  app.register(
    async (instance) => {
      instance.get<{ Params: { "*": string } }>(
        "/uploads/*",
        async (request, reply) => {
          const uploadRoot = resolve(config.UPLOAD_DIR);
          const relativePath = request.params["*"];
          if (!relativePath) {
            return reply.code(400).send({ error: "invalid path" });
          }
          const filePath = resolve(join(uploadRoot, relativePath));
          if (!filePath.startsWith(uploadRoot + sep) && filePath !== uploadRoot) {
            return reply.code(400).send({ error: "invalid path" });
          }
          if (!existsSync(filePath) || !statSync(filePath).isFile()) {
            return reply.code(404).send({ error: "not found" });
          }
          const stream = createReadStream(filePath);
          const lower = filePath.toLowerCase();
          const contentType = lower.endsWith(".png")
            ? "image/png"
            : lower.endsWith(".webp")
              ? "image/webp"
              : lower.endsWith(".jpg") || lower.endsWith(".jpeg")
                ? "image/jpeg"
                : "application/octet-stream";
          return reply
            .type(contentType)
            .header("cache-control", "public, max-age=86400")
            .send(stream);
        },
      );
    },
    { prefix: "" },
  );

  const shippingDeps = { db, config, settingsInput };
  const telegram = config.NODE_ENV === "test" ? null : createTelegramBot(config, db, settingsInput);

  app.register(
    async (instance) => {
      registerStoreRoutes(instance, {
        db,
        listProducts,
        getProduct,
        placeOrder,
        cancelOrder,
        getOrderByNumber,
        getSettings: (d) => getSettings(d, settingsInput),
        listCategories: listStorefrontCategories,
        onOrderPlaced: telegram
          ? async (order) => {
              try {
                await telegram.notifyOrder(order as OrderSummary);
              } catch (err) {
                app.log.error({ err }, "telegram order notify failed");
              }
            }
          : undefined,
      });
      registerPublicShippingRoutes(instance, shippingDeps);
      registerPublicCouponRoute(instance, db);
      registerChatRoutes(instance, { db, config });
    },
    { prefix: "/api/store" },
  );

  app.register(
    async (instance) => {
      registerAdminShippingRoutes(instance, shippingDeps);
      registerAdminOpsRoutes(instance, { db, config, settingsInput });
    },
    { prefix: "/api" },
  );

  app.register(
    async (instance) => {
      registerV1Routes(instance, { db, config });
    },
    { prefix: "/api/v1" },
  );

  if (telegram && config.TELEGRAM_MODE === "webhook") {
    app.post("/telegram/webhook", webhookCallback(telegram.bot, "fastify"));
  }

  app.register(
    async (instance) => {
      registerCarrierWebhooks(instance, shippingDeps);
    },
    { prefix: "/api/webhooks" },
  );

  return { app, db, telegram };
}
