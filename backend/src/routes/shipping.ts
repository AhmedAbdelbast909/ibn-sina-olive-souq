import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { AppConfig } from "../config.js";
import type { StoreDb } from "../db/client.js";
import { confirmOrder, getOrderByNumber } from "../store/orders.js";
import { getSettings, type SettingsInput } from "../store/settings.js";
import { readBearerOrRaw, secretsEqual } from "../shipping/auth.js";
import { listCarriers } from "../shipping/catalog.js";
import { listGovernorates, quoteShipping } from "../shipping/rates.js";
import {
  applyBostaWebhook,
  applyCarrierWebhook,
  markOrderDelivered,
  shipOrder,
} from "../shipping/service.js";
import { isShippingProviderId } from "../shipping/types.js";

export type ShippingRouteDeps = {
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

export function registerPublicShippingRoutes(app: FastifyInstance, deps: ShippingRouteDeps): void {
  app.get("/shipping/governorates", async (_request, reply) => {
    return reply.send({ data: listGovernorates() });
  });

  app.get("/shipping/providers", async (_request, reply) => {
    return reply.send({
      data: listCarriers(deps.config).map((item) => ({
        id: item.id,
        name: item.nameAr,
        region: item.region,
        mode: item.mode,
        configured: item.configured,
      })),
    });
  });

  app.get("/shipping/quote", async (request, reply) => {
    const query = request.query as { governorate?: string; subtotal_cents?: string };
    const settings = getSettings(deps.db, deps.settingsInput);
    const subtotal = query.subtotal_cents ? Number(query.subtotal_cents) : 0;
    if (!query.governorate) {
      return reply.code(400).send({ error: "governorate_required" });
    }
    if (!Number.isFinite(subtotal) || subtotal < 0) {
      return reply.code(400).send({ error: "subtotal_invalid" });
    }
    try {
      return reply.send(
        quoteShipping(
          deps.db,
          query.governorate,
          subtotal,
          settings.shipping_fee_cents,
          settings.free_shipping_threshold_cents,
        ),
      );
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : "quote_failed" });
    }
  });
}

export function registerAdminShippingRoutes(app: FastifyInstance, deps: ShippingRouteDeps): void {
  app.post("/admin/orders/:number/confirm", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    const number = (request.params as { number: string }).number;
    try {
      const order = confirmOrder(deps.db, number);
      if (!order) return reply.code(404).send({ error: "order_not_found" });
      return reply.send(order);
    } catch (err) {
      return reply.code(409).send({ error: err instanceof Error ? err.message : "confirm_failed" });
    }
  });

  app.post("/admin/orders/:number/ship", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    const number = (request.params as { number: string }).number;
    const body = (request.body ?? {}) as { provider?: string; tracking_number?: string };
    try {
      const result = await shipOrder(deps.db, deps.config, number, {
        provider: body.provider,
        trackingNumber: body.tracking_number,
      });
      return reply.send(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "ship_failed";
      const status =
        message === "order_not_found"
          ? 404
          : message.endsWith("_not_configured") || message === "admin_api_not_configured"
            ? 503
            : 409;
      return reply.code(status).send({ error: message });
    }
  });

  app.post("/admin/orders/:number/deliver", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    const number = (request.params as { number: string }).number;
    try {
      const order = markOrderDelivered(deps.db, number);
      if (!order) return reply.code(404).send({ error: "order_not_found" });
      return reply.send(order);
    } catch (err) {
      return reply.code(409).send({ error: err instanceof Error ? err.message : "deliver_failed" });
    }
  });

  app.get("/admin/orders/:number", async (request, reply) => {
    if (!requireAdmin(deps.config, request, reply)) return;
    const order = getOrderByNumber(deps.db, (request.params as { number: string }).number);
    if (!order) return reply.code(404).send({ error: "order_not_found" });
    return reply.send(order);
  });
}

export function registerCarrierWebhooks(app: FastifyInstance, deps: ShippingRouteDeps): void {
  app.post("/bosta", async (request, reply) => {
    if (!deps.config.BOSTA_WEBHOOK_SECRET) {
      return reply.code(503).send({ error: "webhook_not_configured" });
    }
    const provided =
      readBearerOrRaw(request.headers.authorization) ??
      readBearerOrRaw(request.headers["x-bosta-secret"]);
    if (!provided || !secretsEqual(provided, deps.config.BOSTA_WEBHOOK_SECRET)) {
      return reply.code(401).send({ error: "unauthorized" });
    }
    const payload = request.body;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return reply.code(400).send({ error: "webhook_payload_invalid" });
    }
    try {
      const result = applyBostaWebhook(deps.db, payload as Record<string, unknown>);
      return reply.send({ ok: true, duplicate: result.duplicate });
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : "webhook_failed" });
    }
  });

  app.post("/:provider", async (request, reply) => {
    const provider = (request.params as { provider: string }).provider.trim().toLowerCase();
    if (provider === "bosta") {
      return reply.code(404).send({ error: "not_found" });
    }
    if (!isShippingProviderId(provider) || provider === "manual") {
      return reply.code(404).send({ error: "carrier_unknown" });
    }
    if (!deps.config.CARRIER_WEBHOOK_SECRET) {
      return reply.code(503).send({ error: "webhook_not_configured" });
    }
    const provided =
      readBearerOrRaw(request.headers.authorization) ??
      readBearerOrRaw(request.headers["x-carrier-secret"]);
    if (!provided || !secretsEqual(provided, deps.config.CARRIER_WEBHOOK_SECRET)) {
      return reply.code(401).send({ error: "unauthorized" });
    }
    const payload = request.body;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return reply.code(400).send({ error: "webhook_payload_invalid" });
    }
    try {
      const result = applyCarrierWebhook(deps.db, provider, payload as Record<string, unknown>);
      return reply.send({ ok: true, duplicate: result.duplicate });
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : "webhook_failed" });
    }
  });
}
