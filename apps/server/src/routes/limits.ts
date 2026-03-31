import type { FastifyInstance } from "fastify";

import type { AppContext } from "../services/app-context.js";

export const registerLimitRoutes = async (app: FastifyInstance, ctx: AppContext): Promise<void> => {
  app.post("/api/limits/refresh", async (_request, reply) => {
    await ctx.limitScheduler.refreshAll();
    const accounts = await ctx.accountService.list();
    return reply.send({ accounts });
  });
};
