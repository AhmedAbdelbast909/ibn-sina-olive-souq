import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { AppConfig } from "../config.js";
import type { StoreDb } from "../db/client.js";
import { readBearerOrRaw, secretsEqual } from "../shipping/auth.js";
import { archiveProduct, createProduct, listInventory, setVariantStock, updateProduct } from "../store/catalog.js";
import {
  cancelOrder,
  collectPayment,
  confirmOrder,
  getOrderByNumber,
  listOrders,
  prepareOrder,
} from "../store/orders.js";
import { getProductById, listProducts } from "../store/products.js";
import { getSalesSummary } from "../store/summary.js";
import { markOrderDelivered, shipOrder } from "../shipping/service.js";

export type V1Deps = {
  db: StoreDb;
  config: AppConfig;
};

function requireN8n(config: AppConfig, request: FastifyRequest, reply: FastifyReply): boolean {
  if (!config.N8N_API_KEY) {
    reply.code(503).send({ error: "n8n_api_not_configured" });
    return false;
  }
  const provided = readBearerOrRaw(request.headers.authorization);
  if (!provided || !secretsEqual(provided, config.N8N_API_KEY)) {
    reply.code(401).send({ error: "unauthorized" });
    return false;
  }
  return true;
}

export function registerV1Routes(app: FastifyInstance, deps: V1Deps): void {
  app.get("/health", async (request, reply) => {
    if (!requireN8n(deps.config, request, reply)) return;
    return reply.send({ ok: true, service: "autoverse" });
  });

  app.get("/products", async (request, reply) => {
    if (!requireN8n(deps.config, request, reply)) return;
    const query = request.query as { search?: string; page?: string; perPage?: string };
    return reply.send(
      listProducts(deps.db, {
        search: query.search,
        page: query.page ? Number(query.page) : 1,
        perPage: query.perPage ? Number(query.perPage) : 20,
        includeInactive: true,
      }),
    );
  });

  app.get("/products/:id", async (request, reply) => {
    if (!requireN8n(deps.config, request, reply)) return;
    const product = getProductById(deps.db, Number((request.params as { id: string }).id));
    if (!product) return reply.code(404).send({ error: "product_not_found" });
    return reply.send(product);
  });

  app.post("/products", async (request, reply) => {
    if (!requireN8n(deps.config, request, reply)) return;
    const body = (request.body ?? {}) as {
      name?: string;
      description?: string;
      price_cents?: number;
      category_name?: string;
      variants?: Array<{ name: string; stock: number; price_adjust_cents?: number }>;
    };
    try {
      return reply.send(
        createProduct(deps.db, {
          name: body.name ?? "",
          description: body.description,
          priceCents: Number(body.price_cents),
          categoryName: body.category_name,
          variants: body.variants?.map((variant) => ({
            name: variant.name,
            stock: variant.stock,
            priceAdjustCents: variant.price_adjust_cents,
          })),
        }),
      );
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : "product_create_failed" });
    }
  });

  app.patch("/products/:id", async (request, reply) => {
    if (!requireN8n(deps.config, request, reply)) return;
    const body = (request.body ?? {}) as {
      name?: string;
      description?: string | null;
      price_cents?: number;
      active?: boolean;
    };
    try {
      const product = updateProduct(deps.db, Number((request.params as { id: string }).id), {
        name: body.name,
        description: body.description,
        priceCents: body.price_cents,
        active: body.active,
      });
      if (!product) return reply.code(404).send({ error: "product_not_found" });
      return reply.send(product);
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : "product_update_failed" });
    }
  });

  app.post("/products/:id/archive", async (request, reply) => {
    if (!requireN8n(deps.config, request, reply)) return;
    const product = archiveProduct(deps.db, Number((request.params as { id: string }).id));
    if (!product) return reply.code(404).send({ error: "product_not_found" });
    return reply.send(product);
  });

  app.get("/orders", async (request, reply) => {
    if (!requireN8n(deps.config, request, reply)) return;
    const query = request.query as { status?: string; page?: string; perPage?: string };
    return reply.send(
      listOrders(deps.db, {
        status: query.status,
        page: query.page ? Number(query.page) : 1,
        perPage: query.perPage ? Number(query.perPage) : 20,
      }),
    );
  });

  app.get("/orders/:number", async (request, reply) => {
    if (!requireN8n(deps.config, request, reply)) return;
    const order = getOrderByNumber(deps.db, (request.params as { number: string }).number);
    if (!order) return reply.code(404).send({ error: "order_not_found" });
    return reply.send(order);
  });

  app.patch("/orders/:number", async (request, reply) => {
    if (!requireN8n(deps.config, request, reply)) return;
    const number = (request.params as { number: string }).number;
    const body = (request.body ?? {}) as { status?: string };
    try {
      let order = getOrderByNumber(deps.db, number);
      if (!order) return reply.code(404).send({ error: "order_not_found" });
      if (body.status === "confirmed") order = confirmOrder(deps.db, number);
      else if (body.status === "preparing") order = prepareOrder(deps.db, number);
      else if (body.status === "shipped") order = (await shipOrder(deps.db, deps.config, number, { provider: "manual" })).order;
      else if (body.status === "delivered") order = markOrderDelivered(deps.db, number);
      else if (body.status === "cancelled") order = cancelOrder(deps.db, number);
      else if (body.status === "paid") order = collectPayment(deps.db, number);
      else return reply.code(400).send({ error: "status_invalid" });
      return reply.send(order);
    } catch (err) {
      return reply.code(409).send({ error: err instanceof Error ? err.message : "order_update_failed" });
    }
  });

  app.get("/inventory", async (request, reply) => {
    if (!requireN8n(deps.config, request, reply)) return;
    return reply.send({ data: listInventory(deps.db) });
  });

  app.patch("/inventory/:variantId", async (request, reply) => {
    if (!requireN8n(deps.config, request, reply)) return;
    const body = (request.body ?? {}) as { stock?: number };
    try {
      return reply.send(
        setVariantStock(deps.db, Number((request.params as { variantId: string }).variantId), Number(body.stock)),
      );
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : "stock_update_failed" });
    }
  });

  app.get("/summary", async (request, reply) => {
    if (!requireN8n(deps.config, request, reply)) return;
    return reply.send(getSalesSummary(deps.db));
  });
}
