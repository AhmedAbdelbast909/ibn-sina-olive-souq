import { Bot, InlineKeyboard, Keyboard } from "grammy";
import type { AppConfig } from "../config.js";
import type { StoreDb } from "../db/client.js";
import { appendAudit } from "../db/client.js";
import { downloadTelegramFile, saveUpload } from "../media/uploads.js";
import { listCarriers, carrierNameAr } from "../shipping/catalog.js";
import { shipOrder, markOrderDelivered } from "../shipping/service.js";
import { isShippingProviderId } from "../shipping/types.js";
import {
  addProductImage,
  addProductVariant,
  archiveProduct,
  createProduct,
  deleteCategoryIfEmpty,
  ensureCategory,
  listInventory,
  renameCategory,
  setVariantStock,
  updateProduct,
} from "../store/catalog.js";
import { createCoupon, listCoupons, setCouponActive } from "../store/coupons.js";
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
import { blockPhone, listBlockedPhones, unblockPhone } from "../store/risk.js";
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
  categoryId?: number;
  couponKind?: "percent" | "fixed";
  couponCode?: string;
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
    categoryId: draft.categoryId,
    couponKind: draft.couponKind,
    couponCode: draft.couponCode,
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
    .text(MANAGER_SHORTCUTS.addProduct)
    .text(MANAGER_SHORTCUTS.products)
    .row()
    .text(MANAGER_SHORTCUTS.newOrders)
    .text(MANAGER_SHORTCUTS.stock)
    .row()
    .text(MANAGER_SHORTCUTS.settings)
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
    .text("المنتجات", "menu:products:1")
    .row()
    .text("الأقسام", "menu:categories")
    .text("الطلبات", "menu:orders")
    .row()
    .text("المخزون", "menu:stock:1")
    .text("الكوبونات", "menu:coupons:1")
    .row()
    .text("إعدادات المتجر", "menu:settings")
    .text("ملخص المبيعات", "menu:summary")
    .row()
    .text("أرقام محظورة", "menu:phones:1");
}

function productKeyboard(product: {
  id: number;
  is_active: boolean;
  variants: Array<{ id: number; name: string }>;
}): InlineKeyboard {
  const kb = new InlineKeyboard()
    .text("تعديل الاسم", `prdact:name:${product.id}`)
    .text("تعديل الوصف", `prdact:desc:${product.id}`)
    .row()
    .text("تعديل السعر", `prdact:price:${product.id}`)
    .text("تغيير القسم", `prdact:cat:${product.id}`)
    .row()
    .text("إضافة صور", `prdact:photos:${product.id}`)
    .text("إضافة صنف", `prdact:variant:${product.id}`)
    .row();
  for (const variant of product.variants.slice(0, 6)) {
    kb.text(`مخزون ${variant.name}`, `stk:${variant.id}`).row();
  }
  kb.text(product.is_active ? "إخفاء" : "نشر", `prdact:${product.is_active ? "hide" : "show"}:${product.id}`)
    .text("حذف", `prdact:archiveask:${product.id}`)
    .row()
    .text("المنتجات", "menu:products:1")
    .text("القائمة", "menu:home");
  return kb;
}

function ownerError(err: unknown): string {
  const message = err instanceof Error ? err.message : "حصل خطأ";
  const mapped: Record<string, string> = {
    category_not_empty: "القسم فيه منتجات. انقل المنتجات لقسم تاني الأول.",
    category_not_found: "القسم مش موجود.",
    category_name_required: "اكتب اسم قسم أوضح.",
    product_not_found: "المنتج مش موجود.",
    product_name_invalid: "اكتب اسم منتج أوضح.",
    product_price_invalid: "اكتب سعر صحيح.",
    stock_invalid: "اكتب كمية صحيحة.",
    variant_name_required: "اكتب اسم الصنف.",
    coupon_code_required: "اكتب كود الكوبون.",
    coupon_value_invalid: "اكتب قيمة خصم صحيحة.",
    coupon_percent_too_high: "الخصم المئوي مينفعش يعدي 90٪.",
    coupon_create_failed: "معرفتش أعمل الكوبون.",
  };
  return mapped[message] || message;
}

function addCategoryKeyboard(db: StoreDb): InlineKeyboard {
  const kb = new InlineKeyboard();
  for (const category of listCategories(db)) kb.text(category.name, `add:cat:${category.id}`).row();
  kb.text("قسم جديد", "add:cat:new").text("من غير قسم", "add:cat:none").row();
  kb.text("إلغاء", "add:cancel");
  return kb;
}

function addConfirmText(draft: Draft): string {
  return [
    "راجع المنتج:",
    `الاسم: ${draft.name}`,
    `الوصف: ${draft.description || "من غير وصف"}`,
    `السعر: ${money(draft.priceCents ?? 0)}`,
    `الأصناف: ${draft.variants.map((variant) => `${variant.name} (${variant.stock})`).join("، ")}`,
    `القسم: ${draft.categoryName || "من غير قسم"}`,
    `الصور: ${draft.photos.length}`,
  ].join("\n");
}

