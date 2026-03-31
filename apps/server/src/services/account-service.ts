import { randomUUID } from "node:crypto";

import type { AccountRecord, AuthSource } from "@codex-switcher/shared";

import type { Paths } from "./paths.js";
import type { VaultAccount, VaultData } from "./model.js";
import { parseAuthJson, readVault, validateAuthJson, writeVault } from "./vault.js";

export class AccountService {
  private lock: Promise<void> = Promise.resolve();

  constructor(
    private readonly paths: Paths,
    private readonly vaultKey: Buffer
  ) {}

  private withLock = async <T>(fn: (vault: VaultData) => Promise<T>): Promise<T> => {
    let release: () => void = () => undefined;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });

    const previous = this.lock;
    this.lock = previous.then(() => next);
    await previous;

    try {
      const vault = await readVault(this.paths.vaultPath, this.vaultKey);
      const result = await fn(vault);
      await writeVault(this.paths.vaultPath, this.vaultKey, vault);
      return result;
    } finally {
      release();
    }
  };

  list = async (): Promise<AccountRecord[]> => {
    const vault = await readVault(this.paths.vaultPath, this.vaultKey);
    return vault.accounts.map((item) => this.toAccountRecord(item, vault.activeAccountId));
  };

  getAccountById = async (id: string): Promise<VaultAccount | null> => {
    const vault = await readVault(this.paths.vaultPath, this.vaultKey);
    return vault.accounts.find((item) => item.id === id) ?? null;
  };

  getActiveAccount = async (): Promise<VaultAccount | null> => {
    const vault = await readVault(this.paths.vaultPath, this.vaultKey);
    if (!vault.activeAccountId) {
      return null;
    }

    return vault.accounts.find((item) => item.id === vault.activeAccountId) ?? null;
  };

  addFromAuthJson = async (name: string, authJson: string, source: AuthSource): Promise<AccountRecord> => {
    validateAuthJson(authJson);
    const meta = parseAuthJson(authJson);

    return this.withLock(async (vault) => {
      if (vault.accounts.some((item) => item.name.toLowerCase() === name.toLowerCase())) {
        throw new Error(`Account name already exists: ${name}`);
      }

      const now = new Date().toISOString();
      const account: VaultAccount = {
        id: randomUUID(),
        name,
        email: meta.email,
        planType: meta.planType,
        createdAt: now,
        lastActivatedAt: null,
        source,
        lastThreadId: null,
        authJson,
        lastLimits: null
      };

      vault.accounts.push(account);
      if (!vault.activeAccountId) {
        vault.activeAccountId = account.id;
        account.lastActivatedAt = now;
      }

      return this.toAccountRecord(account, vault.activeAccountId);
    });
  };

  ensureFromAuthJson = async (
    authJson: string,
    options?: { preferredName?: string; source?: AuthSource }
  ): Promise<AccountRecord> => {
    validateAuthJson(authJson);
    const meta = parseAuthJson(authJson);

    return this.withLock(async (vault) => {
      const existingByAuth = vault.accounts.find((item) => item.authJson === authJson);
      const now = new Date().toISOString();

      if (existingByAuth) {
        if (!existingByAuth.email && meta.email) {
          existingByAuth.email = meta.email;
        }
        if (!existingByAuth.planType && meta.planType) {
          existingByAuth.planType = meta.planType;
        }
        if (!vault.activeAccountId) {
          vault.activeAccountId = existingByAuth.id;
          existingByAuth.lastActivatedAt = now;
        }

        return this.toAccountRecord(existingByAuth, vault.activeAccountId);
      }

      const baseName =
        options?.preferredName?.trim() ||
        (meta.email ? `Auto (${meta.email})` : "Auto Imported Account");
      const name = this.generateUniqueName(vault.accounts, baseName);

      const account: VaultAccount = {
        id: randomUUID(),
        name,
        email: meta.email,
        planType: meta.planType,
        createdAt: now,
        lastActivatedAt: null,
        source: options?.source ?? "import",
        lastThreadId: null,
        authJson,
        lastLimits: null
      };

      vault.accounts.push(account);
      if (!vault.activeAccountId) {
        vault.activeAccountId = account.id;
        account.lastActivatedAt = now;
      }

      return this.toAccountRecord(account, vault.activeAccountId);
    });
  };

  setActive = async (id: string): Promise<void> => {
    await this.withLock(async (vault) => {
      const found = vault.accounts.find((item) => item.id === id);
      if (!found) {
        throw new Error(`Account not found: ${id}`);
      }

      vault.activeAccountId = id;
      found.lastActivatedAt = new Date().toISOString();
    });
  };

  setThreadId = async (id: string, threadId: string | null): Promise<AccountRecord> => {
    return this.withLock(async (vault) => {
      const found = vault.accounts.find((item) => item.id === id);
      if (!found) {
        throw new Error(`Account not found: ${id}`);
      }

      found.lastThreadId = threadId;
      return this.toAccountRecord(found, vault.activeAccountId);
    });
  };

  updateLimits = async (id: string, limits: VaultAccount["lastLimits"]): Promise<void> => {
    await this.withLock(async (vault) => {
      const found = vault.accounts.find((item) => item.id === id);
      if (!found) {
        throw new Error(`Account not found: ${id}`);
      }

      found.lastLimits = limits;
    });
  };

  getAuthJson = async (id: string): Promise<string> => {
    const account = await this.getAccountById(id);
    if (!account) {
      throw new Error(`Account not found: ${id}`);
    }

    return account.authJson;
  };

  private toAccountRecord = (item: VaultAccount, activeId: string | null): AccountRecord => {
    return {
      id: item.id,
      name: item.name,
      email: item.email,
      planType: item.planType,
      createdAt: item.createdAt,
      lastActivatedAt: item.lastActivatedAt,
      source: item.source,
      isActive: item.id === activeId,
      lastThreadId: item.lastThreadId,
      continueUrl: item.lastThreadId ? `codex://threads/${item.lastThreadId}` : null,
      limits: item.lastLimits
    };
  };

  private generateUniqueName = (accounts: VaultAccount[], baseName: string): string => {
    const normalized = baseName.trim() || "Account";
    const lower = normalized.toLowerCase();
    if (!accounts.some((item) => item.name.toLowerCase() === lower)) {
      return normalized;
    }

    let i = 2;
    while (accounts.some((item) => item.name.toLowerCase() === `${lower} #${i}`)) {
      i += 1;
    }

    return `${normalized} #${i}`;
  };
}
