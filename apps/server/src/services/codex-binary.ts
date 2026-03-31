import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

export type CodexBinaryResolution = {
  command: string | null;
  source: string;
  checked: string[];
};

type ProbeResult = {
  ok: boolean;
  stdout: string;
  stderr: string;
};

const exists = async (filePath: string): Promise<boolean> => {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
};

const runWithTimeout = async (
  command: string,
  args: string[],
  timeoutMs = 2500
): Promise<ProbeResult> => {
  return new Promise((resolve) => {
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(command, args, {
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true
      });
    } catch {
      resolve({ ok: false, stdout: "", stderr: "" });
      return;
    }

    let stdout = "";
    let stderr = "";
    let settled = false;

    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve({ ok, stdout, stderr });
    };

    const timeout = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // ignore
      }
      done(false);
    }, timeoutMs);

    if (child.stdout) {
      child.stdout.setEncoding("utf8");
      child.stdout.on("data", (chunk) => {
        stdout += chunk;
      });
    }

    if (child.stderr) {
      child.stderr.setEncoding("utf8");
      child.stderr.on("data", (chunk) => {
        stderr += chunk;
      });
    }

    child.on("error", () => {
      clearTimeout(timeout);
      done(false);
    });

    child.on("exit", (code) => {
      clearTimeout(timeout);
      done(code === 0);
    });
  });
};

const probeCodexBinary = async (candidate: string): Promise<boolean> => {
  const appServerHelpProbe = await runWithTimeout(candidate, ["app-server", "--help"], 2000);
  if (!appServerHelpProbe.ok) {
    return false;
  }

  return probeAppServerRpc(candidate, 3500);
};

const probeAppServerRpc = async (candidate: string, timeoutMs: number): Promise<boolean> => {
  return new Promise((resolve) => {
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(candidate, ["app-server"], {
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true
      });
    } catch {
      resolve(false);
      return;
    }

    let buffer = "";
    let settled = false;

    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      try {
        child.kill();
      } catch {
        // ignore
      }
      resolve(ok);
    };

    const timeout = setTimeout(() => done(false), timeoutMs);

    child.on("error", () => {
      clearTimeout(timeout);
      done(false);
    });

    child.on("exit", () => {
      clearTimeout(timeout);
      done(false);
    });

    if (child.stdout) {
      child.stdout.setEncoding("utf8");
      child.stdout.on("data", (chunk) => {
        buffer += chunk;

        while (true) {
          const idx = buffer.indexOf("\n");
          if (idx < 0) break;

          const line = buffer.slice(0, idx).trim();
          buffer = buffer.slice(idx + 1);
          if (!line) continue;

          try {
            const msg = JSON.parse(line) as { id?: number; result?: unknown };
            if (msg.id === 1 && msg.result) {
              clearTimeout(timeout);
              done(true);
              return;
            }
          } catch {
            // ignore parse errors from non-json output
          }
        }
      });
    }

    const initPayload = {
      id: 1,
      method: "initialize",
      params: {
        clientInfo: {
          name: "codex-switcher-probe",
          version: "0.1.0"
        },
        capabilities: {
          optOutNotificationMethods: []
        }
      }
    };

    if (!child.stdin) {
      clearTimeout(timeout);
      done(false);
      return;
    }

    try {
      child.stdin.write(`${JSON.stringify(initPayload)}\n`, "utf8");
    } catch {
      clearTimeout(timeout);
      done(false);
    }
  });
};

const discoverFromPath = async (): Promise<string[]> => {
  if (process.platform === "win32") {
    const hits = new Set<string>();
    const queries = ["codex", "codex.exe"];
    for (const query of queries) {
      const res = await runWithTimeout("where.exe", [query], 1500);
      if (!res.ok) continue;
      const lines = res.stdout
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
      for (const line of lines) {
        hits.add(line);
      }
    }

    return [...hits];
  }

  const res = await runWithTimeout("which", ["codex"], 1500);
  if (!res.ok) return [];
  return res.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
};

