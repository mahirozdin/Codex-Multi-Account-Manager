import { randomUUID } from "node:crypto";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";

import type { JsonRpcResponse } from "../services/model.js";
import { logError } from "../utils/logger.js";

type PendingCall = {
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
  timeout: NodeJS.Timeout;
};

type NotificationWaiter = {
  method: string;
  resolve: (payload: JsonRpcResponse) => void;
  reject: (reason?: unknown) => void;
  timeout: NodeJS.Timeout;
};

const normalizeSpawnError = (error: unknown): Error => {
  if (error instanceof Error) {
    const withCode = error as NodeJS.ErrnoException;
    if (withCode.code === "ENOENT") {
      return new Error("`codex` command not found in PATH. Install Codex CLI or add it to PATH.");
    }
    return error;
  }

  return new Error(String(error));
};

export class AppServerProcess {
  readonly id: string;
  private readonly proc: ChildProcessWithoutNullStreams;
  private nextId = 1;
  private stdoutBuffer = "";
  private readonly pending = new Map<number, PendingCall>();
  private readonly waiters: NotificationWaiter[] = [];
  private closed = false;
  private closedError: Error | null = null;

  private constructor(id: string, proc: ChildProcessWithoutNullStreams) {
    this.id = id;
    this.proc = proc;

    this.proc.stdout.setEncoding("utf8");
    this.proc.stdout.on("data", (chunk) => this.onStdout(chunk));

    this.proc.stderr.setEncoding("utf8");
    this.proc.stderr.on("data", (chunk) => {
      const text = String(chunk).trim();
      if (text.length > 0) {
        logError("[app-server stderr]", text);
      }
    });

    this.proc.on("error", (error) => {
      this.fail(normalizeSpawnError(error));
    });

    this.proc.on("exit", (code, signal) => {
      if (this.closed) {
        return;
      }

      const detail = code !== null ? `code=${code}` : `signal=${signal ?? "unknown"}`;
      const hint =
        code === 0
          ? " Selected codex binary may not support persistent app-server mode; set CODEX_BINARY explicitly."
          : "";
      this.fail(new Error(`app-server exited (${detail}).${hint}`));
    });
  }

  static async create(options: {
    codexHome: string;
    clientName: string;
    timeoutMs?: number;
    codexCommand?: string | null;
  }): Promise<AppServerProcess> {
    if (!options.codexCommand) {
      throw new Error(
        "`codex` binary could not be resolved. Set CODEX_BINARY or add codex to PATH."
      );
    }

    const proc = spawn(options.codexCommand, ["app-server"], {
      env: {
        ...process.env,
        CODEX_HOME: options.codexHome
      },
      stdio: ["pipe", "pipe", "pipe"]
    });

    const client = new AppServerProcess(randomUUID(), proc);
    const timeoutMs = options.timeoutMs ?? 10_000;

    try {
      await client.call(
        "initialize",
        {
          clientInfo: {
            name: options.clientName,
            version: "0.1.0"
          },
          capabilities: {
            optOutNotificationMethods: []
          }
        },
        timeoutMs
      );

      client.notify("initialized", {});
      return client;
    } catch (error) {
      client.stop();
      throw normalizeSpawnError(error);
    }
  }

  async call(method: string, params?: Record<string, unknown>, timeoutMs = 10_000): Promise<unknown> {
    if (this.closed) {
      throw this.closedError ?? new Error("app-server is closed");
    }

    const id = this.nextId;
    this.nextId += 1;

    const payload: Record<string, unknown> = { id, method };
    if (params !== undefined) {
      payload.params = params;
    }

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timed out waiting for ${method}`));
      }, timeoutMs);

      this.pending.set(id, { resolve, reject, timeout });

      try {
        this.write(payload);
      } catch (error) {
        clearTimeout(timeout);
        this.pending.delete(id);
        reject(normalizeSpawnError(error));
      }
    });
  }

  notify(method: string, params?: Record<string, unknown>): void {
    if (this.closed) {
      return;
    }

    const payload: Record<string, unknown> = { method };
    if (params !== undefined) {
      payload.params = params;
    }

    try {
      this.write(payload);
    } catch (error) {
      this.fail(normalizeSpawnError(error));
    }
  }

  waitForNotification(method: string, timeoutMs = 30_000): Promise<JsonRpcResponse> {
    if (this.closed) {
      return Promise.reject(this.closedError ?? new Error("app-server is closed"));
    }

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        const idx = this.waiters.findIndex((item) => item.resolve === resolve);
        if (idx >= 0) {
          this.waiters.splice(idx, 1);
        }
        reject(new Error(`Timed out waiting for notification: ${method}`));
      }, timeoutMs);

      this.waiters.push({ method, resolve, reject, timeout });
    });
  }

  stop(): void {
    if (!this.proc.killed) {
      this.proc.kill();
    }
  }

  private write(payload: Record<string, unknown>): void {
    if (this.closed) {
      throw this.closedError ?? new Error("app-server is closed");
    }

    this.proc.stdin.write(`${JSON.stringify(payload)}\n`, "utf8");
  }

  private fail(error: Error): void {
    if (this.closed) {
      return;
    }

    this.closed = true;
    this.closedError = error;

    for (const [id, call] of this.pending.entries()) {
      clearTimeout(call.timeout);
      call.reject(new Error(`${error.message} (while waiting for response ${id})`));
    }
    this.pending.clear();

    while (this.waiters.length > 0) {
      const waiter = this.waiters.shift();
      if (!waiter) break;
      clearTimeout(waiter.timeout);
      waiter.reject(new Error(`${error.message} (while waiting for notification ${waiter.method})`));
    }
  }

  private onStdout(chunk: string): void {
    this.stdoutBuffer += chunk;

    while (true) {
      const index = this.stdoutBuffer.indexOf("\n");
      if (index < 0) {
        break;
      }

      const line = this.stdoutBuffer.slice(0, index).trim();
      this.stdoutBuffer = this.stdoutBuffer.slice(index + 1);

      if (!line) {
        continue;
      }

      let parsed: JsonRpcResponse;
      try {
        parsed = JSON.parse(line) as JsonRpcResponse;
      } catch (error) {
        logError("[app-server parse error]", error);
        continue;
      }

      if (typeof parsed.id === "number") {
        const call = this.pending.get(parsed.id);
        if (!call) {
          continue;
        }

        clearTimeout(call.timeout);
        this.pending.delete(parsed.id);

        if (parsed.error) {
          call.reject(new Error(parsed.error.message));
        } else {
          call.resolve(parsed.result);
        }
        continue;
      }

      if (parsed.method) {
        for (let i = 0; i < this.waiters.length; i += 1) {
          const waiter = this.waiters[i];
          if (waiter.method === parsed.method) {
            this.waiters.splice(i, 1);
            clearTimeout(waiter.timeout);
            waiter.resolve(parsed);
            break;
          }
        }
      }
    }
  }
}

export class AppServerPool {
  private readonly map = new Map<string, AppServerProcess>();

  set(client: AppServerProcess): AppServerProcess {
    this.map.set(client.id, client);
    return client;
  }

  get(id: string): AppServerProcess | undefined {
    return this.map.get(id);
  }

  remove(id: string): void {
    const client = this.map.get(id);
    if (client) {
      client.stop();
      this.map.delete(id);
    }
  }

  stopAll(): void {
    for (const [, client] of this.map) {
      client.stop();
    }
    this.map.clear();
  }
}
