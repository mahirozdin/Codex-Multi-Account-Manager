import crypto from "node:crypto";
import keytar from "keytar";

const SERVICE_NAME = "codex-multi-account-switcher";
const ACCOUNT_NAME = "vault-master-key-v1";

export const getOrCreateVaultKey = async (): Promise<Buffer> => {
  const existing = await keytar.getPassword(SERVICE_NAME, ACCOUNT_NAME);
  if (existing) {
    return Buffer.from(existing, "base64");
  }

  const key = crypto.randomBytes(32);
  await keytar.setPassword(SERVICE_NAME, ACCOUNT_NAME, key.toString("base64"));
  return key;
};