const discoverWindowsCandidates = async (): Promise<string[]> => {
  const candidates = new Set<string>();
  const home = os.homedir();

  const staticCandidates = [
    path.join(home, "AppData", "Local", "Microsoft", "WindowsApps", "codex"),
    path.join(home, "AppData", "Local", "Microsoft", "WindowsApps", "codex.exe"),
    path.join(home, "AppData", "Local", "Programs", "Codex", "codex.exe"),
    path.join(home, "AppData", "Local", "Programs", "Codex", "Codex.exe"),
    path.join(home, "AppData", "Local", "Microsoft", "WinGet", "Links", "codex.exe"),
    path.join("C:\\", "Program Files", "Codex", "codex.exe")
  ];

  for (const c of staticCandidates) {
    if (await exists(c)) {
      candidates.add(c);
    }
  }

  const appx = await runWithTimeout(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "Get-AppxPackage | Where-Object { $_.Name -match 'Codex|OpenAI' } | Select-Object -ExpandProperty InstallLocation"
    ],
    3500
  );

  if (appx.ok) {
    const locations = appx.stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    for (const location of locations) {
      const probes = [
        path.join(location, "codex"),
        path.join(location, "codex.exe"),
        path.join(location, "Codex.exe"),
        path.join(location, "app", "codex"),
        path.join(location, "app", "codex.exe"),
        path.join(location, "app", "resources", "codex"),
        path.join(location, "app", "resources", "codex.exe")
      ];

      for (const probe of probes) {
        if (await exists(probe)) {
          candidates.add(probe);
        }
      }
    }
  }

  return [...candidates];
};

const discoverMacCandidates = async (): Promise<string[]> => {
  const candidates = [
    "/opt/homebrew/bin/codex",
    "/usr/local/bin/codex",
    "/Applications/Codex.app/Contents/MacOS/codex",
    path.join(os.homedir(), ".local", "bin", "codex")
  ];

  const resolved: string[] = [];
  for (const c of candidates) {
    if (await exists(c)) {
      resolved.push(c);
    }
  }

  return resolved;
};

const discoverLinuxCandidates = async (): Promise<string[]> => {
  const candidates = [
    "/usr/local/bin/codex",
    "/usr/bin/codex",
    path.join(os.homedir(), ".local", "bin", "codex")
  ];

  const resolved: string[] = [];
  for (const c of candidates) {
    if (await exists(c)) {
      resolved.push(c);
    }
  }

  return resolved;
};

export const resolveCodexBinary = async (): Promise<CodexBinaryResolution> => {
  const checked: string[] = [];

  const envOverride = process.env.CODEX_BINARY?.trim();
  if (envOverride) {
    checked.push(`env:${envOverride}`);
    if (await probeCodexBinary(envOverride)) {
      return {
        command: envOverride,
        source: "CODEX_BINARY",
        checked
      };
    }
  }

  const pathHits = await discoverFromPath();
  for (const hit of pathHits) {
    checked.push(`path:${hit}`);
    if (await probeCodexBinary(hit)) {
      return {
        command: hit,
        source: "PATH",
        checked
      };
    }
  }

  const fallbackCandidates: string[] = [];
  if (process.platform === "win32") {
    fallbackCandidates.push(...(await discoverWindowsCandidates()));
  } else if (process.platform === "darwin") {
    fallbackCandidates.push(...(await discoverMacCandidates()));
  } else {
    fallbackCandidates.push(...(await discoverLinuxCandidates()));
  }

  for (const candidate of fallbackCandidates) {
    checked.push(`fallback:${candidate}`);
    if (await probeCodexBinary(candidate)) {
      return {
        command: candidate,
        source: "fallback-scan",
        checked
      };
    }
  }

  return {
    command: null,
    source: "not-found",
    checked
  };
};
