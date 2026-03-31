import { mkdir } from "node:fs/promises";
import path from "node:path";

import type { AccountLimits, LimitWindow } from "@codex-switcher/shared";

import { AppServerProcess } from "../providers/app-server-client.js";
import { writeAuthIntoCodeHome } from "./auth-file.js";

const toLimitWindow = (input: unknown): LimitWindow | null => {
  if (!input || typeof input !== "object") {
    return null;
  }

  const obj = input as Record<string, unknown>;
  const usedPercent = typeof obj.usedPercent === "number" ? obj.usedPercent : null;
  const windowDurationMins = typeof obj.windowDurationMins === "number" ? obj.windowDurationMins : null;
  const resetsAt = typeof obj.resetsAt === "number" ? obj.resetsAt : null;

  if (usedPercent === null) {
    return null;
  }

  return {
    usedPercent,
    windowDurationMins,
    resetsAt
  };
};

export const parseOfficialRateLimits = (result: unknown): AccountLimits => {
  const now = new Date().toISOString();

  const resultObj = (result ?? {}) as Record<string, unknown>;
  const top = (resultObj.rateLimits ?? resultObj.rate_limits ?? null) as Record<string, unknown> | null;

  const primary = toLimitWindow(top?.primary ?? null);
  const secondary = toLimitWindow(top?.secondary ?? null);

  return {
    primary,
    secondary,
    fetchedAt: now,
    source: "official",
    stale: false,
    error: null
  };
};

export const parseFallbackRateLimits = (result: unknown): AccountLimits => {
  const now = new Date().toISOString();

  const root = result as {
    rate_limit?: {
      primary_window?: {
        used_percent?: number;
        limit_window_seconds?: number | null;
        reset_at?: number | null;
      } | null;
      secondary_window?: {
        used_percent?: number;
        limit_window_seconds?: number | null;
        reset_at?: number | null;
      } | null;
    };
  };

  const toWindow = (window: {
    used_percent?: number;
    limit_window_seconds?: number | null;
    reset_at?: number | null;
  } | null | undefined): LimitWindow | null => {
    if (!window || typeof window.used_percent !== "number") {
      return null;
    }

    return {
      usedPercent: window.used_percent,
      windowDurationMins:
        typeof window.limit_window_seconds === "number"
          ? Math.ceil(window.limit_window_seconds / 60)
          : null,
      resetsAt: typeof window.reset_at === "number" ? window.reset_at : null
    };
  };

  return {
    primary: toWindow(root.rate_limit?.primary_window),
    secondary: toWindow(root.rate_limit?.secondary_window),
    fetchedAt: now,
    source: "fallback",
    stale: false,
    error: null
  };
};

const parseAuthForFallback = (
  authJson: string
): {
  accessToken: string | null;
  accountId: string | null;
  apiKey: string | null;
} => {
  const parsed = JSON.parse(authJson) as {
    OPENAI_API_KEY?: string;
    tokens?: {
      access_token?: string;
      account_id?: string;
    };
  };

  return {
    accessToken: parsed.tokens?.access_token ?? null,
    accountId: parsed.tokens?.account_id ?? null,
    apiKey: parsed.OPENAI_API_KEY ?? null
  };
};

export class LimitProvider {
  constructor(
    private readonly runtimeCodeHomesDir: string,
    private readonly codexCommand: string | null
  ) {}

  readLimits = async (accountId: string, authJson: string): Promise<AccountLimits> => {
    try {
      return await this.readOfficial(accountId, authJson);
    } catch {
      return this.readFallback(authJson);
    }
  };

  private readOfficial = async (accountId: string, authJson: string): Promise<AccountLimits> => {
    const isolatedHome = path.join(this.runtimeCodeHomesDir, accountId);
    await mkdir(isolatedHome, { recursive: true });
    await writeAuthIntoCodeHome(isolatedHome, authJson);

    const client = await AppServerProcess.create({
      codexHome: isolatedHome,
      clientName: "codex-switcher-limit",
      codexCommand: this.codexCommand
    });

    try {
      const result = await client.call("account/rateLimits/read", {});
      return parseOfficialRateLimits(result);
    } finally {
      client.stop();
    }
  };

  private readFallback = async (authJson: string): Promise<AccountLimits> => {
    const auth = parseAuthForFallback(authJson);

    if (auth.accessToken) {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${auth.accessToken}`,
        "User-Agent": "codex-cli/1.0.0"
      };

      if (auth.accountId) {
        headers["chatgpt-account-id"] = auth.accountId;
      }

      const response = await fetch("https://chatgpt.com/backend-api/wham/usage", {
        method: "GET",
        headers
      });

      if (!response.ok) {
        throw new Error(`Fallback usage failed with ${response.status}`);
      }

      const payload = (await response.json()) as unknown;
      return parseFallbackRateLimits(payload);
    }

    if (auth.apiKey) {
      const now = new Date().toISOString();
      return {
        primary: null,
        secondary: null,
        fetchedAt: now,
        source: "fallback",
        stale: true,
        error: "Rate limits are not exposed for API key auth in this interface"
      };
    }

    throw new Error("No fallback auth information available");
  };
}
