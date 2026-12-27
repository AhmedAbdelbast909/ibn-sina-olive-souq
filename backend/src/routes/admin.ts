import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { AppConfig } from "../config.js";
import type { StoreDb } from "../db/client.js";
import { readBearerOrRaw, secretsEqual } from "../shipping/auth.js";
import { archiveProduct, createProduct, listInventory, setVariantStock, updateProduct } from "../store/catalog.js";
import { createCoupon, listCoupons, quoteCoupon } from "../store/coupons.js";
import { cancelOrder, collectPayment, listOrders, prepareOrder } from "../store/orders.js";
import { getProductById, listProducts } from "../store/products.js";
import { blockPhone } from "../store/risk.js";
import { getSettings, updateSetting, type SettingsInput } from "../store/settings.js";
import { getSalesSummary } from "../store/summary.js";

export type AdminRouteDeps = {
  db: StoreDb;
  config: AppConfig;
  settingsInput: SettingsInput;
};

function requireAdmin(config: AppConfig, request: FastifyRequest, reply: FastifyReply): boolean {
  if (!config.ADMIN_API_KEY) {
    reply.code(503).send({ error: "admin_api_not_configured" });
    return false;
  }
  const provided =
    readBearerOrRaw(request.headers.authorization) ??
    readBearerOrRaw(request.headers["x-admin-key"]);
  if (!provided || !secretsEqual(provided, config.ADMIN_API_KEY)) {
    reply.code(401).send({ error: "unauthorized" });
    return false;
  }
  return true;
}

export function registerAdminOpsRoutes(app: FastifyInstance, deps: AdminRouteDeps): void {
  app.get("/admin/orders", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    const query = request.query as { status?: string; page?: string; perPage?: string };
    return reply.send(
      listOrders(deps.db, {
        status: query.status,
        page: query.page ? Number(query.page) : 1,
        perPage: query.perPage ? Number(query.perPage) : 20,
      }),
    );
  });

  app.get("/admin/summary", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    return reply.send(getSalesSummary(deps.db));
  });

  app.post("/admin/orders/:number/prepare", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    try {
      const order = prepareOrder(deps.db, (request.params as { number: string }).number);
      if (!order) return reply.code(404).send({ error: "order_not_found" });
      return reply.send(order);
    } catch (err) {
      return reply.code(409).send({ error: err instanceof Error ? err.message : "prepare_failed" });
    }
  });

  app.post("/admin/orders/:number/cancel", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    const order = cancelOrder(deps.db, (request.params as { number: string }).number);
    if (!order) return reply.code(404).send({ error: "order_not_found" });
    return reply.send(order);
  });

  app.post("/admin/orders/:number/collect", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    try {
      const order = collectPayment(deps.db, (request.params as { number: string }).number);
      if (!order) return reply.code(404).send({ error: "order_not_found" });
      return reply.send(order);
    } catch (err) {
      return reply.code(409).send({ error: err instanceof Error ? err.message : "collect_failed" });
    }
  });

  app.get("/admin/coupons", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    return reply.send({ data: listCoupons(deps.db) });
  });

  app.post("/admin/coupons", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    const body = (request.body ?? {}) as {
      code?: string;
      kind?: "percent" | "fixed";
      value?: number;
      min_subtotal_cents?: number;
      max_uses?: number | null;
    };
    try {
      return reply.send(
        createCoupon(deps.db, {
          code: body.code ?? "",
          kind: body.kind === "fixed" ? "fixed" : "percent",
          value: Number(body.value),
          minSubtotalCents: body.min_subtotal_cents,
          maxUses: body.max_uses,
        }),
      );
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : "coupon_create_failed" });
    }
  });

  app.post("/admin/phones/block", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    const body = (request.body ?? {}) as { phone?: string; reason?: string };
    if (!body.phone) return reply.code(400).send({ error: "phone_required" });
    blockPhone(deps.db, body.phone, body.reason);
    return reply.send({ ok: true });
  });

  app.get("/admin/products", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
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

  app.post("/admin/products", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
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

  app.patch("/admin/products/:id", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    const id = Number((request.params as { id: string }).id);
    const body = (request.body ?? {}) as {
      name?: string;
      description?: string | null;
      price_cents?: number;
      active?: boolean;
    };
    try {
      const product = updateProduct(deps.db, id, {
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

  app.post("/admin/products/:id/archive", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    const product = archiveProduct(deps.db, Number((request.params as { id: string }).id));
    if (!product) return reply.code(404).send({ error: "product_not_found" });
    return reply.send(product);
  });

  app.get("/admin/inventory", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    return reply.send({ data: listInventory(deps.db) });
  });

  app.post("/admin/inventory/:variantId", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    const body = (request.body ?? {}) as { stock?: number };
    try {
      return reply.send(setVariantStock(deps.db, Number((request.params as { variantId: string }).variantId), Number(body.stock)));
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : "stock_update_failed" });
    }
  });

  app.get("/admin/settings", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    return reply.send(getSettings(deps.db, deps.settingsInput));
  });

  app.post("/admin/settings", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    const body = (request.body ?? {}) as Record<string, unknown>;
    if (typeof body.name === "string") updateSetting(deps.db, "store_name", body.name);
    if (typeof body.whatsapp === "string") updateSetting(deps.db, "whatsapp", body.whatsapp);
    if (typeof body.phone === "string") updateSetting(deps.db, "phone", body.phone);
    if (typeof body.shipping_fee_cents === "number") updateSetting(deps.db, "shipping_fee_cents", body.shipping_fee_cents);
    if (typeof body.free_shipping_threshold_cents === "number") {
      updateSetting(deps.db, "free_shipping_threshold_cents", body.free_shipping_threshold_cents);
    }
    if (typeof body.low_stock_threshold === "number") updateSetting(deps.db, "low_stock_threshold", body.low_stock_threshold);
    if (typeof body.store_open === "boolean") updateSetting(deps.db, "store_open", body.store_open);
    if (typeof body.tagline === "string") updateSetting(deps.db, "store_tagline", body.tagline);
    return reply.send(getSettings(deps.db, deps.settingsInput));
  });

  app.get("/admin/products/:id", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    const product = getProductById(deps.db, Number((request.params as { id: string }).id));
    if (!product) return reply.code(404).send({ error: "product_not_found" });
    return reply.send(product);
  });
}

export function registerPublicCouponRoute(app: FastifyInstance, db: StoreDb): void {
  app.post("/coupons/quote", async (request, reply) => {
    const body = (request.body ?? {}) as { code?: string; subtotal_cents?: number };
    if (!body.code) return reply.code(400).send({ error: "coupon_code_required" });
    try {
      const quoted = quoteCoupon(db, body.code, Number(body.subtotal_cents ?? 0));
      return reply.send({
        code: quoted.coupon.code,
        discount_cents: quoted.discount_cents,
      });
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : "coupon_invalid" });
    }
  });
}

