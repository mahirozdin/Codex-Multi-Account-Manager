import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { atomicWriteFile } from "../../src/services/paths.js";

describe("atomic auth snapshot writes", () => {
  it("keeps target readable across consecutive writes", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "codex-switcher-auth-"));
    const target = path.join(tempDir, "auth.json");

    await atomicWriteFile(target, '{"OPENAI_API_KEY":"sk-first"}');
    await atomicWriteFile(target, '{"OPENAI_API_KEY":"sk-second"}');

    const content = await fs.readFile(target, "utf8");
    expect(() => JSON.parse(content)).not.toThrow();
    expect(content).toContain("sk-second");
  });
});
