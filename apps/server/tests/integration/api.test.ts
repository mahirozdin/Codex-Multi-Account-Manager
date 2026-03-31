import { describe, expect, it } from "vitest";

import { buildServer } from "../../src/app.js";

const createStubContext = () => {
  const accounts = [
    {
      id: "4b0ff2f8-8fa0-4bd6-a93a-7ac4f6d90101",
      name: "A",
      email: null,
      planType: null,
      createdAt: new Date().toISOString(),
      lastActivatedAt: null,
      source: "import" as const,
      isActive: true,
      lastThreadId: null,
      continueUrl: null,
      limits: null
    }
  ];

  return {
    accountService: {
      list: async () => accounts,
      addFromAuthJson: async () => accounts[0],
      getAuthJson: async () => '{"OPENAI_API_KEY":"sk-test"}',
      updateLimits: async () => undefined,
      setThreadId: async () => accounts[0]
    },
    runtimeService: {
      getStatus: async () => ({
        codexRunning: false,
        processCount: 0,
        canHotSwitch: true,
        platform: "win32" as const,
        codexBinaryAvailable: true,
        codexBinaryPath: "codex",
        codexBinarySource: "PATH",
        codexBinaryChecked: ["path:codex"]
      }),
      restartSoft: async () => ({ ok: true, message: "ok" })
    },
    switchService: {
      activate: async () => ({ mode: "hot" as const, verified: true, notes: ["ok"] })
    },
    eventBus: {
      publish: () => undefined,
      subscribe: () => () => undefined
    },
    limitProvider: {
      readLimits: async () => ({
        primary: { usedPercent: 10, windowDurationMins: 300, resetsAt: 1 },
        secondary: { usedPercent: 15, windowDurationMins: 10080, resetsAt: 2 },
        fetchedAt: new Date().toISOString(),
        source: "official" as const,
        stale: false,
        error: null
      })
    },
    limitScheduler: {
      start: () => undefined,
      stop: () => undefined,
      refreshAll: async () => undefined
    },
    loginService: {
      start: async () => ({ loginId: "l1", authUrl: "https://example.com" }),
      complete: async () => accounts[0],
      cancel: () => undefined
    },
    shutdown: () => undefined
  };
};

describe("api integration", () => {
  it("supports account import and activation flows", async () => {
    const app = await buildServer(createStubContext() as never);

    const importRes = await app.inject({
      method: "POST",
      url: "/api/accounts/import-auth",
      payload: {
        name: "Test",
        authJson: '{"OPENAI_API_KEY":"sk-test"}'
      }
    });

    expect(importRes.statusCode).toBe(201);

    const activateRes = await app.inject({
      method: "POST",
      url: "/api/accounts/4b0ff2f8-8fa0-4bd6-a93a-7ac4f6d90101/activate",
      payload: {}
    });

    expect(activateRes.statusCode).toBe(200);
    const body = activateRes.json();
    expect(body.result.verified).toBe(true);

    await app.close();
  });

  it("refreshes limits and runtime status", async () => {
    const app = await buildServer(createStubContext() as never);

    const refreshRes = await app.inject({
      method: "POST",
      url: "/api/limits/refresh"
    });
    expect(refreshRes.statusCode).toBe(200);

    const runtimeRes = await app.inject({
      method: "GET",
      url: "/api/runtime/status"
    });
    expect(runtimeRes.statusCode).toBe(200);

    await app.close();
  });
});
