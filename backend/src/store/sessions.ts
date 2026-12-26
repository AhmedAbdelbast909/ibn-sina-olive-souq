import type { StoreDb } from "../db/client.js";

export type BotSession = {
  mode: string;
  step?: string;
  draft?: Record<string, unknown>;
};

export function getSession(db: StoreDb, telegramUserId: number): BotSession | null {
  const row = db.prepare(`SELECT state_json FROM sessions WHERE telegram_user_id = ?`).get(telegramUserId) as
    | { state_json: string }
    | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.state_json) as BotSession;
  } catch {
    return null;
  }
}

export function setSession(db: StoreDb, telegramUserId: number, session: BotSession): void {
  db.prepare(
    `INSERT INTO sessions (telegram_user_id, state_json, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(telegram_user_id) DO UPDATE SET state_json = excluded.state_json, updated_at = datetime('now')`,
  ).run(telegramUserId, JSON.stringify(session));
}

export function clearSession(db: StoreDb, telegramUserId: number): void {
  db.prepare(`DELETE FROM sessions WHERE telegram_user_id = ?`).run(telegramUserId);
}
