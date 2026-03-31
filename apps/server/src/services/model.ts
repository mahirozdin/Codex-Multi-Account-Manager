import type { AccountLimits, AuthSource } from "@codex-switcher/shared";

export type VaultAccount = {
  id: string;
  name: string;
  email: string | null;
  planType: string | null;
  createdAt: string;
  lastActivatedAt: string | null;
  source: AuthSource;
  lastThreadId: string | null;
  authJson: string;
  lastLimits: AccountLimits | null;
};

export type VaultData = {
  version: number;
  activeAccountId: string | null;
  accounts: VaultAccount[];
};

export type PendingLogin = {
  loginId: string;
  accountName: string;
  appServerId: string;
  authUrl: string | null;
  createdAt: string;
};

export type JsonRpcRequest = {
  id: number;
  method: string;
  params?: Record<string, unknown>;
};

export type JsonRpcResponse = {
  id?: number;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
  method?: string;
  params?: unknown;
};
