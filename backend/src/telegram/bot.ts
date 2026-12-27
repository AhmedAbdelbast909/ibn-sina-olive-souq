import { Bot, InlineKeyboard, Keyboard } from "grammy";
import type { AppConfig } from "../config.js";
import type { StoreDb } from "../db/client.js";
import { appendAudit } from "../db/client.js";
import { downloadTelegramFile, saveUpload } from "../media/uploads.js";
import { listCarriers, carrierNameAr } from "../shipping/catalog.js";
import { shipOrder, markOrderDelivered } from "../shipping/service.js";
import { isShippingProviderId } from "../shipping/types.js";
import {
  archiveProduct,
  createProduct,
  listInventory,
  setVariantStock,
  updateProduct,
} from "../store/catalog.js";
import { createCoupon } from "../store/coupons.js";
import {
  cancelOrder,
  collectPayment,
  confirmOrder,
  getOrderByNumber,
  listOrders,
  prepareOrder,
  searchOrders,
  type OrderSummary,
} from "../store/orders.js";
import { getProductById, listProducts } from "../store/products.js";
import { clearSession, getSession, setSession, type BotSession } from "../store/sessions.js";
import { getSettings, listCategories, updateSetting, type SettingsInput } from "../store/settings.js";
import { getSalesSummary } from "../store/summary.js";
import { MANAGER_SHORTCUTS, orderStatusAr } from "./ui.js";

export type TelegramRuntime = {
  bot: Bot;
  notifyOrder: (order: OrderSummary) => Promise<void>;
};

type Draft = {
  photos: string[];
  name?: string;
  description?: string;
  priceCents?: number;
  variants: Array<{ name: string; stock: number }>;
  categoryName?: string;
  productId?: number;
  variantId?: number;
  orderNumber?: string;
};

function money(cents: number): string {
  return `${(cents / 100).toFixed(2)} ج.م`;
}

function isOwner(config: AppConfig, userId?: number): boolean {
  return Boolean(userId && config.ownerIds.includes(userId));
}

function draftOf(session: BotSession | null): Draft {
  const draft = (session?.draft ?? {}) as Partial<Draft>;
  return {
    photos: Array.isArray(draft.photos) ? draft.photos : [],
    name: draft.name,
    description: draft.description,
    priceCents: draft.priceCents,
    variants: Array.isArray(draft.variants) ? draft.variants : [],
    categoryName: draft.categoryName,
    productId: draft.productId,
    variantId: draft.variantId,
    orderNumber: draft.orderNumber,
  };
}

