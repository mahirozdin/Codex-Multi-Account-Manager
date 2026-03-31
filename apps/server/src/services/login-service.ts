import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

import type { AccountRecord } from "@codex-switcher/shared";

import { AppServerPool, AppServerProcess } from "../providers/app-server-client.js";
import type { Paths } from "./paths.js";
import type { PendingLogin } from "./model.js";
import { AccountService } from "./account-service.js";

export class LoginService {
  private readonly pendingById = new Map<string, PendingLogin>();
  private readonly sessionDirById = new Map<string, string>();

  constructor(
    private readonly accountService: AccountService,
    private readonly appServerPool: AppServerPool,
    private readonly paths: Paths,
    private readonly codexCommand: string | null
  ) {}

  start = async (accountName: string): Promise<{ loginId: string; authUrl: string | null }> => {
    const loginId = randomUUID();
    const isolatedHome = path.join(this.paths.pendingDir, loginId);
    await fs.mkdir(isolatedHome, { recursive: true });

    const client = await AppServerProcess.create({
      codexHome: isolatedHome,
      clientName: "codex-switcher-login",
      codexCommand: this.codexCommand
    });

    this.appServerPool.set(client);

    const result = await this.tryLoginStart(client);
    const resultObj = (result ?? {}) as Record<string, unknown>;

    const remoteLoginId =
      (typeof resultObj.loginId === "string" ? resultObj.loginId : null) ??
      (typeof resultObj.id === "string" ? resultObj.id : null) ??
      loginId;

    const authUrl =
      (typeof resultObj.authUrl === "string" ? resultObj.authUrl : null) ??
      (typeof resultObj.url === "string" ? resultObj.url : null) ??
      null;

    const pending: PendingLogin = {
      loginId: remoteLoginId,
      accountName,
      appServerId: client.id,
      authUrl,
      createdAt: new Date().toISOString()
    };

    this.pendingById.set(remoteLoginId, pending);
    this.sessionDirById.set(remoteLoginId, isolatedHome);

    return { loginId: remoteLoginId, authUrl };
  };

  private tryLoginStart = async (client: AppServerProcess): Promise<unknown> => {
    const candidates: Array<Record<string, unknown>> = [
      { type: "chatgpt" },
      { type: "chatgptOauth" },
      { type: "chatgpt_oauth" },
      {}
    ];

    let lastError: unknown = null;

    for (const params of candidates) {
      try {
        return await client.call("account/login/start", params, 15_000);
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError instanceof Error ? lastError : new Error("Failed to start login");
  };

  complete = async (loginId: string): Promise<AccountRecord> => {
    const pending = this.pendingById.get(loginId);
    if (!pending) {
      throw new Error(`Login not found: ${loginId}`);
    }

    const client = this.appServerPool.get(pending.appServerId);
    if (!client) {
      throw new Error("Login session is no longer available");
    }

    try {
      try {
        await client.waitForNotification("account/login/completed", 180_000);
      } catch {
        await client.call("account/read", {}, 5_000).catch(() => null);
      }

      const sessionHome = this.sessionDirById.get(loginId);
      if (!sessionHome) {
        throw new Error("Login session path not found");
      }

      const authPath = path.join(sessionHome, "auth.json");
      const authJson = await fs.readFile(authPath, "utf8");
      const account = await this.accountService.addFromAuthJson(pending.accountName, authJson, "oauth");

      return account;
    } finally {
      this.cleanup(loginId);
    }
  };

  cancel = (loginId: string): void => {
    this.cleanup(loginId);
  };

  private cleanup = (loginId: string): void => {
    const pending = this.pendingById.get(loginId);
    if (pending) {
      this.appServerPool.remove(pending.appServerId);
    }

    this.pendingById.delete(loginId);

    const sessionHome = this.sessionDirById.get(loginId);
    this.sessionDirById.delete(loginId);

    if (sessionHome) {
      fs.rm(sessionHome, { recursive: true, force: true }).catch(() => undefined);
    }
  };
}
