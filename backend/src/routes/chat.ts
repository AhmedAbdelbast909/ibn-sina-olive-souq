import type { FastifyInstance } from "fastify";
import type { AppConfig } from "../config.js";
import type { StoreDb } from "../db/client.js";
import { localChatReply, type ChatProduct } from "../chat/agent.js";
import { askChatWebhook } from "../chat/webhook.js";
import { getSettings, listStorefrontCategories } from "../store/settings.js";
import { listProducts } from "../store/products.js";

export function registerChatRoutes(
  app: FastifyInstance,
  deps: { db: StoreDb; config: AppConfig },
): void {
  app.post(
    "/chat",
    {
      config: { rateLimit: { max: 20, timeWindow: "1 minute" } },
    },
    async (request, reply) => {
      const body = (request.body ?? {}) as { message?: unknown; session_id?: unknown; page?: unknown };
      const message = typeof body.message === "string" ? body.message.trim() : "";
      if (!message || message.length > 500) {
        return reply.code(400).send({ error: "اكتب رسالة أقصر من 500 حرف" });
      }
      const sessionId =
        typeof body.session_id === "string" && body.session_id.trim()
          ? body.session_id.trim().slice(0, 80)
          : "guest";
      const page = typeof body.page === "string" ? body.page.slice(0, 120) : undefined;
      const catalog = listProducts(deps.db, { page: 1, perPage: 50 }).data.map((product) => ({
        name: product.name,
        slug: product.slug,
        description: product.description,
        base_price_cents: product.base_price_cents,
      })) satisfies ChatProduct[];
      const categories = listStorefrontCategories(deps.db).map((category) => ({
        name: category.name,
        slug: category.slug,
      }));

      const webhookReply = await askChatWebhook(deps.config, {
        session_id: sessionId,
        message,
        page,
        catalog,
      });
      const settings = getSettings(deps.db, {
        storeName: deps.config.STORE_NAME,
        whatsapp: deps.config.STORE_WHATSAPP ?? undefined,
        phone: deps.config.STORE_PHONE ?? undefined,
        shippingFeeCents: deps.config.DEFAULT_SHIPPING_FEE,
        freeShippingThresholdCents: deps.config.FREE_SHIPPING_THRESHOLD,
        lowStockThreshold: deps.config.LOW_STOCK_THRESHOLD,
      });
      const result = webhookReply ?? localChatReply(message, catalog, categories, settings.name);
      return reply.send({
        reply: result.reply,
        actions: result.actions,
        source: webhookReply ? "webhook" : "store",
      });
    },
  );
}