function orderText(order: OrderSummary): string {
  const items = order.items
    .map((item) => `• ${item.product_name}${item.variant_name ? ` (${item.variant_name})` : ""} ×${item.quantity}`)
    .join("\n");
  return [
    `طلب ${order.number}`,
    `الحالة: ${orderStatusAr(order.status)}`,
    `العميل: ${order.customer_name}`,
    `الموبايل: ${order.customer_phone}`,
    `العنوان: ${[order.governorate, order.city, order.customer_address].filter(Boolean).join(" - ")}`,
    items,
    `الإجمالي: ${money(order.total_cents)}`,
    `التحصيل: ${order.paid ? "تم التحصيل" : "لسه"}`,
    order.tracking_number ? `التتبع: ${order.tracking_number}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function orderKeyboard(order: OrderSummary): InlineKeyboard {
  const kb = new InlineKeyboard();
  if (order.status === "pending") kb.text("تأكيد", `ord:confirm:${order.number}`).text("إلغاء", `ord:cancelask:${order.number}`).row();
  if (order.status === "confirmed") kb.text("تجهيز", `ord:prepare:${order.number}`).row();
  if (["confirmed", "preparing"].includes(order.status)) {
    kb.text("شحن", `ord:shipask:${order.number}`).text("إلغاء", `ord:cancelask:${order.number}`).row();
  }
  if (order.status === "shipped") kb.text("تم التسليم", `ord:deliver:${order.number}`).row();
  if (order.status === "delivered" && !order.paid) kb.text("تم التحصيل", `ord:collect:${order.number}`).row();
  kb.text("رقم العميل", `ord:phone:${order.number}`).row();
  kb.text("القائمة", "menu:home");
  return kb;
}

function managerKeyboard(): Keyboard {
  return new Keyboard()
    .text(MANAGER_SHORTCUTS.newOrders)
    .text(MANAGER_SHORTCUTS.stock)
    .row()
    .text(MANAGER_SHORTCUTS.summary)
    .text(MANAGER_SHORTCUTS.menu)
    .resized()
    .persistent();
}

function dashboardText(db: StoreDb, settingsInput: SettingsInput): string {
  const summary = getSalesSummary(db);
  const settings = getSettings(db, settingsInput);
  const low = listInventory(db).filter((item) => item.stock <= settings.low_stock_threshold);
  return [
    "أهلاً بيك. دي نظرة سريعة على المتجر:",
    `طلبات جديدة: ${summary.pending_count}`,
    `مخزون منخفض: ${low.length}`,
    `مستحق بعد التسليم: ${money(summary.uncollected_cents)}`,
    "اختار المهمة من القائمة أو من الأزرار تحت.",
  ].join("\n");
}

function mainMenu(): InlineKeyboard {
  return new InlineKeyboard()
    .text("إضافة منتج", "menu:add")
    .text("المنتجات", "menu:products")
    .row()
    .text("الطلبات", "menu:orders")
    .text("المخزون", "menu:stock")
    .row()
    .text("ملخص المبيعات", "menu:summary")
    .text("إعدادات المتجر", "menu:settings")
    .row()
    .text("كوبون جديد", "menu:coupon");
}

function ordersMenu(): InlineKeyboard {
  return new InlineKeyboard()
    .text("جديدة", "menu:orders:pending")
    .text("مؤكدة", "menu:orders:confirmed")
    .row()
    .text("تحت التجهيز", "menu:orders:preparing")
    .text("تم الشحن", "menu:orders:shipped")
    .row()
    .text("مسلّمة", "menu:orders:delivered")
    .text("ملغية", "menu:orders:cancelled")
    .row()
    .text("بحث برقم أو موبايل", "menu:orders:search")
    .text("القائمة", "menu:home");
}

export function isTelegramOwner(config: AppConfig, userId?: number): boolean {
  return isOwner(config, userId);
}

export function createTelegramBot(
  config: AppConfig,
  db: StoreDb,
  settingsInput: SettingsInput,
): TelegramRuntime | null {
  if (!config.TELEGRAM_BOT_TOKEN) return null;
  const bot = new Bot(config.TELEGRAM_BOT_TOKEN);

  const save = (userId: number, session: BotSession) => setSession(db, userId, session);
  const reset = (userId: number) => clearSession(db, userId);

  bot.use(async (ctx, next) => {
    if (!isOwner(config, ctx.from?.id)) {
      if (ctx.chat) await ctx.reply("البوت ده لصاحب المتجر فقط.");
      return;
    }
    await next();
  });

  bot.command("start", async (ctx) => {
    if (ctx.from) reset(ctx.from.id);
    await ctx.reply(dashboardText(db, settingsInput), { reply_markup: managerKeyboard() });
    await ctx.reply("القائمة الرئيسية", { reply_markup: mainMenu() });
  });

  bot.command("help", async (ctx) => {
    await ctx.reply(
      [
        "أوامر سريعة:",
        "/start لوحة المتجر",
        "/help المساعدة دي",
        "/cancel إلغاء الخطوة الحالية",
        "الأزرار تحت الشاشة: الطلبات الجديدة، المخزون، ملخص المبيعات، القائمة.",
        "من الطلب تقدر تأكد أو تجهّز أو تشحن أو تسلّم أو تحصّل. التحصيل منفصل عن التسليم.",
      ].join("\n"),
      { reply_markup: managerKeyboard() },
    );
  });

  bot.command("cancel", async (ctx) => {
    if (ctx.from) reset(ctx.from.id);
    await ctx.reply("اتلغت الخطوة الحالية.", { reply_markup: mainMenu() });
  });

  bot.callbackQuery("menu:home", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (ctx.from) reset(ctx.from.id);
    await ctx.reply("القائمة الرئيسية", { reply_markup: mainMenu() });
  });

  bot.callbackQuery("menu:add", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    save(ctx.from.id, { mode: "add_product", step: "photos", draft: { photos: [], variants: [] } });
    await ctx.reply("ابعت صور المنتج. لما تخلص ابعت: تم\nلو مش عايز صور ابعت: تخطي");
  });

  bot.callbackQuery("menu:products", async (ctx) => {
    await ctx.answerCallbackQuery();
    const products = listProducts(db, { perPage: 8, includeInactive: true }).data;
    if (!products.length) {
      await ctx.reply("مفيش منتجات.", { reply_markup: mainMenu() });
      return;
    }
    const kb = new InlineKeyboard();
    for (const product of products) {
      kb.text(`${product.is_active ? "" : "مؤرشف · "}${product.name}`, `prd:${product.id}`).row();
    }
    kb.text("بحث", "menu:products:search").text("القائمة", "menu:home");
    await ctx.reply("اختار منتج:", { reply_markup: kb });
  });

  bot.callbackQuery("menu:products:search", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    save(ctx.from.id, { mode: "search_product" });
    await ctx.reply("اكتب اسم المنتج.");
  });

  bot.callbackQuery(/prd:(\d+)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const product = getProductById(db, Number(ctx.match[1]));
    if (!product) {
      await ctx.reply("المنتج مش موجود.");
      return;
    }
    const stock = product.variants.map((variant) => `${variant.name}: ${variant.stock}`).join("، ");
    const kb = new InlineKeyboard()
      .text(product.is_active ? "إخفاء" : "نشر", `prdact:${product.is_active ? "hide" : "show"}:${product.id}`)
      .text("تعديل السعر", `prdact:price:${product.id}`)
      .row()
      .text("أرشفة", `prdact:archiveask:${product.id}`)
      .text("القائمة", "menu:home");
    await ctx.reply(
      `${product.name}\nالسعر: ${money(product.base_price_cents)}\nالحالة: ${product.is_active ? "ظاهر" : "مخفي"}\nالمخزون: ${stock}`,
      { reply_markup: kb },
    );
  });

  bot.callbackQuery(/prdact:(hide|show|price|archiveask|archive):(\d+)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const action = ctx.match[1];
    const id = Number(ctx.match[2]);
    if (action === "hide" || action === "show") {
      const product = updateProduct(db, id, { active: action === "show" });
      appendAudit(db, { actorTelegramId: ctx.from?.id, action: `product.${action}`, resourceType: "product", resourceId: String(id) });
      await ctx.reply(product ? `تم تحديث ${product.name}` : "المنتج مش موجود", { reply_markup: mainMenu() });
      return;
    }
    if (action === "price") {
      if (!ctx.from) return;
      save(ctx.from.id, { mode: "edit_price", draft: { productId: id, photos: [], variants: [] } });
      await ctx.reply("ابعت السعر الجديد بالجنيه.");
      return;
    }
    if (action === "archiveask") {
      await ctx.reply("متأكد إنك عايز تأرشف المنتج؟ مش هيظهر للعملاء.", {
        reply_markup: new InlineKeyboard().text("تأكيد الأرشفة", `prdact:archive:${id}`).text("رجوع", "menu:products"),
      });
      return;
    }
    const product = archiveProduct(db, id);
    appendAudit(db, { actorTelegramId: ctx.from?.id, action: "product.archive", resourceType: "product", resourceId: String(id) });
    await ctx.reply(product ? `اتأرشف ${product.name}` : "المنتج مش موجود", { reply_markup: mainMenu() });
  });

  bot.callbackQuery("menu:orders", async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply("اختار حالة الطلبات:", { reply_markup: ordersMenu() });
  });

  bot.callbackQuery(/menu:orders:(pending|confirmed|preparing|shipped|delivered|cancelled|all)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const status = ctx.match[1] === "all" ? undefined : ctx.match[1];
    const list = listOrders(db, { status, perPage: 8 });
    if (!list.data.length) {
      await ctx.reply("مفيش طلبات هنا دلوقتي.", { reply_markup: ordersMenu() });
      return;
    }
    for (const order of list.data) {
      await ctx.reply(orderText(order), { reply_markup: orderKeyboard(order) });
    }
  });

  bot.callbackQuery("menu:orders:search", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    save(ctx.from.id, { mode: "search_order" });
    await ctx.reply("ابعت رقم الطلب أو رقم الموبايل.");
  });

  bot.callbackQuery("menu:stock", async (ctx) => {
    await ctx.answerCallbackQuery();
    const settings = getSettings(db, settingsInput);
    const inventory = listInventory(db);
    const low = inventory.filter((item) => item.stock <= settings.low_stock_threshold);
    const lines = inventory.map((item) => {
      const flag = item.stock === 0 ? "خلص" : item.stock <= settings.low_stock_threshold ? "قرب يخلص" : "";
      return `${item.product_name} / ${item.variant_name}: ${item.stock}${flag ? ` (${flag})` : ""}`;
    });
    const kb = new InlineKeyboard();
    for (const item of inventory.slice(0, 8)) {
      kb.text(`تعديل ${item.variant_name}`, `stk:${item.variant_id}`).row();
    }
    kb.text("المخزون المنخفض فقط", "menu:stock:low").text("القائمة", "menu:home");
    await ctx.reply(
      `${lines.join("\n") || "مفيش مخزون."}${low.length ? `\n\nتنبيه: ${low.length} صنف قرب يخلص أو خلص.` : ""}`,
      { reply_markup: kb },
    );
  });

  bot.callbackQuery("menu:stock:low", async (ctx) => {
    await ctx.answerCallbackQuery();
    const settings = getSettings(db, settingsInput);
    const low = listInventory(db).filter((item) => item.stock <= settings.low_stock_threshold);
    if (!low.length) {
      await ctx.reply("مفيش أصناف منخفضة دلوقتي.", { reply_markup: mainMenu() });
      return;
    }
    const kb = new InlineKeyboard();
    for (const item of low.slice(0, 8)) {
      kb.text(`تعديل ${item.product_name} / ${item.variant_name}`, `stk:${item.variant_id}`).row();
    }
    kb.text("كل المخزون", "menu:stock").text("القائمة", "menu:home");
    await ctx.reply(
      low.map((item) => `${item.product_name} / ${item.variant_name}: ${item.stock}`).join("\n"),
      { reply_markup: kb },
    );
  });

  bot.callbackQuery(/stk:(\d+)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    save(ctx.from.id, { mode: "stock_update", draft: { variantId: Number(ctx.match[1]), photos: [], variants: [] } });
    await ctx.reply("ابعت الكمية الجديدة. مينفعش رقم سالب.");
  });

  bot.callbackQuery("menu:summary", async (ctx) => {
    await ctx.answerCallbackQuery();
    const summary = getSalesSummary(db);
    await ctx.reply(
      [
        `عدد الطلبات: ${summary.orders_count}`,
        `قيد الانتظار: ${summary.pending_count}`,
        `تم التسليم: ${summary.delivered_count}`,
        `ملغي: ${summary.cancelled_count}`,
        `قيمة الطلبات: ${money(summary.sales_cents)}`,
        `تم تحصيله: ${money(summary.collected_cents)}`,
        `مستحق بعد التسليم: ${money(summary.uncollected_cents)}`,
      ].join("\n"),
      { reply_markup: mainMenu() },
    );
  });

  bot.callbackQuery("menu:settings", async (ctx) => {
    await ctx.answerCallbackQuery();
    const settings = getSettings(db, settingsInput);
    await ctx.reply(
      [
        `الاسم: ${settings.name}`,
        `الموبايل: ${settings.phone || "مش متسجل"}`,
        `واتساب: ${settings.whatsapp || "مش متسجل"}`,
        `الشحن الافتراضي: ${money(settings.shipping_fee_cents)}`,
        `حد المخزون المنخفض: ${settings.low_stock_threshold}`,
        `المتجر: ${settings.store_open === false ? "مقفول" : "مفتوح"}`,
      ].join("\n"),
      {
        reply_markup: new InlineKeyboard()
          .text("الاسم", "set:store_name")
          .text("الموبايل", "set:phone")
          .row()
          .text("واتساب", "set:whatsapp")
          .text("رسوم الشحن", "set:shipping_fee_cents")
          .row()
          .text("حد المخزون", "set:low_stock_threshold")
          .text(settings.store_open === false ? "فتح المتجر" : "قفل المتجر", "set:toggle_open")
          .row()
          .text("القائمة", "menu:home"),
      },
    );
  });

  bot.callbackQuery("set:toggle_open", async (ctx) => {
    await ctx.answerCallbackQuery();
    const settings = getSettings(db, settingsInput);
    const next = settings.store_open === false;
    updateSetting(db, "store_open", next);
    appendAudit(db, { actorTelegramId: ctx.from?.id, action: "settings.store_open", resourceType: "settings", payload: { open: next } });
    await ctx.reply(next ? "المتجر اتفتح." : "المتجر اتقفل. العملاء مش هيقدروا يطلبوا.", { reply_markup: mainMenu() });
  });

  bot.callbackQuery(/set:(store_name|phone|whatsapp|shipping_fee_cents|low_stock_threshold)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    save(ctx.from.id, { mode: "setting", step: ctx.match[1] });
    await ctx.reply("ابعت القيمة الجديدة.");
  });

  bot.callbackQuery("menu:coupon", async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply("ابعت الكوبون بالشكل ده:\nكوبون SAVE10 10\nيعني خصم 10٪");
  });

  bot.callbackQuery(/ord:shipask:(.+)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const number = ctx.match[1];
    const kb = new InlineKeyboard();
    for (const carrier of listCarriers(config)) {
      if (carrier.mode === "api" && !carrier.configured) continue;
      kb.text(carrier.nameAr, `ord:ship:${carrier.id}:${number}`).row();
    }
    kb.text("رجوع", "menu:orders");
    await ctx.reply(`اختار شركة الشحن للطلب ${number}. الشركات اللي من غير API محتاجة رقم تتبع بعدين.`, {
      reply_markup: kb,
    });
  });

  bot.callbackQuery(/ord:ship:([a-z0-9]+):(.+)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const provider = ctx.match[1];
    const number = ctx.match[2];
    if (!isShippingProviderId(provider)) {
      await ctx.reply("شركة الشحن مش معروفة.");
      return;
    }
    try {
      const shipped = await shipOrder(db, config, number, { provider });
      appendAudit(db, {
        actorTelegramId: ctx.from?.id,
        action: "order.ship",
        resourceType: "order",
        resourceId: number,
        payload: { provider },
      });
      await ctx.reply(
        `اتشحن بـ ${carrierNameAr(provider)}\n${orderText(shipped.order)}`,
        { reply_markup: orderKeyboard(shipped.order) },
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "حصل خطأ";
      if (message.endsWith("_tracking_required")) {
        save(ctx.from?.id ?? 0, { mode: "shiptrack", step: `${provider}:${number}` });
        await ctx.reply("ابعت رقم التتبع من الشركة.");
        return;
      }
      await ctx.reply(message);
    }
  });

  bot.callbackQuery(/ord:cancelask:(.+)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const number = ctx.match[1];
    await ctx.reply(`متأكد تلغي الطلب ${number}؟ المخزون هيرجع.`, {
      reply_markup: new InlineKeyboard().text("تأكيد الإلغاء", `ord:cancel:${number}`).text("رجوع", "menu:orders"),
    });
  });

  bot.callbackQuery(/ord:phone:(.+)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const order = getOrderByNumber(db, ctx.match[1]);
    if (!order) {
      await ctx.reply("الطلب مش موجود.");
      return;
    }
    await ctx.reply(`رقم العميل للطلب ${order.number}:\n${order.customer_phone}`);
  });

  bot.callbackQuery(/ord:(confirm|cancel|prepare|deliver|collect):(.+)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const action = ctx.match[1];
    const number = ctx.match[2];
    try {
      let order = getOrderByNumber(db, number);
      if (!order) {
        await ctx.reply("الطلب مش موجود.");
        return;
      }
      if (action === "confirm") order = confirmOrder(db, number);
      if (action === "cancel") order = cancelOrder(db, number);
      if (action === "prepare") order = prepareOrder(db, number);
      if (action === "deliver") order = markOrderDelivered(db, number);
      if (action === "collect") order = collectPayment(db, number);
      if (!order) {
        await ctx.reply("معرفتش أحدّث الطلب.");
        return;
      }
      appendAudit(db, {
        actorTelegramId: ctx.from?.id,
        action: `order.${action}`,
        resourceType: "order",
        resourceId: number,
      });
      await ctx.reply(orderText(order), { reply_markup: orderKeyboard(order) });
    } catch (err) {
      await ctx.reply(err instanceof Error ? err.message : "حصل خطأ");
    }
  });

  bot.on("message:photo", async (ctx) => {
    if (!ctx.from) return;
    const session = getSession(db, ctx.from.id);
    if (session?.mode !== "add_product" || session.step !== "photos") return;
    const photo = ctx.message.photo.at(-1);
    if (!photo) return;
    try {
      const file = await ctx.api.getFile(photo.file_id);
      if (!file.file_path) throw new Error("telegram_file_missing");
      const bytes = await downloadTelegramFile(config.TELEGRAM_BOT_TOKEN!, file.file_path);
      const url = saveUpload(config.UPLOAD_DIR, bytes, "image/jpeg");
      const draft = draftOf(session);
      draft.photos.push(url);
      save(ctx.from.id, { mode: "add_product", step: "photos", draft });
      await ctx.reply(`اتحفظت الصورة رقم ${draft.photos.length}. ابعت صورة تانية أو اكتب: تم`);
    } catch (err) {
      await ctx.reply(err instanceof Error ? err.message : "معرفتش أحفظ الصورة");
    }
  });

  bot.on("message:text", async (ctx) => {
    if (!ctx.from) return;
    const text = ctx.message.text.trim();
    if (text.startsWith("/")) return;

    if (text === MANAGER_SHORTCUTS.menu) {
      reset(ctx.from.id);
      await ctx.reply(dashboardText(db, settingsInput), { reply_markup: mainMenu() });
      return;
    }
    if (text === MANAGER_SHORTCUTS.newOrders) {
      reset(ctx.from.id);
      const list = listOrders(db, { status: "pending", perPage: 8 });
      if (!list.data.length) {
        await ctx.reply("مفيش طلبات جديدة دلوقتي.", { reply_markup: ordersMenu() });
        return;
      }
      for (const order of list.data) {
        await ctx.reply(orderText(order), { reply_markup: orderKeyboard(order) });
      }
      return;
    }
    if (text === MANAGER_SHORTCUTS.stock) {
      reset(ctx.from.id);
      const settings = getSettings(db, settingsInput);
      const inventory = listInventory(db);
      const low = inventory.filter((item) => item.stock <= settings.low_stock_threshold);
      const lines = inventory.map((item) => {
        const flag = item.stock === 0 ? "خلص" : item.stock <= settings.low_stock_threshold ? "قرب يخلص" : "";
        return `${item.product_name} / ${item.variant_name}: ${item.stock}${flag ? ` (${flag})` : ""}`;
      });
      const kb = new InlineKeyboard();
      for (const item of inventory.slice(0, 8)) {
        kb.text(`تعديل ${item.variant_name}`, `stk:${item.variant_id}`).row();
      }
      kb.text("المخزون المنخفض فقط", "menu:stock:low").text("القائمة", "menu:home");
      await ctx.reply(
        `${lines.join("\n") || "مفيش مخزون."}${low.length ? `\n\nتنبيه: ${low.length} صنف قرب يخلص أو خلص.` : ""}`,
        { reply_markup: kb },
      );
      return;
    }
    if (text === MANAGER_SHORTCUTS.summary) {
      reset(ctx.from.id);
      const summary = getSalesSummary(db);
      await ctx.reply(
        [
          `عدد الطلبات: ${summary.orders_count}`,
          `قيد الانتظار: ${summary.pending_count}`,
          `تم التسليم: ${summary.delivered_count}`,
          `ملغي: ${summary.cancelled_count}`,
          `قيمة الطلبات: ${money(summary.sales_cents)}`,
          `تم تحصيله: ${money(summary.collected_cents)}`,
          `مستحق بعد التسليم: ${money(summary.uncollected_cents)}`,
        ].join("\n"),
        { reply_markup: mainMenu() },
      );
      return;
    }

    const session = getSession(db, ctx.from.id);

    if (/^كوبون\s+([A-Za-z0-9_-]+)\s+(\d{1,2})$/i.test(text)) {
      const match = text.match(/^كوبون\s+([A-Za-z0-9_-]+)\s+(\d{1,2})$/i);
      try {
        const coupon = createCoupon(db, { code: match![1], kind: "percent", value: Number(match![2]) });
        appendAudit(db, { actorTelegramId: ctx.from.id, action: "coupon.create", resourceType: "coupon", resourceId: coupon.code });
        await ctx.reply(`اتعمل الكوبون ${coupon.code} بخصم ${coupon.value}٪`, { reply_markup: mainMenu() });
      } catch (err) {
        await ctx.reply(err instanceof Error ? err.message : "معرفتش أعمل الكوبون");
      }
      return;
    }

    if (!session) return;
    const draft = draftOf(session);

    try {
      if (session.mode === "search_product") {
        reset(ctx.from.id);
        const products = listProducts(db, { search: text, perPage: 8, includeInactive: true }).data;
        if (!products.length) {
          await ctx.reply("ملقيتش منتجات.", { reply_markup: mainMenu() });
          return;
        }
        const kb = new InlineKeyboard();
        for (const product of products) kb.text(product.name, `prd:${product.id}`).row();
        await ctx.reply("نتائج البحث:", { reply_markup: kb });
        return;
      }

      if (session.mode === "shiptrack" && session.step) {
        const [provider, number] = session.step.split(":");
        if (!isShippingProviderId(provider) || !number) {
          reset(ctx.from.id);
          await ctx.reply("طلب الشحن مش واضح. ابدأ من الطلب تاني.");
          return;
        }
        const shipped = await shipOrder(db, config, number, { provider, trackingNumber: text });
        reset(ctx.from.id);
        await ctx.reply(orderText(shipped.order), { reply_markup: orderKeyboard(shipped.order) });
        return;
      }

      if (session.mode === "search_order") {
        reset(ctx.from.id);
        const orders = searchOrders(db, text);
        if (!orders.length) {
          await ctx.reply("ملقيتش طلب.", { reply_markup: ordersMenu() });
          return;
        }
        for (const order of orders) await ctx.reply(orderText(order), { reply_markup: orderKeyboard(order) });
        return;
      }

      if (session.mode === "stock_update" && draft.variantId) {
        const stock = Number(text);
        setVariantStock(db, draft.variantId, stock);
        appendAudit(db, { actorTelegramId: ctx.from.id, action: "stock.update", resourceType: "variant", resourceId: String(draft.variantId), payload: { stock } });
        reset(ctx.from.id);
        await ctx.reply(`المخزون اتحدّث لـ ${stock}`, { reply_markup: mainMenu() });
        return;
      }

      if (session.mode === "edit_price" && draft.productId) {
        const priceCents = Math.round(Number(text) * 100);
        const product = updateProduct(db, draft.productId, { priceCents });
        reset(ctx.from.id);
        await ctx.reply(product ? `سعر ${product.name} بقى ${money(product.base_price_cents)}` : "المنتج مش موجود", {
          reply_markup: mainMenu(),
        });
        return;
      }

      if (session.mode === "setting" && session.step) {
        const key = session.step;
        if (key === "shipping_fee_cents") updateSetting(db, key, Math.round(Number(text) * 100));
        else if (key === "low_stock_threshold") updateSetting(db, key, Number(text));
        else updateSetting(db, key, text);
        appendAudit(db, { actorTelegramId: ctx.from.id, action: "settings.update", resourceType: "settings", resourceId: key });
        reset(ctx.from.id);
        await ctx.reply("الإعداد اتحفظ.", { reply_markup: mainMenu() });
        return;
      }

      if (session.mode !== "add_product") return;

      if (session.step === "photos") {
        if (text !== "تم" && text !== "تخطي") {
          await ctx.reply("ابعت صورة، أو اكتب تم / تخطي.");
          return;
        }
        save(ctx.from.id, { mode: "add_product", step: "name", draft });
        await ctx.reply("اكتب اسم المنتج.");
        return;
      }
      if (session.step === "name") {
        draft.name = text;
        save(ctx.from.id, { mode: "add_product", step: "description", draft });
        await ctx.reply("اكتب وصف المنتج، أو تخطي.");
        return;
      }
      if (session.step === "description") {
        draft.description = text === "تخطي" ? "" : text;
        save(ctx.from.id, { mode: "add_product", step: "price", draft });
        await ctx.reply("اكتب السعر بالجنيه.");
        return;
      }
      if (session.step === "price") {
        const price = Number(text);
        if (!Number.isFinite(price) || price < 0) {
          await ctx.reply("اكتب سعر صحيح.");
          return;
        }
        draft.priceCents = Math.round(price * 100);
        save(ctx.from.id, { mode: "add_product", step: "variants", draft });
        await ctx.reply("المنتج له أصناف؟ اكتب نعم أو لا.");
        return;
      }
      if (session.step === "variants") {
        if (text === "لا") {
          save(ctx.from.id, { mode: "add_product", step: "stock", draft });
          await ctx.reply("اكتب كمية المخزون.");
          return;
        }
        if (text === "نعم") {
          save(ctx.from.id, { mode: "add_product", step: "variant_line", draft });
          await ctx.reply("ابعت كل صنف في سطر: الاسم الكمية\nمثال:\nأسود 10\nولما تخلص اكتب: تم");
          return;
        }
        await ctx.reply("اكتب نعم أو لا.");
        return;
      }
      if (session.step === "variant_line") {
        if (text === "تم") {
          if (!draft.variants.length) {
            await ctx.reply("ضيف صنف واحد على الأقل.");
            return;
          }
          save(ctx.from.id, { mode: "add_product", step: "category", draft });
          await ctx.reply(`اختار قسم أو اكتب اسم قسم جديد:\n${listCategories(db).map((cat) => cat.name).join("، ")}`);
          return;
        }
        const parts = text.split(/\s+/);
        const stock = Number(parts.at(-1));
        const name = parts.slice(0, -1).join(" ");
        if (!name || !Number.isInteger(stock) || stock < 0) {
          await ctx.reply("الصيغة: الاسم الكمية");
          return;
        }
        draft.variants.push({ name, stock });
        save(ctx.from.id, { mode: "add_product", step: "variant_line", draft });
        await ctx.reply(`اتضاف ${name}. ابعت صنف تاني أو تم.`);
        return;
      }
      if (session.step === "stock") {
        const stock = Number(text);
        if (!Number.isInteger(stock) || stock < 0) {
          await ctx.reply("اكتب كمية صحيحة.");
          return;
        }
        draft.variants = [{ name: "افتراضي", stock }];
        save(ctx.from.id, { mode: "add_product", step: "category", draft });
        await ctx.reply(`اختار قسم أو اكتب اسم قسم جديد:\n${listCategories(db).map((cat) => cat.name).join("، ")}`);
        return;
      }
      if (session.step === "category") {
        draft.categoryName = text;
        save(ctx.from.id, { mode: "add_product", step: "confirm", draft });
        await ctx.reply(
          [
            "راجع المنتج:",
            `الاسم: ${draft.name}`,
            `السعر: ${money(draft.priceCents ?? 0)}`,
            `الأصناف: ${draft.variants.map((variant) => `${variant.name} (${variant.stock})`).join("، ")}`,
            `القسم: ${draft.categoryName}`,
            `الصور: ${draft.photos.length}`,
            "اكتب تأكيد أو إلغاء.",
          ].join("\n"),
        );
        return;
      }
      if (session.step === "confirm") {
        if (text === "إلغاء" || text === "الغاء") {
          reset(ctx.from.id);
          await ctx.reply("اتلغى إضافة المنتج.", { reply_markup: mainMenu() });
          return;
        }
        if (text !== "تأكيد") {
          await ctx.reply("اكتب تأكيد أو إلغاء.");
          return;
        }
        const product = createProduct(db, {
          name: draft.name ?? "",
          description: draft.description,
          priceCents: draft.priceCents ?? 0,
          categoryName: draft.categoryName,
          variants: draft.variants,
          imageUrls: draft.photos,
        });
        appendAudit(db, { actorTelegramId: ctx.from.id, action: "product.create", resourceType: "product", resourceId: String(product.id) });
        reset(ctx.from.id);
        await ctx.reply(`اتضاف المنتج ${product.name}`, { reply_markup: mainMenu() });
      }
    } catch (err) {
      await ctx.reply(err instanceof Error ? err.message : "حصل خطأ");
    }
  });

  bot.catch((err) => {
    console.error("telegram bot error", err.error);
  });

  return {
    bot,
    notifyOrder: async (order) => {
      for (const ownerId of config.ownerIds) {
        await bot.api.sendMessage(ownerId, `طلب جديد\n${orderText(order)}`, {
          reply_markup: orderKeyboard(order),
        });
      }
    },
  };
}

export async function startTelegramBot(config: AppConfig, runtime: TelegramRuntime): Promise<void> {
  if (config.TELEGRAM_MODE === "webhook") {
    await runtime.bot.init();
    await runtime.bot.api.setWebhook(`${config.PUBLIC_BASE_URL.replace(/\/+$/, "")}/telegram/webhook`);
    return;
  }
  void runtime.bot.start();
}
