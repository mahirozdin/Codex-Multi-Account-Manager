import crypto from "node:crypto";
import fs from "node:fs/promises";

import type { VaultData } from "./model.js";

const VAULT_VERSION = 1;
const ALGO = "aes-256-gcm";

type VaultEnvelope = {
  version: number;
  iv: string;
  tag: string;
  ciphertext: string;
};

const emptyVault = (): VaultData => ({
  version: 1,
  activeAccountId: null,
  accounts: []
});

export const readVault = async (vaultPath: string, key: Buffer): Promise<VaultData> => {
  try {
    const file = await fs.readFile(vaultPath, "utf8");
    const envelope = JSON.parse(file) as VaultEnvelope;
    if (envelope.version !== VAULT_VERSION) {
      throw new Error(`Unsupported vault version: ${envelope.version}`);
    }

    const iv = Buffer.from(envelope.iv, "base64");
    const tag = Buffer.from(envelope.tag, "base64");
    const ciphertext = Buffer.from(envelope.ciphertext, "base64");

    const decipher = crypto.createDecipheriv(ALGO, key, iv);
    decipher.setAuthTag(tag);

    const clear = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const parsed = JSON.parse(clear.toString("utf8")) as VaultData;
    return {
      version: parsed.version ?? 1,
      activeAccountId: parsed.activeAccountId ?? null,
      accounts: parsed.accounts ?? []
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return emptyVault();
    }

    throw error;
  }
};

export const writeVault = async (vaultPath: string, key: Buffer, data: VaultData): Promise<void> => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key, iv);

  const plaintext = Buffer.from(JSON.stringify(data), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  const envelope: VaultEnvelope = {
    version: VAULT_VERSION,
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    ciphertext: ciphertext.toString("base64")
  };

  const tmpPath = `${vaultPath}.tmp-${Date.now()}`;
  await fs.writeFile(tmpPath, JSON.stringify(envelope), { encoding: "utf8" });
  await fs.rename(tmpPath, vaultPath);
};

export const parseAuthJson = (authJson: string): { email: string | null; planType: string | null } => {
  try {
    const parsed = JSON.parse(authJson) as {
      tokens?: { id_token?: string };
    };

    const idToken = parsed.tokens?.id_token;
    if (!idToken) {
      return { email: null, planType: null };
    }

    const parts = idToken.split(".");
    if (parts.length !== 3) {
      return { email: null, planType: null };
    }

    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as {
      email?: string;
      [k: string]: unknown;
    };

    const authClaim = payload["https://api.openai.com/auth"] as Record<string, unknown> | undefined;
    const planType = typeof authClaim?.chatgpt_plan_type === "string" ? authClaim.chatgpt_plan_type : null;

    return {
      email: typeof payload.email === "string" ? payload.email : null,
      planType
    };
  } catch {
    return { email: null, planType: null };
  }
};

export const validateAuthJson = (authJson: string): void => {
  const parsed = JSON.parse(authJson) as {
    OPENAI_API_KEY?: string;
    tokens?: {
      access_token?: string;
      refresh_token?: string;
      id_token?: string;
      account_id?: string;
    };
  };

  const hasApiKey = typeof parsed.OPENAI_API_KEY === "string" && parsed.OPENAI_API_KEY.length > 10;
  const hasTokens = Boolean(parsed.tokens?.access_token && parsed.tokens?.id_token);

  if (!hasApiKey && !hasTokens) {
    throw new Error("Invalid auth.json payload: expected OPENAI_API_KEY or tokens");
  }
};
