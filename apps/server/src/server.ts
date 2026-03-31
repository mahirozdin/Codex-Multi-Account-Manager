import { getEnv } from "./config/env.js";
import { buildServer } from "./app.js";
import { createAppContext } from "./services/app-context.js";
import { logError, logInfo } from "./utils/logger.js";

const main = async (): Promise<void> => {
  const env = getEnv();
  const ctx = await createAppContext(env);
  const app = await buildServer(ctx);

  ctx.limitScheduler.start();
  ctx.limitScheduler.refreshAll().catch(() => undefined);

  const close = async () => {
    ctx.shutdown();
    await app.close();
  };

  process.on("SIGINT", () => {
    close().finally(() => process.exit(0));
  });
  process.on("SIGTERM", () => {
    close().finally(() => process.exit(0));
  });

  await app.listen({ port: env.port, host: env.host });
  logInfo(`[server] listening on http://${env.host}:${env.port}`);
};

main().catch((error) => {
  logError("[server] startup failed", error);
  process.exit(1);
});
