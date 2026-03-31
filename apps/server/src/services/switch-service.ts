import type { EventMessage, SwitchResult } from "@codex-switcher/shared";

import { AppServerProcess } from "../providers/app-server-client.js";
import { AccountService } from "./account-service.js";
import { EventBus } from "./event-bus.js";
import { RuntimeService } from "./runtime-service.js";

export class SwitchService {
  constructor(
    private readonly accountService: AccountService,
    private readonly runtimeService: RuntimeService,
    private readonly eventBus: EventBus,
    private readonly codexHome: string,
    private readonly codexCommand: string | null
  ) {}

  activate = async (accountId: string, options?: { forceFallback?: boolean }): Promise<SwitchResult> => {
    this.emit({ type: "switch.started", accountId, payload: { forceFallback: options?.forceFallback ?? false } });

    const authJson = await this.accountService.getAuthJson(accountId);
    await this.runtimeService.writeActiveAuthJson(authJson);

    const hotVerified = await this.verifyHotSwitch();
    if (hotVerified) {
      await this.accountService.setActive(accountId);
      this.emit({ type: "switch.hot_success", accountId });
      const result: SwitchResult = {
        mode: "hot",
        verified: true,
        notes: ["Active auth.json replaced and verified through app-server probe"]
      };
      this.emit({ type: "switch.completed", accountId, payload: result });
      return result;
    }

    this.emit({ type: "switch.fallback_required", accountId, payload: { reason: "Hot verification failed" } });

    if (options?.forceFallback) {
      const restart = await this.runtimeService.restartSoft();
      if (!restart.ok) {
        this.emit({ type: "switch.failed", accountId, payload: { reason: restart.message } });
        return {
          mode: "soft-restart",
          verified: false,
          notes: [restart.message]
        };
      }

      await this.accountService.setActive(accountId);
      const result: SwitchResult = {
        mode: "soft-restart",
        verified: true,
        notes: [restart.message]
      };
      this.emit({ type: "switch.completed", accountId, payload: result });
      return result;
    }

    return {
      mode: "hot",
      verified: false,
      notes: ["Hot switch applied but not verified. Trigger /api/runtime/restart-soft for fallback."]
    };
  };

  private verifyHotSwitch = async (): Promise<boolean> => {
    try {
      const client = await AppServerProcess.create({
        codexHome: this.codexHome,
        clientName: "codex-switcher-hot-verify",
        timeoutMs: 10_000,
        codexCommand: this.codexCommand
      });

      try {
        await client.call("account/rateLimits/read", {}, 10_000);
        return true;
      } finally {
        client.stop();
      }
    } catch {
      return this.runtimeService.verifyAuthFileReadable();
    }
  };

  private emit = (input: {
    type: EventMessage["type"];
    accountId?: string;
    payload?: Record<string, unknown>;
  }): void => {
    this.eventBus.publish({
      type: input.type,
      accountId: input.accountId,
      at: new Date().toISOString(),
      payload: input.payload
    });
  };
}
