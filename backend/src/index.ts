import { loadConfig } from "./config.js";
import { buildApp } from "./app.js";
import { seedStore } from "./seed.js";
import { startTelegramBot } from "./telegram/bot.js";

async function main(): Promise<void> {
  const config = loadConfig();
  seedStore(config.DATABASE_PATH);
  const { app, telegram } = await buildApp(config);
  if (telegram && config.TELEGRAM_MODE === "webhook") {
    await telegram.bot.init();
  }
  await app.listen({ port: config.PORT, host: "0.0.0.0" });
  if (telegram) {
    await startTelegramBot(config, telegram);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
