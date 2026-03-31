import os from "node:os";
import path from "node:path";

export type ServerEnv = {
  port: number;
  host: string;
  dataDir: string;
  codexHome: string;
  schedulerIntervalMs: number;
  schedulerConcurrency: number;
};

const parseIntSafe = (value: string | undefined, fallback: number) => {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const getEnv = (): ServerEnv => {
  const home = os.homedir();
  const dataDir = process.env.CODEX_SWITCHER_DATA_DIR ?? path.join(home, ".codex-switcher");
  const codexHome = process.env.CODEX_HOME ?? path.join(home, ".codex");

  return {
    port: parseIntSafe(process.env.CODEX_SWITCHER_PORT, 3210),
    host: process.env.CODEX_SWITCHER_HOST ?? "127.0.0.1",
    dataDir,
    codexHome,
    schedulerIntervalMs: parseIntSafe(process.env.CODEX_SWITCHER_SCHEDULER_MS, 60_000),
    schedulerConcurrency: parseIntSafe(process.env.CODEX_SWITCHER_SCHEDULER_CONCURRENCY, 3)
  };
};
