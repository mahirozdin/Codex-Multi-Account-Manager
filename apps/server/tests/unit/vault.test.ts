import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { readVault, writeVault } from "../../src/services/vault.js";

describe("vault encryption", () => {
  it("roundtrips encrypted vault data", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "codex-switcher-vault-"));
    const vaultPath = path.join(tempDir, "vault.enc");
    const key = Buffer.alloc(32, 7);

    await writeVault(vaultPath, key, {
      version: 1,
      activeAccountId: "abc",
      accounts: [
        {
          id: "abc",
          name: "Primary",
          email: "a@b.com",
          planType: "plus",
          createdAt: new Date().toISOString(),
          lastActivatedAt: null,
          source: "import",
          lastThreadId: null,
          authJson: "{\"OPENAI_API_KEY\":\"sk-test\"}",
          lastLimits: null
        }
      ]
    });

    const loaded = await readVault(vaultPath, key);
    expect(loaded.accounts).toHaveLength(1);
    expect(loaded.accounts[0]?.name).toBe("Primary");
    expect(loaded.activeAccountId).toBe("abc");
  });
});
