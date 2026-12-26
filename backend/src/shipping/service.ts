import type { AppConfig } from "../config.js";
import type { StoreDb } from "../db/client.js";
import { appendAudit, transaction } from "../db/client.js";
import {
  applyFulfillmentStatus,
  cancelOrder,
  confirmOrder,
  getOrderByNumber,
  markOrderShipped,
  type OrderSummary,
} from "../store/orders.js";
import { parseBostaWebhook } from "./providers/bosta.js";
import { createWithProvider } from "./registry.js";
import { isShippingProviderId, type ShippingProviderId, type ShipmentRequest, type TrackingUpdate } from "./types.js";

export type ShipmentRecord = {
  id: number;
  order_id: number;
  provider: string;
  provider_shipment_id: string | null;
  tracking_number: string | null;
  status: string;
  last_error: string | null;
};

function centsToEgp(cents: number): number {
  return Math.round(cents) / 100;
}

function resolveProvider(config: AppConfig, requested?: string | null): ShippingProviderId {
  const value = (requested ?? config.SHIPPING_PROVIDER).trim().toLowerCase();
  if (isShippingProviderId(value)) return value;
  throw new Error("shipping_provider_invalid");
}

function buildShipmentRequest(order: OrderSummary): ShipmentRequest {
  if (!order.governorate || !order.city || !order.customer_address) {
    throw new Error("shipping_address_incomplete");
  }
  const itemsCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const description = order.items
    .map((item) => `${item.product_name}${item.variant_name ? ` (${item.variant_name})` : ""} ×${item.quantity}`)
    .join("، ");
  return {
    orderNumber: order.number,
    customerName: order.customer_name,
    customerPhone: order.customer_phone,
    governorate: order.governorate,
    city: order.city,
    address: order.customer_address,
    notes: order.notes,
    itemsCount,
    description: description || `طلب ${order.number}`,
    codEgp: centsToEgp(order.total_cents),
  };
}

function getShipmentByOrderId(db: StoreDb, orderId: number): ShipmentRecord | null {
  const row = db.prepare(
    `SELECT id, order_id, provider, provider_shipment_id, tracking_number, status, last_error
     FROM shipments WHERE order_id = ?`,
  ).get(orderId) as ShipmentRecord | undefined;
  return row ?? null;
}

function getShipmentByTracking(db: StoreDb, trackingNumber: string): ShipmentRecord | null {
  const row = db.prepare(
    `SELECT id, order_id, provider, provider_shipment_id, tracking_number, status, last_error
     FROM shipments WHERE tracking_number = ?`,
  ).get(trackingNumber) as ShipmentRecord | undefined;
  return row ?? null;
}

