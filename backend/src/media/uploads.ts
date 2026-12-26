import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

export function saveUpload(uploadDir: string, bytes: Buffer, mime: string): string {
  if (!ALLOWED.has(mime)) throw new Error("image_type_invalid");
  if (bytes.length > 5 * 1024 * 1024) throw new Error("image_too_large");
  mkdirSync(uploadDir, { recursive: true });
  const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  const filename = `${randomUUID()}.${ext}`;
  writeFileSync(join(uploadDir, filename), bytes);
  return `/uploads/${filename}`;
}

export async function downloadTelegramFile(token: string, filePath: string): Promise<Buffer> {
  const response = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`);
  if (!response.ok) throw new Error("telegram_file_download_failed");
  return Buffer.from(await response.arrayBuffer());
}
