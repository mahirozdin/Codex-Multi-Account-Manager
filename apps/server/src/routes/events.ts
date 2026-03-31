import type { FastifyInstance } from "fastify";

import type { AppContext } from "../services/app-context.js";

export const registerEventRoutes = async (app: FastifyInstance, ctx: AppContext): Promise<void> => {
  app.get("/api/events/sse", async (_request, reply) => {
    reply.raw.setHeader("Content-Type", "text/event-stream");
    reply.raw.setHeader("Cache-Control", "no-cache");
    reply.raw.setHeader("Connection", "keep-alive");

    const unsubscribe = ctx.eventBus.subscribe((message) => {
      reply.raw.write(`data: ${JSON.stringify(message)}\n\n`);
    });

    const interval = setInterval(() => {
      reply.raw.write(": ping\n\n");
    }, 20_000);

    reply.raw.on("close", () => {
      clearInterval(interval);
      unsubscribe();
    });

    return reply;
  });

  app.get(
    "/api/events/ws",
    { websocket: true },
    (connection) => {
      const unsubscribe = ctx.eventBus.subscribe((message) => {
        connection.send(JSON.stringify(message));
      });

      connection.on("close", () => {
        unsubscribe();
      });
    }
  );
};
