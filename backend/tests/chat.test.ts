import { describe, expect, it } from "vitest";
import { localChatReply, parseWebhookReply, sanitizeActions } from "../src/chat/agent.js";

const products = [
  {
    name: "هاتف Samsung Galaxy A55",
    slug: "samsung-galaxy-a55",
    description: "شاشة كبيرة",
    base_price_cents: 1500000,
  },
  {
    name: "سماعات لاسلكية بلوتوث",
    slug: "wireless-earbuds",
    description: "سماعات أذن",
    base_price_cents: 80000,
  },
];

describe("store chat agent", () => {
  it("opens the matching product page when the visitor asks about one product", () => {
    const result = localChatReply("عايز أشوف سامسونج A55", products, [{ name: "هواتف", slug: "phones" }]);
    expect(result.actions).toEqual([{ type: "open_product", slug: "samsung-galaxy-a55" }]);
    expect(result.reply).toContain("Galaxy A55");
  });

  it("rejects unsafe navigation actions from a webhook reply", () => {
    expect(
      sanitizeActions(
        [
          { type: "open_path", path: "https://evil.example" },
          { type: "open_path", path: "/admin" },
          { type: "open_product", slug: "missing" },
          { type: "open_product", slug: "wireless-earbuds" },
        ],
        products,
      ),
    ).toEqual([{ type: "open_product", slug: "wireless-earbuds" }]);
  });

  it("accepts a webhook reply with a safe product action", () => {
    const parsed = parseWebhookReply(
      { reply: "فتحتلك السماعات", actions: [{ type: "open_product", slug: "wireless-earbuds" }] },
      products,
    );
    expect(parsed?.reply).toBe("فتحتلك السماعات");
    expect(parsed?.actions).toEqual([{ type: "open_product", slug: "wireless-earbuds" }]);
  });
});
