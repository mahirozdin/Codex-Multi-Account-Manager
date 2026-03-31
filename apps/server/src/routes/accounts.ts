import type { FastifyInstance } from "fastify";
import {
  accountRecordSchema,
  activateAccountBodySchema,
  importAuthBodySchema,
  loginCompleteBodySchema,
  loginStartBodySchema,
  threadUpdateBodySchema
} from "@codex-switcher/shared";

import type { AppContext } from "../services/app-context.js";

export const registerAccountRoutes = async (app: FastifyInstance, ctx: AppContext): Promise<void> => {
  app.get("/api/accounts", async (_request, reply) => {
    const accounts = await ctx.accountService.list();
    return reply.send({ accounts });
  });

  app.post("/api/accounts/import-auth", async (request, reply) => {
    const body = importAuthBodySchema.parse(request.body);
    const account = await ctx.accountService.addFromAuthJson(body.name, body.authJson, "import");
    return reply.code(201).send({ account: accountRecordSchema.parse(account) });
  });

  app.post("/api/accounts/import-current", async (_request, reply) => {
    try {
      const account = await ctx.importCurrentAuth();
      const accounts = await ctx.accountService.list();
      return reply.send({ account: accountRecordSchema.parse(account), accounts });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return reply.code(404).send({ error: "No current auth.json found in CODEX_HOME." });
      }
      return reply.code(400).send({ error: message });
    }
  });

  app.post("/api/accounts/login/start", async (request, reply) => {
    const body = loginStartBodySchema.parse(request.body);
    try {
      const result = await ctx.loginService.start(body.name);
      return reply.send(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes("binary could not be resolved") || message.includes("command not found")) {
        return reply.code(503).send({ error: message });
      }
      throw error;
    }
  });

  app.post("/api/accounts/login/complete", async (request, reply) => {
    const body = loginCompleteBodySchema.parse(request.body);
    const account = await ctx.loginService.complete(body.loginId);
    return reply.send({ account: accountRecordSchema.parse(account) });
  });

  app.post("/api/accounts/login/cancel", async (request, reply) => {
    const body = loginCompleteBodySchema.parse(request.body);
    ctx.loginService.cancel(body.loginId);
    return reply.send({ ok: true });
  });

  app.post("/api/accounts/:id/activate", async (request, reply) => {
    const params = request.params as { id: string };
    const body = activateAccountBodySchema.parse(request.body ?? {});
    const result = await ctx.switchService.activate(params.id, { forceFallback: body.forceFallback ?? false });
    const accounts = await ctx.accountService.list();
    return reply.send({ result, accounts });
  });

  app.get("/api/accounts/:id/limits", async (request, reply) => {
    const params = request.params as { id: string };
    const authJson = await ctx.accountService.getAuthJson(params.id);
    const limits = await ctx.limitProvider.readLimits(params.id, authJson);
    await ctx.accountService.updateLimits(params.id, limits);
    return reply.send({ limits });
  });

  app.patch("/api/accounts/:id/thread", async (request, reply) => {
    const params = request.params as { id: string };
    const body = threadUpdateBodySchema.parse(request.body);
    const account = await ctx.accountService.setThreadId(params.id, body.threadId);
    return reply.send({ account });
  });
};
