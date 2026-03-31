import fs from "node:fs/promises";
import path from "node:path";

import { buildPaths, ensurePaths } from "./paths.js";
import { getOrCreateVaultKey } from "./keychain.js";
import { AccountService } from "./account-service.js";
import { EventBus } from "./event-bus.js";
import { RuntimeService } from "./runtime-service.js";
import { SwitchService } from "./switch-service.js";
import { LimitProvider } from "./limit-provider.js";
import { LimitScheduler } from "./limit-scheduler.js";
import { AppServerPool } from "../providers/app-server-client.js";
import { LoginService } from "./login-service.js";
import type { ServerEnv } from "../config/env.js";
import { resolveCodexBinary } from "./codex-binary.js";
import { logError, logInfo } from "../utils/logger.js";
import type { AccountRecord } from "@codex-switcher/shared";

export type AppContext = {
  accountService: AccountService;
  runtimeService: RuntimeService;
  switchService: SwitchService;
  eventBus: EventBus;
  limitProvider: LimitProvider;
  limitScheduler: LimitScheduler;
  loginService: LoginService;
  importCurrentAuth: () => Promise<AccountRecord>;
  shutdown: () => void;
};

export const createAppContext = async (env: ServerEnv): Promise<AppContext> => {
  const paths = buildPaths(env.dataDir);
  await ensurePaths(paths);

  const codexBinary = await resolveCodexBinary();
  if (codexBinary.command) {
    logInfo(`[codex-binary] resolved from ${codexBinary.source}: ${codexBinary.command}`);
  } else {
    logInfo(
      `[codex-binary] not found. checked: ${codexBinary.checked.join(" | ") || "none"}`
    );
  }

  const key = await getOrCreateVaultKey();
  const appServerPool = new AppServerPool();
  const eventBus = new EventBus();

  const accountService = new AccountService(paths, key);
  const importCurrentAuth = createImportCurrentAuth(accountService, env.codexHome);
  await bootstrapFromExistingAuth(importCurrentAuth);
  const runtimeService = new RuntimeService(env.codexHome, codexBinary);
  const limitProvider = new LimitProvider(paths.runtimeCodeHomesDir, codexBinary.command);
  const switchService = new SwitchService(
    accountService,
    runtimeService,
    eventBus,
    env.codexHome,
    codexBinary.command
  );
  const loginService = new LoginService(
    accountService,
    appServerPool,
    paths,
    codexBinary.command
  );

  const limitScheduler = new LimitScheduler(
    accountService,
    limitProvider,
    eventBus,
    env.schedulerIntervalMs,
    env.schedulerConcurrency
  );

  const shutdown = () => {
    limitScheduler.stop();
    appServerPool.stopAll();
  };

  return {
    accountService,
    runtimeService,
    switchService,
    eventBus,
    limitProvider,
    limitScheduler,
    loginService,
    importCurrentAuth,
    shutdown
  };
};

const createImportCurrentAuth = (
  accountService: AccountService,
  codexHome: string
): (() => Promise<AccountRecord>) => {
  return async () => {
    const authPath = path.join(codexHome, "auth.json");
    const authJson = await fs.readFile(authPath, "utf8");
    return accountService.ensureFromAuthJson(authJson, {
      preferredName: "Auto Imported (Current Codex)",
      source: "import"
    });
  };
};

const bootstrapFromExistingAuth = async (
  importCurrentAuth: () => Promise<AccountRecord>
): Promise<void> => {
  try {
    const account = await importCurrentAuth();
    logInfo(`[bootstrap] auth.json imported/linked as account: ${account.name}`);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return;
    }

    logError("[bootstrap] failed to import existing auth.json", error);
  }
};
