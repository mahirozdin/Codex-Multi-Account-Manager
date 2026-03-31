import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { AccountService } from "../../src/services/account-service.js";
import { buildPaths, ensurePaths } from "../../src/services/paths.js";

describe("account service ensureFromAuthJson", () => {
  it("deduplicates same auth payload across bootstraps", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "codex-switcher-account-"));
    const paths = buildPaths(tempDir);
    await ensurePaths(paths);

    const service = new AccountService(paths, crypto.randomBytes(32));
    const authJson = '{"OPENAI_API_KEY":"sk-test-1234567890"}';

    const first = await service.ensureFromAuthJson(authJson, {
      preferredName: "Auto Imported (Current Codex)"
    });
    const second = await service.ensureFromAuthJson(authJson, {
      preferredName: "Different Name"
    });

    const all = await service.list();
    expect(first.id).toBe(second.id);
    expect(all).toHaveLength(1);
    expect(all[0]?.isActive).toBe(true);
  });
});

