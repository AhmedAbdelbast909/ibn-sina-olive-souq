import Fastify, {
  FastifyRequest,
  FastifyReply,
} from "fastify";
import type { StoreDb } from "../db/client.js";

export interface SettingsDto {
  name: string;
  whatsapp?: string;
  phone?: string;
  shipping_fee_cents: number;
  free_shipping_threshold_cents: number;
  low_stock_threshold: number;
  store_open?: boolean;
  tagline?: string;
}

export interface CategoryDto {
  id: number;
  name: string;
  slug: string;
}

export interface VariantDto {
  id: number;
  sku?: string | null;
  name: string;
  price_adjust_cents: number;
  stock: number;
}

export interface ImageDto {
  id: number;
  url: string;
  alt_text?: string | null;
  sort_order: number;
}

export interface ProductDto {
  id: number;
  category_id: number | null;
  name: string;
  slug: string;
  description?: string | null;
  base_price_cents: number;
  is_active: boolean;
  created_at: string;
  images: ImageDto[];
  variants: VariantDto[];
}

export interface ProductsListDto {
  data: ProductDto[];
  total: number;
}

export interface OrderItemDto {
  product_id?: number | null;
  variant_id?: number | null;
  product_name: string;
  variant_name?: string | null;
  unit_price_cents: number;
  quantity: number;
  total_cents: number;
}

export interface OrderDto {
  id: number;
  number: string;
  customer_name: string;
  customer_phone: string;
  customer_address?: string | null;
  notes?: string | null;
  status: string;
  subtotal_cents: number;
  shipping_cents: number;
  total_cents: number;
  paid: boolean;
  paid_at?: string | null;
  created_at: string;
  discount_cents?: number;
  coupon_code?: string | null;
  governorate?: string | null;
  city?: string | null;
  shipping_provider?: string | null;
  tracking_number?: string | null;
  shipment_status?: string | null;
  items: OrderItemDto[];
}

export interface PlaceOrderBodyDto {
  customer_name: string;
  customer_phone: string;
  customer_address?: string | null;
  governorate?: string | null;
  city?: string | null;
  notes?: string | null;
  coupon_code?: string | null;
  items: Array<{ variant_id: number; quantity: number }>;
}

export interface StoreDeps {
  db: StoreDb;
  listProducts: (db: StoreDb, args: { search?: string; category?: string; page: number; perPage: number }) => ProductsListDto;
  getProduct: (db: StoreDb, slug: string) => ProductDto | null;
  placeOrder: (db: StoreDb, input: { idempotencyKey: string; customerName: string; customerPhone: string; customerAddress?: string | null; notes?: string | null; items: Array<{ variant_id: number; quantity: number }>; shippingCents: number; governorate?: string | null; city?: string | null; shippingQuote?: { fallbackFeeCents: number; freeShippingThresholdCents: number }; couponCode?: string | null; enforceRiskChecks?: boolean }) => OrderDto;
  onOrderPlaced?: (order: OrderDto) => Promise<void> | void;
  cancelOrder: (db: StoreDb, number: string) => OrderDto | null;
  getOrderByNumber: (db: StoreDb, number: string, phone?: string | null) => OrderDto | null;
  getSettings: (db: StoreDb) => SettingsDto;
  listCategories: (db: StoreDb) => CategoryDto[];
}