function stockView(
  db: StoreDb,
  settingsInput: SettingsInput,
  page: number,
  lowOnly: boolean,
): { text: string; keyboard: InlineKeyboard } {
  const settings = getSettings(db, settingsInput);
  const inventory = listInventory(db);
  const source = lowOnly
    ? inventory.filter((item) => item.stock <= settings.low_stock_threshold)
    : inventory;
  const perPage = 6;
  const pages = Math.max(1, Math.ceil(source.length / perPage));
  const current = Math.min(Math.max(page, 1), pages);
  const slice = source.slice((current - 1) * perPage, current * perPage);
  const lines = slice.map((item) => {
    const flag = item.stock === 0 ? "خلص" : item.stock <= settings.low_stock_threshold ? "قرب يخلص" : "";
    return `${item.product_name} / ${item.variant_name}: ${item.stock}${flag ? ` (${flag})` : ""}`;
  });
  const kb = new InlineKeyboard();
  for (const item of slice) {
    kb.text(`تعديل ${item.variant_name}`, `stk:${item.variant_id}`).row();
  }
  const prefix = lowOnly ? "menu:stock:low" : "menu:stock";
  if (current > 1) kb.text("السابق", `${prefix}:${current - 1}`);
  if (current < pages) kb.text("التالي", `${prefix}:${current + 1}`);
  kb.row();
  if (lowOnly) kb.text("كل المخزون", "menu:stock:1");
  else kb.text("المخزون المنخفض فقط", "menu:stock:low:1");
  kb.text("القائمة", "menu:home");
  const lowCount = inventory.filter((item) => item.stock <= settings.low_stock_threshold).length;
  return {
    text: `${lines.join("\n") || (lowOnly ? "مفيش أصناف منخفضة دلوقتي." : "مفيش مخزون.")}${
      !lowOnly && lowCount ? `\n\nتنبيه: ${lowCount} صنف قرب يخلص أو خلص.` : ""
    }\nصفحة ${current} من ${pages}`,
    keyboard: kb,
  };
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
        "الأزرار تحت الشاشة: إضافة منتج، المنتجات، الطلبات الجديدة، المخزون، إعدادات المتجر، القائمة.",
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
    await ctx.reply("ابعت صور المنتج، أو اختار من الأزرار.", {
      reply_markup: new InlineKeyboard().text("تم", "add:photos:done").text("تخطي الصور", "add:photos:skip"),
    });
  });

  bot.callbackQuery(/^menu:products(?::(\d+))?$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const page = Number(ctx.match[1] || 1);
    const listed = listProducts(db, { page, perPage: 6, includeInactive: true });
    if (!listed.data.length) {
      await ctx.reply("مفيش منتجات.", { reply_markup: mainMenu() });
      return;
    }
    const kb = new InlineKeyboard();
    for (const product of listed.data) {
      kb.text(`${product.is_active ? "" : "محذوف · "}${product.name}`, `prd:${product.id}`).row();
    }
    if (page > 1) kb.text("السابق", `menu:products:${page - 1}`);
    if (page * 6 < listed.total) kb.text("التالي", `menu:products:${page + 1}`);
    kb.row().text("بحث", "menu:products:search").text("إضافة منتج", "menu:add").row().text("القائمة", "menu:home");
    await ctx.reply(`اختار منتج · صفحة ${page} من ${Math.max(1, Math.ceil(listed.total / 6))}`, { reply_markup: kb });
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
    const category = listCategories(db).find((item) => item.id === product.category_id);
    await ctx.reply(
      [
        product.name,
        product.description || "من غير وصف",
        `السعر: ${money(product.base_price_cents)}`,
        `القسم: ${category?.name || "من غير قسم"}`,
        `الحالة: ${product.is_active ? "ظاهر" : "محذوف من المتجر"}`,
        `المخزون: ${stock}`,
        `الصور: ${product.images.length}`,
      ].join("\n"),
      { reply_markup: productKeyboard(product) },
    );
  });

  bot.callbackQuery(/prdact:(hide|show|price|name|desc|cat|photos|variant|archiveask|archive):(\d+)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const action = ctx.match[1];
    const id = Number(ctx.match[2]);
    if (action === "hide" || action === "show") {
      const product = updateProduct(db, id, { active: action === "show" });
      appendAudit(db, { actorTelegramId: ctx.from?.id, action: `product.${action}`, resourceType: "product", resourceId: String(id) });
      await ctx.reply(product ? `تم تحديث ${product.name}` : "المنتج مش موجود", {
        reply_markup: product ? productKeyboard(product) : mainMenu(),
      });
      return;
    }
    if (!ctx.from) return;
    if (action === "price" || action === "name" || action === "desc" || action === "variant") {
      save(ctx.from.id, { mode: `edit_${action}`, draft: { productId: id, photos: [], variants: [] } });
      const prompt =
        action === "price"
          ? "ابعت السعر الجديد بالجنيه."
          : action === "name"
            ? "ابعت الاسم الجديد."
            : action === "desc"
              ? "ابعت الوصف الجديد."
              : "ابعت الصنف بالشكل ده: الاسم الكمية";
      await ctx.reply(prompt);
      return;
    }
    if (action === "photos") {
      save(ctx.from.id, { mode: "edit_photos", step: "photos", draft: { productId: id, photos: [], variants: [] } });
      await ctx.reply("ابعت الصور الجديدة للمنتج، وبعدين دوس تم.", {
        reply_markup: new InlineKeyboard().text("تم", "edit:photos:done").text("رجوع", `prd:${id}`),
      });
      return;
    }
    if (action === "cat") {
      const kb = new InlineKeyboard();
      for (const category of listCategories(db)) kb.text(category.name, `prdcat:${id}:${category.id}`).row();
      kb.text("رجوع", `prd:${id}`);
      await ctx.reply("اختار القسم الجديد:", { reply_markup: kb });
      return;
    }
    if (action === "archiveask") {
      await ctx.reply("متأكد تحذف المنتج من المتجر؟ مش هيتمسح من السجل، ومش هيظهر للعملاء.", {
        reply_markup: new InlineKeyboard().text("تأكيد الحذف", `prdact:archive:${id}`).text("رجوع", `prd:${id}`),
      });
      return;
    }
    const product = archiveProduct(db, id);
    appendAudit(db, { actorTelegramId: ctx.from?.id, action: "product.archive", resourceType: "product", resourceId: String(id) });
    await ctx.reply(product ? `اتحذف ${product.name} من المتجر.` : "المنتج مش موجود", { reply_markup: mainMenu() });
  });

  bot.callbackQuery(/prdcat:(\d+):(\d+)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const product = updateProduct(db, Number(ctx.match[1]), { categoryId: Number(ctx.match[2]) });
    await ctx.reply(product ? `قسم ${product.name} اتحدّث.` : "المنتج مش موجود", {
      reply_markup: product ? productKeyboard(product) : mainMenu(),
    });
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

  bot.callbackQuery(/^menu:stock(?::(\d+))?$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const view = stockView(db, settingsInput, Number(ctx.match[1] || 1), false);
    await ctx.reply(view.text, { reply_markup: view.keyboard });
  });

  bot.callbackQuery(/^menu:stock:low(?::(\d+))?$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const view = stockView(db, settingsInput, Number(ctx.match[1] || 1), true);
    await ctx.reply(view.text, { reply_markup: view.keyboard });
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
        `الشحن المجاني من: ${money(settings.free_shipping_threshold_cents)}`,
        `وصف الصفحة الرئيسية: ${settings.tagline || "مش متسجل"}`,
        `المتجر: ${settings.store_open === false ? "مقفول" : "مفتوح"}`,
      ].join("\n"),
      {
        reply_markup: new InlineKeyboard()
          .text("الاسم", "set:store_name")
          .text("وصف الصفحة", "set:store_tagline")
          .row()
          .text("الموبايل", "set:phone")
          .text("واتساب", "set:whatsapp")
          .row()
          .text("رسوم الشحن", "set:shipping_fee_cents")
          .text("حد الشحن المجاني", "set:free_shipping_threshold_cents")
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

  bot.callbackQuery(/set:(store_name|store_tagline|phone|whatsapp|shipping_fee_cents|free_shipping_threshold_cents|low_stock_threshold)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    save(ctx.from.id, { mode: "setting", step: ctx.match[1] });
    const prompt =
      ctx.match[1] === "shipping_fee_cents" || ctx.match[1] === "free_shipping_threshold_cents"
        ? "ابعت المبلغ بالجنيه."
        : "ابعت القيمة الجديدة.";
    await ctx.reply(prompt);
  });

  bot.callbackQuery(/^menu:coupons(?::(\d+))?$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const coupons = listCoupons(db);
    const page = Number(ctx.match[1] || 1);
    const perPage = 6;
    const pages = Math.max(1, Math.ceil(coupons.length / perPage));
    const current = Math.min(Math.max(page, 1), pages);
    const slice = coupons.slice((current - 1) * perPage, current * perPage);
    const kb = new InlineKeyboard().text("كوبون جديد", "coupon:add").row();
    for (const coupon of slice) {
      kb.text(`${coupon.active ? "" : "موقوف · "}${coupon.code}`, `coupon:${coupon.id}`).row();
    }
    if (current > 1) kb.text("السابق", `menu:coupons:${current - 1}`);
    if (current < pages) kb.text("التالي", `menu:coupons:${current + 1}`);
    kb.row().text("القائمة", "menu:home");
    await ctx.reply(
      slice.length
        ? `${slice
            .map((coupon) => {
              const value = coupon.kind === "percent" ? `${coupon.value}٪` : money(coupon.value);
              return `${coupon.code}: ${value} · ${coupon.active ? "شغال" : "موقوف"} · استخدم ${coupon.used_count}`;
            })
            .join("\n")}\nصفحة ${current} من ${pages}`
        : "مفيش كوبونات دلوقتي.",
      { reply_markup: kb },
    );
  });

  bot.callbackQuery("coupon:add", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    save(ctx.from.id, { mode: "coupon_create", step: "kind", draft: { photos: [], variants: [] } });
    await ctx.reply("اختار نوع الخصم:", {
      reply_markup: new InlineKeyboard()
        .text("نسبة مئوية", "coupon:kind:percent")
        .text("مبلغ ثابت", "coupon:kind:fixed")
        .row()
        .text("إلغاء", "menu:coupons:1"),
    });
  });

  bot.callbackQuery(/coupon:kind:(percent|fixed)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    save(ctx.from.id, {
      mode: "coupon_create",
      step: "code",
      draft: { photos: [], variants: [], couponKind: ctx.match[1] },
    });
    await ctx.reply("ابعت كود الكوبون، زي SAVE10.");
  });

  bot.callbackQuery(/^coupon:(\d+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const coupon = listCoupons(db).find((item) => item.id === Number(ctx.match[1]));
    if (!coupon) {
      await ctx.reply("الكوبون مش موجود.", { reply_markup: mainMenu() });
      return;
    }
    const value = coupon.kind === "percent" ? `${coupon.value}٪` : money(coupon.value);
    await ctx.reply(`${coupon.code}\nالخصم: ${value}\nالحالة: ${coupon.active ? "شغال" : "موقوف"}`, {
      reply_markup: new InlineKeyboard()
        .text(coupon.active ? "إيقاف" : "تشغيل", `coupon:${coupon.active ? "off" : "on"}:${coupon.id}`)
        .text("الكوبونات", "menu:coupons:1")
        .row()
        .text("القائمة", "menu:home"),
    });
  });

  bot.callbackQuery(/coupon:(on|off):(\d+)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const coupon = listCoupons(db).find((item) => item.id === Number(ctx.match[2]));
    if (!coupon) {
      await ctx.reply("الكوبون مش موجود.");
      return;
    }
    const updated = setCouponActive(db, coupon.code, ctx.match[1] === "on");
    appendAudit(db, {
      actorTelegramId: ctx.from?.id,
      action: `coupon.${ctx.match[1]}`,
      resourceType: "coupon",
      resourceId: coupon.code,
    });
    await ctx.reply(updated ? `الكوبون ${updated.code} ${updated.active ? "اشتغل" : "اتوقف"}.` : "معرفتش أحدّث الكوبون", {
      reply_markup: new InlineKeyboard().text("الكوبونات", "menu:coupons:1").text("القائمة", "menu:home"),
    });
  });

  bot.callbackQuery("menu:categories", async (ctx) => {
    await ctx.answerCallbackQuery();
    const categories = listCategories(db);
    const kb = new InlineKeyboard().text("قسم جديد", "cat:add").row();
    for (const category of categories) kb.text(category.name, `cat:${category.id}`).row();
    kb.text("القائمة", "menu:home");
    await ctx.reply(categories.length ? "اختار قسم:" : "مفيش أقسام دلوقتي.", { reply_markup: kb });
  });

  bot.callbackQuery("cat:add", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    save(ctx.from.id, { mode: "category_add" });
    await ctx.reply("ابعت اسم القسم الجديد.");
  });

  bot.callbackQuery(/^cat:(\d+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const category = listCategories(db).find((item) => item.id === Number(ctx.match[1]));
    if (!category) {
      await ctx.reply("القسم مش موجود.");
      return;
    }
    const count = listProducts(db, { category: category.slug, perPage: 1, includeInactive: true }).total;
    await ctx.reply(`${category.name}\nعدد المنتجات: ${count}`, {
      reply_markup: new InlineKeyboard()
        .text("تعديل الاسم", `cat:rename:${category.id}`)
        .text("حذف", `cat:delask:${category.id}`)
        .row()
        .text("الأقسام", "menu:categories")
        .text("القائمة", "menu:home"),
    });
  });

  bot.callbackQuery(/cat:rename:(\d+)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    save(ctx.from.id, { mode: "category_rename", draft: { categoryId: Number(ctx.match[1]), photos: [], variants: [] } });
    await ctx.reply("ابعت الاسم الجديد للقسم.");
  });

  bot.callbackQuery(/cat:delask:(\d+)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply("متأكد تحذف القسم؟ الحذف يتم بس لو القسم فاضي.", {
      reply_markup: new InlineKeyboard()
        .text("تأكيد الحذف", `cat:del:${ctx.match[1]}`)
        .text("رجوع", `cat:${ctx.match[1]}`),
    });
  });

  bot.callbackQuery(/cat:del:(\d+)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    try {
      deleteCategoryIfEmpty(db, Number(ctx.match[1]));
      appendAudit(db, {
        actorTelegramId: ctx.from?.id,
        action: "category.delete",
        resourceType: "category",
        resourceId: ctx.match[1],
      });
      await ctx.reply("القسم اتحذف.", { reply_markup: mainMenu() });
    } catch (err) {
      await ctx.reply(ownerError(err), { reply_markup: mainMenu() });
    }
  });

  bot.callbackQuery(/^menu:phones(?::(\d+))?$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const phones = listBlockedPhones(db);
    const page = Number(ctx.match[1] || 1);
    const perPage = 6;
    const pages = Math.max(1, Math.ceil(phones.length / perPage));
    const current = Math.min(Math.max(page, 1), pages);
    const slice = phones.slice((current - 1) * perPage, current * perPage);
    const kb = new InlineKeyboard().text("حظر رقم", "phone:block").row();
    for (const item of slice) kb.text(`فك حظر ${item.phone}`, `phone:unblockask:${item.phone}`).row();
    if (current > 1) kb.text("السابق", `menu:phones:${current - 1}`);
    if (current < pages) kb.text("التالي", `menu:phones:${current + 1}`);
    kb.row().text("القائمة", "menu:home");
    await ctx.reply(
      slice.length
        ? `${slice.map((item) => `${item.phone}${item.reason ? ` · ${item.reason}` : ""}`).join("\n")}\nصفحة ${current} من ${pages}`
        : "مفيش أرقام محظورة.",
      { reply_markup: kb },
    );
  });

  bot.callbackQuery("phone:block", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    save(ctx.from.id, { mode: "phone_block" });
    await ctx.reply("ابعت رقم الموبايل اللي عايز تحظره.");
  });

  bot.callbackQuery(/phone:unblockask:(\d+)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(`متأكد تفك حظر ${ctx.match[1]}؟`, {
      reply_markup: new InlineKeyboard()
        .text("تأكيد فك الحظر", `phone:unblock:${ctx.match[1]}`)
        .text("رجوع", "menu:phones:1"),
    });
  });

  bot.callbackQuery(/phone:unblock:(\d+)/, async (ctx) => {
    await ctx.answerCallbackQuery();
    unblockPhone(db, ctx.match[1]);
    appendAudit(db, {
      actorTelegramId: ctx.from?.id,
      action: "phone.unblock",
      resourceType: "phone",
      resourceId: ctx.match[1],
    });
    await ctx.reply(`اتفك حظر ${ctx.match[1]}.`, { reply_markup: mainMenu() });
  });

  bot.callbackQuery("add:photos:done", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    const session = getSession(db, ctx.from.id);
    if (session?.mode !== "add_product") return;
    save(ctx.from.id, { mode: "add_product", step: "name", draft: draftOf(session) });
    await ctx.reply("اكتب اسم المنتج.");
  });

  bot.callbackQuery("add:photos:skip", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    save(ctx.from.id, { mode: "add_product", step: "name", draft: { photos: [], variants: [] } });
    await ctx.reply("اكتب اسم المنتج.");
  });

  bot.callbackQuery("add:desc:skip", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    const session = getSession(db, ctx.from.id);
    const draft = draftOf(session);
    draft.description = "";
    save(ctx.from.id, { mode: "add_product", step: "price", draft });
    await ctx.reply("اكتب السعر بالجنيه.");
  });

  bot.callbackQuery("add:var:no", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    const session = getSession(db, ctx.from.id);
    save(ctx.from.id, { mode: "add_product", step: "stock", draft: draftOf(session) });
    await ctx.reply("اكتب كمية المخزون.");
  });

  bot.callbackQuery("add:var:yes", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    const session = getSession(db, ctx.from.id);
    save(ctx.from.id, { mode: "add_product", step: "variant_line", draft: draftOf(session) });
    await ctx.reply("ابعت كل صنف في سطر: الاسم الكمية\nمثال:\nأسود 10", {
      reply_markup: new InlineKeyboard().text("تم", "add:var:done"),
    });
  });

  bot.callbackQuery("add:var:done", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    const session = getSession(db, ctx.from.id);
    const draft = draftOf(session);
    if (!draft.variants.length) {
      await ctx.reply("ضيف صنف واحد على الأقل.");
      return;
    }
    save(ctx.from.id, { mode: "add_product", step: "category", draft });
    await ctx.reply("اختار القسم:", { reply_markup: addCategoryKeyboard(db) });
  });

  bot.callbackQuery("add:cat:none", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    const draft = draftOf(getSession(db, ctx.from.id));
    draft.categoryName = undefined;
    save(ctx.from.id, { mode: "add_product", step: "confirm", draft });
    await ctx.reply(addConfirmText(draft), {
      reply_markup: new InlineKeyboard().text("تأكيد", "add:confirm").text("إلغاء", "add:cancel"),
    });
  });

  bot.callbackQuery("add:cat:new", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    const draft = draftOf(getSession(db, ctx.from.id));
    save(ctx.from.id, { mode: "add_product", step: "category_new", draft });
    await ctx.reply("اكتب اسم القسم الجديد.");
  });

  bot.callbackQuery(/^add:cat:(\d+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    const category = listCategories(db).find((item) => item.id === Number(ctx.match[1]));
    const draft = draftOf(getSession(db, ctx.from.id));
    draft.categoryName = category?.name;
    save(ctx.from.id, { mode: "add_product", step: "confirm", draft });
    await ctx.reply(addConfirmText(draft), {
      reply_markup: new InlineKeyboard().text("تأكيد", "add:confirm").text("إلغاء", "add:cancel"),
    });
  });

  bot.callbackQuery("add:cancel", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (ctx.from) reset(ctx.from.id);
    await ctx.reply("اتلغى إضافة المنتج.", { reply_markup: mainMenu() });
  });

  bot.callbackQuery("add:confirm", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    const draft = draftOf(getSession(db, ctx.from.id));
    try {
      const product = createProduct(db, {
        name: draft.name ?? "",
        description: draft.description,
        priceCents: draft.priceCents ?? 0,
        categoryName: draft.categoryName,
        variants: draft.variants,
        imageUrls: draft.photos,
      });
      appendAudit(db, {
        actorTelegramId: ctx.from.id,
        action: "product.create",
        resourceType: "product",
        resourceId: String(product.id),
      });
      reset(ctx.from.id);
      await ctx.reply(`اتضاف المنتج ${product.name}`, { reply_markup: productKeyboard(product) });
    } catch (err) {
      await ctx.reply(ownerError(err));
    }
  });

  bot.callbackQuery("edit:photos:done", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    const session = getSession(db, ctx.from.id);
    const draft = draftOf(session);
    if (session?.mode !== "edit_photos" || !draft.productId) return;
    try {
      for (const url of draft.photos) addProductImage(db, draft.productId, url);
      const product = getProductById(db, draft.productId);
      reset(ctx.from.id);
      await ctx.reply(product ? `اتضافت ${draft.photos.length} صورة لـ ${product.name}.` : "المنتج مش موجود", {
        reply_markup: product ? productKeyboard(product) : mainMenu(),
      });
    } catch (err) {
      await ctx.reply(ownerError(err));
    }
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
    const adding = session?.mode === "add_product" && session.step === "photos";
    const editing = session?.mode === "edit_photos" && session.step === "photos";
    if (!session || (!adding && !editing)) return;
    const photo = ctx.message.photo.at(-1);
    if (!photo) return;
    try {
      const file = await ctx.api.getFile(photo.file_id);
      if (!file.file_path) throw new Error("telegram_file_missing");
      const bytes = await downloadTelegramFile(config.TELEGRAM_BOT_TOKEN!, file.file_path);
      const url = saveUpload(config.UPLOAD_DIR, bytes, "image/jpeg");
      const draft = draftOf(session);
      draft.photos.push(url);
      save(ctx.from.id, { mode: session.mode, step: "photos", draft });
      await ctx.reply(`اتحفظت الصورة رقم ${draft.photos.length}. ابعت صورة تانية أو دوس تم.`, {
        reply_markup: adding
          ? new InlineKeyboard().text("تم", "add:photos:done").text("تخطي الصور", "add:photos:skip")
          : new InlineKeyboard().text("تم", "edit:photos:done"),
      });
    } catch (err) {
      await ctx.reply(ownerError(err));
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
    if (text === MANAGER_SHORTCUTS.addProduct) {
      save(ctx.from.id, { mode: "add_product", step: "photos", draft: { photos: [], variants: [] } });
      await ctx.reply("ابعت صور المنتج، أو اختار من الأزرار.", {
        reply_markup: new InlineKeyboard().text("تم", "add:photos:done").text("تخطي الصور", "add:photos:skip"),
      });
      return;
    }
    if (text === MANAGER_SHORTCUTS.products) {
      reset(ctx.from.id);
      const listed = listProducts(db, { page: 1, perPage: 6, includeInactive: true });
      if (!listed.data.length) {
        await ctx.reply("مفيش منتجات.", { reply_markup: mainMenu() });
        return;
      }
      const kb = new InlineKeyboard();
      for (const product of listed.data) {
        kb.text(`${product.is_active ? "" : "محذوف · "}${product.name}`, `prd:${product.id}`).row();
      }
      if (listed.total > 6) kb.text("التالي", "menu:products:2");
      kb.row().text("بحث", "menu:products:search").text("إضافة منتج", "menu:add").row().text("القائمة", "menu:home");
      await ctx.reply(`اختار منتج · صفحة 1 من ${Math.max(1, Math.ceil(listed.total / 6))}`, { reply_markup: kb });
      return;
    }
    if (text === MANAGER_SHORTCUTS.settings) {
      reset(ctx.from.id);
      const settings = getSettings(db, settingsInput);
      await ctx.reply(
        [
          `الاسم: ${settings.name}`,
          `الموبايل: ${settings.phone || "مش متسجل"}`,
          `واتساب: ${settings.whatsapp || "مش متسجل"}`,
          `الشحن الافتراضي: ${money(settings.shipping_fee_cents)}`,
          `حد المخزون المنخفض: ${settings.low_stock_threshold}`,
          `الشحن المجاني من: ${money(settings.free_shipping_threshold_cents)}`,
          `وصف الصفحة الرئيسية: ${settings.tagline || "مش متسجل"}`,
          `المتجر: ${settings.store_open === false ? "مقفول" : "مفتوح"}`,
        ].join("\n"),
        {
          reply_markup: new InlineKeyboard()
            .text("الاسم", "set:store_name")
            .text("وصف الصفحة", "set:store_tagline")
            .row()
            .text("الموبايل", "set:phone")
            .text("واتساب", "set:whatsapp")
            .row()
            .text("رسوم الشحن", "set:shipping_fee_cents")
            .text("حد الشحن المجاني", "set:free_shipping_threshold_cents")
            .row()
            .text("حد المخزون", "set:low_stock_threshold")
            .text(settings.store_open === false ? "فتح المتجر" : "قفل المتجر", "set:toggle_open")
            .row()
            .text("القائمة", "menu:home"),
        },
      );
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
      const view = stockView(db, settingsInput, 1, false);
      await ctx.reply(view.text, { reply_markup: view.keyboard });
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

      if (session.mode === "edit_photos" && draft.productId && (text === "تم" || text === "تخطي")) {
        for (const url of draft.photos) addProductImage(db, draft.productId, url);
        const product = getProductById(db, draft.productId);
        reset(ctx.from.id);
        await ctx.reply(product ? `اتضافت ${draft.photos.length} صورة لـ ${product.name}.` : "المنتج مش موجود", {
          reply_markup: product ? productKeyboard(product) : mainMenu(),
        });
        return;
      }

      if (session.mode === "edit_price" && draft.productId) {
        const priceCents = Math.round(Number(text) * 100);
        const product = updateProduct(db, draft.productId, { priceCents });
        reset(ctx.from.id);
        await ctx.reply(product ? `سعر ${product.name} بقى ${money(product.base_price_cents)}` : "المنتج مش موجود", {
          reply_markup: product ? productKeyboard(product) : mainMenu(),
        });
        return;
      }

      if (session.mode === "edit_name" && draft.productId) {
        const product = updateProduct(db, draft.productId, { name: text });
        reset(ctx.from.id);
        await ctx.reply(product ? `الاسم بقى ${product.name}` : "المنتج مش موجود", {
          reply_markup: product ? productKeyboard(product) : mainMenu(),
        });
        return;
      }

      if (session.mode === "edit_desc" && draft.productId) {
        const product = updateProduct(db, draft.productId, { description: text });
        reset(ctx.from.id);
        await ctx.reply(product ? `وصف ${product.name} اتحدّث.` : "المنتج مش موجود", {
          reply_markup: product ? productKeyboard(product) : mainMenu(),
        });
        return;
      }

      if (session.mode === "edit_variant" && draft.productId) {
        const parts = text.split(/\s+/);
        const stock = Number(parts.at(-1));
        const name = parts.slice(0, -1).join(" ");
        const product = addProductVariant(db, draft.productId, name, stock);
        reset(ctx.from.id);
        await ctx.reply(`اتضاف الصنف ${name} لـ ${product.name}.`, { reply_markup: productKeyboard(product) });
        return;
      }

      if (session.mode === "category_add") {
        const id = ensureCategory(db, text);
        appendAudit(db, { actorTelegramId: ctx.from.id, action: "category.create", resourceType: "category", resourceId: String(id) });
        reset(ctx.from.id);
        await ctx.reply(`اتضاف القسم ${text.trim()}.`, { reply_markup: mainMenu() });
        return;
      }

      if (session.mode === "category_rename" && draft.categoryId) {
        const category = renameCategory(db, draft.categoryId, text);
        reset(ctx.from.id);
        await ctx.reply(`اسم القسم بقى ${category.name}.`, { reply_markup: mainMenu() });
        return;
      }

      if (session.mode === "coupon_create" && session.step === "code") {
        draft.couponCode = text;
        save(ctx.from.id, { mode: "coupon_create", step: "value", draft });
        await ctx.reply(draft.couponKind === "fixed" ? "ابعت قيمة الخصم بالجنيه." : "ابعت نسبة الخصم من 1 لـ 90.");
        return;
      }

      if (session.mode === "coupon_create" && session.step === "value") {
        const raw = Number(text);
        const value = draft.couponKind === "fixed" ? Math.round(raw * 100) : raw;
        const coupon = createCoupon(db, {
          code: draft.couponCode ?? "",
          kind: draft.couponKind ?? "percent",
          value,
        });
        appendAudit(db, { actorTelegramId: ctx.from.id, action: "coupon.create", resourceType: "coupon", resourceId: coupon.code });
        reset(ctx.from.id);
        await ctx.reply(`اتعمل الكوبون ${coupon.code}.`, {
          reply_markup: new InlineKeyboard().text("الكوبونات", "menu:coupons:1").text("القائمة", "menu:home"),
        });
        return;
      }

      if (session.mode === "phone_block") {
        const phone = text.replace(/\D/g, "");
        if (phone.length < 8) {
          await ctx.reply("اكتب رقم موبايل صحيح.");
          return;
        }
        blockPhone(db, phone, "telegram");
        appendAudit(db, { actorTelegramId: ctx.from.id, action: "phone.block", resourceType: "phone", resourceId: phone });
        reset(ctx.from.id);
        await ctx.reply(`اتحظر الرقم ${phone}.`, { reply_markup: mainMenu() });
        return;
      }

      if (session.mode === "setting" && session.step) {
        const key = session.step;
        if (key === "shipping_fee_cents" || key === "free_shipping_threshold_cents") {
          updateSetting(db, key, Math.round(Number(text) * 100));
        } else if (key === "low_stock_threshold") updateSetting(db, key, Number(text));
        else updateSetting(db, key, text);
        appendAudit(db, { actorTelegramId: ctx.from.id, action: "settings.update", resourceType: "settings", resourceId: key });
        reset(ctx.from.id);
        await ctx.reply("الإعداد اتحفظ.", { reply_markup: mainMenu() });
        return;
      }

      if (session.mode !== "add_product") return;

      if (session.step === "photos") {
        if (text !== "تم" && text !== "تخطي") {
          await ctx.reply("ابعت صورة، أو دوس تم / تخطي الصور.");
          return;
        }
        save(ctx.from.id, { mode: "add_product", step: "name", draft: text === "تخطي" ? { ...draft, photos: [] } : draft });
        await ctx.reply("اكتب اسم المنتج.");
        return;
      }
      if (session.step === "name") {
        draft.name = text;
        save(ctx.from.id, { mode: "add_product", step: "description", draft });
        await ctx.reply("اكتب وصف المنتج، أو دوس تخطي.", {
          reply_markup: new InlineKeyboard().text("تخطي الوصف", "add:desc:skip"),
        });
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
        await ctx.reply("المنتج له أصناف؟", {
          reply_markup: new InlineKeyboard().text("نعم", "add:var:yes").text("لا", "add:var:no"),
        });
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
          await ctx.reply("ابعت كل صنف في سطر: الاسم الكمية\nمثال:\nأسود 10", {
            reply_markup: new InlineKeyboard().text("تم", "add:var:done"),
          });
          return;
        }
        await ctx.reply("اختار نعم أو لا من الأزرار.");
        return;
      }
      if (session.step === "variant_line") {
        if (text === "تم") {
          if (!draft.variants.length) {
            await ctx.reply("ضيف صنف واحد على الأقل.");
            return;
          }
          save(ctx.from.id, { mode: "add_product", step: "category", draft });
          await ctx.reply("اختار القسم:", { reply_markup: addCategoryKeyboard(db) });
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
        await ctx.reply(`اتضاف ${name}. ابعت صنف تاني أو دوس تم.`, {
          reply_markup: new InlineKeyboard().text("تم", "add:var:done"),
        });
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
        await ctx.reply("اختار القسم:", { reply_markup: addCategoryKeyboard(db) });
        return;
      }
      if (session.step === "category" || session.step === "category_new") {
        draft.categoryName = text;
        save(ctx.from.id, { mode: "add_product", step: "confirm", draft });
        await ctx.reply(addConfirmText(draft), {
          reply_markup: new InlineKeyboard().text("تأكيد", "add:confirm").text("إلغاء", "add:cancel"),
        });
        return;
      }
      if (session.step === "confirm") {
        if (text === "إلغاء" || text === "الغاء") {
          reset(ctx.from.id);
          await ctx.reply("اتلغى إضافة المنتج.", { reply_markup: mainMenu() });
          return;
        }
        await ctx.reply("دوس تأكيد أو إلغاء من الأزرار.", {
          reply_markup: new InlineKeyboard().text("تأكيد", "add:confirm").text("إلغاء", "add:cancel"),
        });
      }
    } catch (err) {
      await ctx.reply(ownerError(err));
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
