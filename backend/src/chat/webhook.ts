import type { AppConfig } from "../config.js";
import { parseWebhookReply, type ChatProduct, type ChatReply } from "./agent.js";

export async function askChatWebhook(
  config: AppConfig,
  payload: {
    session_id: string;
    message: string;
    page?: string;
    catalog: ChatProduct[];
  },
): Promise<ChatReply | null> {
  if (!config.CHAT_WEBHOOK_URL) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (config.CHAT_WEBHOOK_SECRET) headers["x-autoverse-chat-secret"] = config.CHAT_WEBHOOK_SECRET;
    const response = await fetch(config.CHAT_WEBHOOK_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") || "";
    const body = contentType.includes("application/json") ? await response.json() : await response.text();
    return parseWebhookReply(body, payload.catalog);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