export function registerStoreRoutes(app: ReturnType<typeof Fastify>, deps: StoreDeps): void {
  const api = app;

  api.get(
    "/settings",
    async (_request: FastifyRequest, reply: FastifyReply) => {
      return reply.send(deps.getSettings(deps.db));
    },
  );

  api.get(
    "/categories",
    { schema: { response: { 200: { type: "array" } } } },
    async (_request: FastifyRequest, reply: FastifyReply) => {
      return reply.send(deps.listCategories(deps.db));
    },
  );

  api.get(
    "/products",
    {
      schema: {
        querystring: {
          type: "object",
          properties: {
            search: { type: "string" },
            category: { type: "string" },
            page: { type: "string" },
            perPage: { type: "string" },
          },
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const q = request.query as {
        page?: string;
        perPage?: string;
        search?: string;
        category?: string;
      };
      const page = q.page ? Number(q.page) : 1;
      const perPage = q.perPage ? Number(q.perPage) : 20;
      return reply.send(
        deps.listProducts(deps.db, {
          search: q.search,
          category: q.category,
          page: Number.isFinite(page) ? page : 1,
          perPage: Number.isFinite(perPage) ? perPage : 20,
        }),
      );
    },
  );

  api.get(
    "/products/:slug",
    {
      schema: {
        params: { type: "object", properties: { slug: { type: "string" } }, required: ["slug"] },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const product = deps.getProduct(deps.db, (request.params as { slug: string }).slug);
      if (!product) return reply.code(404).send({ error: "product not found" });
      return reply.send(product);
    },
  );

  api.post(
    "/orders",
    {
      schema: {
        headers: {
          type: "object",
          properties: { "idempotency-key": { type: "string" } },
          required: ["idempotency-key"],
        },
        body: {
          type: "object",
          required: ["customer_name", "customer_phone", "customer_address", "governorate", "city", "items"],
          properties: {
            customer_name: { type: "string" },
            customer_phone: { type: "string" },
            customer_address: { type: "string" },
            governorate: { type: "string" },
            city: { type: "string" },
            notes: { type: "string" },
            coupon_code: { type: "string" },
            items: {
              type: "array",
              minItems: 1,
              items: {
                type: "object",
                required: ["variant_id", "quantity"],
                properties: {
                  variant_id: { type: "number" },
                  quantity: { type: "number", minimum: 1 },
                },
              },
            },
          },
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const rawKey = request.headers["idempotency-key"];
      const idempotencyKey =
        typeof rawKey === "string"
          ? rawKey
          : Array.isArray(rawKey)
            ? rawKey[0]
            : undefined;
      if (!idempotencyKey) {
        return reply.code(400).send({ error: "idempotency_key_required" });
      }
      const body = request.body as PlaceOrderBodyDto;
      const settings = deps.getSettings(deps.db);
      if (settings.store_open === false) {
        return reply.code(409).send({ error: "store_closed" });
      }
      try {
        const order = deps.placeOrder(deps.db, {
          idempotencyKey,
          customerName: body.customer_name,
          customerPhone: body.customer_phone,
          customerAddress: body.customer_address,
          governorate: body.governorate,
          city: body.city,
          notes: body.notes,
          couponCode: body.coupon_code,
          enforceRiskChecks: true,
          items: body.items.map((i) => ({ variant_id: i.variant_id, quantity: i.quantity })),
          shippingCents: settings.shipping_fee_cents,
          shippingQuote: {
            fallbackFeeCents: settings.shipping_fee_cents,
            freeShippingThresholdCents: settings.free_shipping_threshold_cents,
          },
        });
        await deps.onOrderPlaced?.(order);
        return reply.send(order);
      } catch (err) {
        if (err instanceof Error && err.name === "InsufficientStockError") {
          return reply.code(409).send({ error: "insufficient_stock" });
        }
        return reply.code(400).send({ error: err instanceof Error ? err.message : "checkout failed" });
      }
    },
  );

  api.get(
    "/orders/:number",
    {
      schema: {
        params: { type: "object", properties: { number: { type: "string" } }, required: ["number"] },
        querystring: {
          type: "object",
          required: ["phone"],
          properties: { phone: { type: "string" } },
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const phone = (request.query as { phone?: string }).phone;
      if (!phone) return reply.code(400).send({ error: "phone_required" });
      const order = deps.getOrderByNumber(
        deps.db,
        (request.params as { number: string }).number,
        phone,
      );
      if (!order) return reply.code(404).send({ error: "order not found" });
      return reply.send(order);
    },
  );

  api.post(
    "/orders/:number/lookup",
    {
      schema: {
        params: { type: "object", properties: { number: { type: "string" } }, required: ["number"] },
        body: {
          type: "object",
          required: ["phone"],
          properties: { phone: { type: "string" } },
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const phone = (request.body as { phone?: string }).phone;
      if (!phone) return reply.code(400).send({ error: "phone_required" });
      const order = deps.getOrderByNumber(
        deps.db,
        (request.params as { number: string }).number,
        phone,
      );
      if (!order) return reply.code(404).send({ error: "order not found" });
      return reply.send(order);
    },
  );
}
