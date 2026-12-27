export type ChatAction =
  | { type: "open_product"; slug: string }
  | { type: "open_path"; path: string };

export type ChatProduct = {
  name: string;
  slug: string;
  description?: string | null;
  base_price_cents: number;
};

export type ChatCategory = {
  name: string;
  slug: string;
};

export type ChatReply = {
  reply: string;
  actions: ChatAction[];
};

const ALLOWED_PATH = /^\/(?:|products(?:\?search=[^#]*)?|categories|category\/[a-z0-9-]+|product\/[a-z0-9-]+|cart|checkout|track|contact)$/;

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function money(cents: number): string {
  return `${(cents / 100).toLocaleString("en-US")} ج.م`;
}

export function sanitizeActions(actions: unknown, products: ChatProduct[]): ChatAction[] {
  if (!Array.isArray(actions)) return [];
  const slugs = new Set(products.map((product) => product.slug));
  const clean: ChatAction[] = [];
  for (const item of actions) {
    if (!item || typeof item !== "object") continue;
    const action = item as { type?: string; slug?: string; path?: string };
    if (action.type === "open_product" && action.slug && slugs.has(action.slug)) {
      clean.push({ type: "open_product", slug: action.slug });
    }
    if (action.type === "open_path" && action.path && ALLOWED_PATH.test(action.path)) {
      clean.push({ type: "open_path", path: action.path });
    }
  }
  return clean.slice(0, 3);
}

export function parseWebhookReply(payload: unknown, products: ChatProduct[]): ChatReply | null {
  if (typeof payload === "string" && payload.trim()) {
    return { reply: payload.trim().slice(0, 1200), actions: [] };
  }
  if (!payload || typeof payload !== "object") return null;
  const body = payload as { reply?: unknown; message?: unknown; text?: unknown; actions?: unknown };
  const reply = [body.reply, body.message, body.text].find((value) => typeof value === "string" && value.trim());
  if (typeof reply !== "string") return null;
  return {
    reply: reply.trim().slice(0, 1200),
    actions: sanitizeActions(body.actions, products),
  };
}

export function localChatReply(
  message: string,
  products: ChatProduct[],
  categories: ChatCategory[],
  storeName = "المتجر",
): ChatReply {
  const query = normalize(message);
  if (!query) {
    return { reply: "اكتب سؤالك، وأنا أفتحلك المنتج أو أجاوبك من المتجر.", actions: [] };
  }

  if (/^(اهلا|السلام|هاي|hello|hi)\b/.test(query) || query === "اهلا" || query === "مرحبا") {
    return {
      reply: `أهلاً بيك في ${storeName}. اسأل عن أي منتج، وأنا أفتحلك صفحته ورا الشات.`,
      actions: [{ type: "open_path", path: "/products" }],
    };
  }

  if (query.includes("تتبع") || query.includes("طلبي") || query.includes("رقم الطلب")) {
    return {
      reply: "تقدر تتابع الطلب من صفحة التتبع برقم الطلب ورقم الموبايل.",
      actions: [{ type: "open_path", path: "/track" }],
    };
  }

  if (query.includes("سله") || query.includes("السلة")) {
    return {
      reply: "فتحتلك السلة ورا الشات. تقدر تراجع الكميات وتكمل الطلب.",
      actions: [{ type: "open_path", path: "/cart" }],
    };
  }

  if (query.includes("شحن") || query.includes("توصيل") || query.includes("الدفع")) {
    return {
      reply: "الدفع عند الاستلام. رسوم الشحن بتظهر بعد اختيار المحافظة، والشحن المجاني بيتحدد بعد ما مجموع المنتجات يوصل الحد المطلوب.",
      actions: [{ type: "open_path", path: "/checkout" }],
    };
  }

  const scored = products
    .map((product) => {
      const haystack = normalize(`${product.name} ${product.slug} ${product.description ?? ""}`);
      const tokens = query.split(" ").filter((token) => token.length > 1);
      const hits = tokens.filter((token) => haystack.includes(token)).length;
      const exact = haystack.includes(query) || query.includes(normalize(product.name)) ? 5 : 0;
      return { product, score: hits + exact };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored[0] && (scored.length === 1 || scored[0].score > scored[1].score)) {
    const product = scored[0].product;
    return {
      reply: `${product.name} سعره يبدأ من ${money(product.base_price_cents)}. فتحتلك صفحة المنتج ورا الشات.`,
      actions: [{ type: "open_product", slug: product.slug }],
    };
  }

  if (scored.length > 1) {
    const names = scored.slice(0, 3).map((item) => item.product.name).join("، ");
    return {
      reply: `لقيت أكتر من منتج قريب: ${names}. قولّي الاسم بالظبط وأفتحلك صفحته.`,
      actions: [{ type: "open_path", path: `/products?search=${encodeURIComponent(message.trim())}` }],
    };
  }

  const category = categories.find((item) => query.includes(normalize(item.name)) || query.includes(item.slug));
  if (category) {
    return {
      reply: `فتحتلك قسم ${category.name} ورا الشات.`,
      actions: [{ type: "open_path", path: `/category/${category.slug}` }],
    };
  }

  return {
    reply: "معلش، ملقيتش منتج مطابق. اكتب اسم المنتج أو القسم، زي زيت زيتون أو زيتون مخلل أو صابون.",
    actions: [{ type: "open_path", path: "/products" }],
  };
}
