import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

import type { RuntimeStatus } from "@codex-switcher/shared";
import type { CodexBinaryResolution } from "./codex-binary.js";

import { atomicWriteFile } from "./paths.js";

const platformName = (): RuntimeStatus["platform"] => {
  if (process.platform === "win32") return "win32";
  if (process.platform === "darwin") return "darwin";
  if (process.platform === "linux") return "linux";
  return "unknown";
};

const runCommand = async (command: string, args: string[]): Promise<string> => {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      out += chunk;
    });

    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => {
      err += chunk;
    });

    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve(out);
      } else {
        reject(new Error(err || `Command failed: ${command}`));
      }
    });
  });
};

export class RuntimeService {
  constructor(
    private readonly codexHome: string,
    private readonly codexBinary: CodexBinaryResolution
  ) {}

  getStatus = async (): Promise<RuntimeStatus> => {
    const count = await this.findCodexProcesses();
    return {
      codexRunning: count > 0,
      processCount: count,
      canHotSwitch: true,
      platform: platformName(),
      codexBinaryAvailable: Boolean(this.codexBinary.command),
      codexBinaryPath: this.codexBinary.command,
      codexBinarySource: this.codexBinary.source,
      codexBinaryChecked: this.codexBinary.checked
    };
  };

  private findCodexProcesses = async (): Promise<number> => {
    if (process.platform === "win32") {
      try {
        const output = await runCommand("powershell.exe", [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          "(Get-CimInstance Win32_Process | Where-Object { $_.Name -ieq 'Codex.exe' -or $_.Name -ieq 'codex.exe' }).Count"
        ]);
        const parsed = Number.parseInt(output.trim(), 10);
        return Number.isFinite(parsed) ? parsed : 0;
      } catch {
        return 0;
      }
    }

    if (process.platform === "darwin" || process.platform === "linux") {
      try {
        const output = await runCommand("sh", ["-lc", "ps -A -o command | grep -i '[c]odex' | wc -l"]);
        const parsed = Number.parseInt(output.trim(), 10);
        return Number.isFinite(parsed) ? parsed : 0;
      } catch {
        return 0;
      }
    }

    return 0;
  };

  writeActiveAuthJson = async (authJson: string): Promise<void> => {
    const authPath = path.join(this.codexHome, "auth.json");
    await fs.mkdir(this.codexHome, { recursive: true });
    await atomicWriteFile(authPath, authJson);
  };

  verifyAuthFileReadable = async (): Promise<boolean> => {
    try {
      const authPath = path.join(this.codexHome, "auth.json");
      const content = await fs.readFile(authPath, "utf8");
      JSON.parse(content);
      return true;
    } catch {
      return false;
    }
  };

  restartSoft = async (): Promise<{ ok: boolean; message: string }> => {
    try {
      if (!this.codexBinary.command) {
        return {
          ok: false,
          message:
            "`codex` binary could not be resolved. Set CODEX_BINARY or add codex to PATH."
        };
      }

      if (process.platform === "win32") {
        await runCommand("powershell.exe", [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          "Get-Process Codex -ErrorAction SilentlyContinue | Stop-Process -Force"
        ]).catch(() => "");
        const child = spawn(this.codexBinary.command, ["app"], {
          detached: true,
          stdio: "ignore",
          windowsHide: true
        });
        child.unref();

        return { ok: true, message: "Codex restart command triggered on Windows." };
      }

      if (process.platform === "darwin") {
        await runCommand("pkill", ["-f", "codex"]).catch(() => "");
        const child = spawn(this.codexBinary.command, ["app"], {
          detached: true,
          stdio: "ignore"
        });
        child.unref();
        return { ok: true, message: "Codex restart command triggered on macOS." };
      }

      if (process.platform === "linux") {
        await runCommand("sh", ["-lc", "pkill -f codex || true"]).catch(() => "");
        const child = spawn(this.codexBinary.command, ["app"], {
          detached: true,
          stdio: "ignore"
        });
        child.unref();
        return { ok: true, message: "Codex restart command triggered on Linux." };
      }

      return {
        ok: false,
        message: `Soft restart not supported on ${os.platform()}.`
      };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : String(error)
      };
    }
  };
}
