import type { FastifyInstance } from "fastify";
import { runtimeStatusSchema } from "@codex-switcher/shared";

import type { AppContext } from "../services/app-context.js";

export const registerRuntimeRoutes = async (app: FastifyInstance, ctx: AppContext): Promise<void> => {
  app.get("/api/runtime/status", async (_request, reply) => {
    const status = await ctx.runtimeService.getStatus();
    return reply.send({ status: runtimeStatusSchema.parse(status) });
  });

  app.post("/api/runtime/restart-soft", async (_request, reply) => {
    const result = await ctx.runtimeService.restartSoft();
    return reply.send(result);
  });
};
