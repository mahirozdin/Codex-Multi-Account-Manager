import type { AccountRecord, RuntimeStatus, SwitchResult } from "@codex-switcher/shared";

type Json = Record<string, unknown>;

const request = async <T>(url: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json"
    },
    ...init
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string; detail?: string };
    throw new Error(body.detail ?? body.error ?? `Request failed: ${response.status}`);
  }

  return (await response.json()) as T;
};

export const api = {
  listAccounts: async (): Promise<AccountRecord[]> => {
    const payload = await request<{ accounts: AccountRecord[] }>("/api/accounts");
    return payload.accounts;
  },

  importAuth: async (name: string, authJson: string): Promise<AccountRecord> => {
    const payload = await request<{ account: AccountRecord }>("/api/accounts/import-auth", {
      method: "POST",
      body: JSON.stringify({ name, authJson })
    });
    return payload.account;
  },

  importCurrentAuth: async (): Promise<AccountRecord[]> => {
    const payload = await request<{ account: AccountRecord; accounts: AccountRecord[] }>(
      "/api/accounts/import-current",
      {
        method: "POST"
      }
    );
    void payload.account;
    return payload.accounts;
  },

  startLogin: async (name: string): Promise<{ loginId: string; authUrl: string | null }> => {
    return request("/api/accounts/login/start", {
      method: "POST",
      body: JSON.stringify({ name })
    });
  },

  completeLogin: async (loginId: string): Promise<AccountRecord> => {
    const payload = await request<{ account: AccountRecord }>("/api/accounts/login/complete", {
      method: "POST",
      body: JSON.stringify({ loginId })
    });
    return payload.account;
  },

  cancelLogin: async (loginId: string): Promise<void> => {
    await request("/api/accounts/login/cancel", {
      method: "POST",
      body: JSON.stringify({ loginId })
    });
  },

  activateAccount: async (
    id: string,
    forceFallback = false
  ): Promise<{ result: SwitchResult; accounts: AccountRecord[] }> => {
    return request(`/api/accounts/${id}/activate`, {
      method: "POST",
      body: JSON.stringify({ forceFallback })
    });
  },

  refreshAccountLimits: async (id: string): Promise<AccountRecord[]> => {
    const payload = await request<{ limits: Json }>(`/api/accounts/${id}/limits`);
    void payload;
    return api.listAccounts();
  },

  refreshAllLimits: async (): Promise<AccountRecord[]> => {
    const payload = await request<{ accounts: AccountRecord[] }>("/api/limits/refresh", {
      method: "POST"
    });
    return payload.accounts;
  },

  runtimeStatus: async (): Promise<RuntimeStatus> => {
    const payload = await request<{ status: RuntimeStatus }>("/api/runtime/status");
    return payload.status;
  },

  restartSoft: async (): Promise<{ ok: boolean; message: string }> => {
    return request("/api/runtime/restart-soft", {
      method: "POST"
    });
  },

  setThreadId: async (id: string, threadId: string | null): Promise<AccountRecord> => {
    const payload = await request<{ account: AccountRecord }>(`/api/accounts/${id}/thread`, {
      method: "PATCH",
      body: JSON.stringify({ threadId })
    });
    return payload.account;
  }
};