export async function shipOrder(
  db: StoreDb,
  config: AppConfig,
  orderNumber: string,
  options: { provider?: string | null; trackingNumber?: string | null } = {},
): Promise<{ order: OrderSummary; shipment: ShipmentRecord }> {
  const order = getOrderByNumber(db, orderNumber);
  if (!order) throw new Error("order_not_found");
  if (order.status === "cancelled") throw new Error("order_cancelled");
  if (order.status === "delivered") throw new Error("order_already_delivered");

  const existing = getShipmentByOrderId(db, order.id);
  if (existing?.tracking_number && existing.status !== "failed") {
    const current = getOrderByNumber(db, orderNumber);
    if (!current) throw new Error("order_not_found");
    return { order: current, shipment: existing };
  }

  const confirmed = confirmOrder(db, orderNumber);
  if (!confirmed) throw new Error("order_not_found");

  const provider = resolveProvider(config, options.provider);
  const request = buildShipmentRequest(confirmed);

  transaction(db, () => {
    if (existing) {
      db.prepare(
        `UPDATE shipments SET provider = ?, status = 'creating', last_error = NULL, updated_at = datetime('now') WHERE id = ?`,
      ).run(provider, existing.id);
    } else {
      db.prepare(
        `INSERT INTO shipments (order_id, provider, status) VALUES (?, ?, 'creating')`,
      ).run(confirmed.id, provider);
    }
  });

  try {
    const created = await createWithProvider(
      config,
      provider,
      request,
      options.trackingNumber ?? undefined,
    );
    transaction(db, () => {
      db.prepare(
        `UPDATE shipments
         SET provider = ?, provider_shipment_id = ?, tracking_number = ?, status = ?, last_error = NULL,
             raw_json = ?, updated_at = datetime('now')
         WHERE order_id = ?`,
      ).run(
        created.provider,
        created.providerShipmentId,
        created.trackingNumber,
        created.status,
        JSON.stringify({
          provider: created.provider,
          trackingNumber: created.trackingNumber,
          status: created.status,
        }),
        confirmed.id,
      );
      markOrderShipped(db, confirmed.id, {
        provider: created.provider,
        trackingNumber: created.trackingNumber,
        status: created.status,
      });
      appendAudit(db, {
        action: "order.ship",
        resourceType: "order",
        resourceId: confirmed.number,
        payload: { provider: created.provider, trackingNumber: created.trackingNumber },
      });
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "shipment_create_failed";
    db.prepare(
      `UPDATE shipments SET status = 'failed', last_error = ?, updated_at = datetime('now') WHERE order_id = ?`,
    ).run(message, confirmed.id);
    throw err;
  }

  const shipped = getOrderByNumber(db, orderNumber);
  const shipment = getShipmentByOrderId(db, confirmed.id);
  if (!shipped || !shipment) throw new Error("shipment_persist_failed");
  return { order: shipped, shipment };
}

export function applyTrackingUpdate(db: StoreDb, provider: ShippingProviderId, update: TrackingUpdate): {
  duplicate: boolean;
  order: OrderSummary | null;
} {
  const eventKey = `${provider}:${update.trackingNumber}:${update.status}:${JSON.stringify(
    (update.raw as { timeStamp?: unknown } | null)?.timeStamp ?? "",
  )}`;

  const inserted = db.prepare(
    `INSERT OR IGNORE INTO carrier_events (event_key, provider, tracking_number, payload_json)
     VALUES (?, ?, ?, ?)`,
  ).run(eventKey, provider, update.trackingNumber, JSON.stringify(update.raw ?? {}));

  if (Number(inserted.changes) === 0) {
    const shipment = getShipmentByTracking(db, update.trackingNumber);
    return { duplicate: true, order: shipment ? getOrderByNumber(db, lookupOrderNumber(db, shipment.order_id)) : null };
  }

  let shipment = getShipmentByTracking(db, update.trackingNumber);
  if (!shipment && update.providerShipmentId) {
    const row = db.prepare(
      `SELECT id, order_id, provider, provider_shipment_id, tracking_number, status, last_error
       FROM shipments WHERE provider_shipment_id = ?`,
    ).get(update.providerShipmentId) as ShipmentRecord | undefined;
    shipment = row ?? null;
  }
  if (!shipment) {
    return { duplicate: false, order: null };
  }

  db.prepare(
    `UPDATE shipments SET status = ?, tracking_number = COALESCE(tracking_number, ?), updated_at = datetime('now') WHERE id = ?`,
  ).run(update.status, update.trackingNumber, shipment.id);
  db.prepare(`UPDATE orders SET shipment_status = ?, tracking_number = COALESCE(tracking_number, ?) WHERE id = ?`).run(
    update.status,
    update.trackingNumber,
    shipment.order_id,
  );

  if (update.orderStatus === "cancelled") {
    const orderNumber = lookupOrderNumber(db, shipment.order_id);
    const order = getOrderByNumber(db, orderNumber);
    if (order && order.status !== "delivered") {
      cancelOrder(db, orderNumber);
    }
  } else if (update.orderStatus === "shipped" || update.orderStatus === "delivered") {
    applyFulfillmentStatus(db, shipment.order_id, update.orderStatus, update.status);
  }

  appendAudit(db, {
    action: "shipment.webhook",
    resourceType: "shipment",
    resourceId: update.trackingNumber,
    payload: { provider, status: update.status, orderStatus: update.orderStatus ?? null },
  });

  return { duplicate: false, order: getOrderByNumber(db, lookupOrderNumber(db, shipment.order_id)) };
}

export function parseGenericWebhook(payload: Record<string, unknown>): TrackingUpdate | null {
  const tracking =
    payload.trackingNumber ??
    payload.tracking_number ??
    payload.awb ??
    payload.billCode ??
    payload.WaybillNo;
  if (tracking === undefined || tracking === null || tracking === "") return null;
  const rawStatus = String(payload.status ?? payload.state ?? payload.orderStatus ?? "updated");
  const normalized = rawStatus.toLowerCase();
  let orderStatus: TrackingUpdate["orderStatus"] = null;
  if (["delivered", "delivery", "45"].includes(normalized)) orderStatus = "delivered";
  else if (["cancelled", "canceled", "49"].includes(normalized)) orderStatus = "cancelled";
  else if (["shipped", "picked_up", "out_for_delivery", "in_transit"].includes(normalized)) {
    orderStatus = "shipped";
  }
  return {
    trackingNumber: String(tracking),
    providerShipmentId:
      typeof payload.providerShipmentId === "string"
        ? payload.providerShipmentId
        : typeof payload._id === "string"
          ? payload._id
          : null,
    status: rawStatus,
    orderStatus,
    raw: payload,
  };
}

export function applyCarrierWebhook(
  db: StoreDb,
  provider: ShippingProviderId,
  payload: Record<string, unknown>,
) {
  if (provider === "bosta") return applyBostaWebhook(db, payload);
  const update = parseGenericWebhook(payload);
  if (!update) throw new Error("webhook_payload_invalid");
  return applyTrackingUpdate(db, provider, update);
}

export function applyBostaWebhook(db: StoreDb, payload: Record<string, unknown>) {
  const update = parseBostaWebhook(payload);
  if (!update) throw new Error("webhook_payload_invalid");
  if (!update.providerShipmentId && typeof payload.businessReference === "string") {
    const order = getOrderByNumber(db, payload.businessReference);
    if (order?.tracking_number && !getShipmentByTracking(db, update.trackingNumber)) {
      db.prepare(`UPDATE shipments SET tracking_number = ? WHERE order_id = ?`).run(
        update.trackingNumber,
        order.id,
      );
    }
  }
  return applyTrackingUpdate(db, "bosta", update);
}

function lookupOrderNumber(db: StoreDb, orderId: number): string {
  const row = db.prepare(`SELECT number FROM orders WHERE id = ?`).get(orderId) as { number: string } | undefined;
  if (!row) throw new Error("order_not_found");
  return row.number;
}

export function markOrderDelivered(db: StoreDb, orderNumber: string): OrderSummary | null {
  const order = getOrderByNumber(db, orderNumber);
  if (!order) return null;
  if (order.status === "cancelled") throw new Error("order_cancelled");
  return applyFulfillmentStatus(db, order.id, "delivered", order.shipment_status ?? "delivered");
}
