import Fastify from "fastify";
import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import { ZodError } from "zod";

import { registerAccountRoutes } from "./routes/accounts.js";
import { registerLimitRoutes } from "./routes/limits.js";
import { registerRuntimeRoutes } from "./routes/runtime.js";
import { registerEventRoutes } from "./routes/events.js";
import type { AppContext } from "./services/app-context.js";

export const buildServer = async (ctx: AppContext) => {
  const app = Fastify({ logger: false });

  await app.register(cors, {
    origin: true,
    credentials: false
  });

  await app.register(websocket);

  await registerAccountRoutes(app, ctx);
  await registerLimitRoutes(app, ctx);
  await registerRuntimeRoutes(app, ctx);
  await registerEventRoutes(app, ctx);

  app.get("/healthz", async () => ({ ok: true }));

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        error: "Validation error",
        detail: error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join(", ")
      });
    }

    const statusCode = (error as { statusCode?: number }).statusCode ?? 500;
    const message = error instanceof Error ? error.message : "Unexpected error";
    return reply.code(statusCode).send({
      error: message
    });
  });

  return app;
};
