import { EventBus } from "./event-bus.js";
import { AccountService } from "./account-service.js";
import { LimitProvider } from "./limit-provider.js";

const runConcurrently = async <T>(items: T[], concurrency: number, worker: (item: T) => Promise<void>): Promise<void> => {
  if (items.length === 0) return;
  const capped = Math.max(1, Math.min(concurrency, items.length));
  let cursor = 0;

  await Promise.all(
    Array.from({ length: capped }, async () => {
      while (true) {
        const index = cursor;
        cursor += 1;
        if (index >= items.length) {
          return;
        }
        await worker(items[index]);
      }
    })
  );
};

export class LimitScheduler {
  private timer: NodeJS.Timeout | null = null;
  private runningPromise: Promise<void> | null = null;

  constructor(
    private readonly accountService: AccountService,
    private readonly limitProvider: LimitProvider,
    private readonly eventBus: EventBus,
    private readonly intervalMs: number,
    private readonly concurrency: number
  ) {}

  start = (): void => {
    if (this.timer) {
      return;
    }

    this.timer = setInterval(() => {
      this.refreshAll().catch(() => undefined);
    }, this.intervalMs);
  };

  stop = (): void => {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  };

  refreshAll = async (): Promise<void> => {
    if (this.runningPromise) {
      return this.runningPromise;
    }

    this.runningPromise = this.refreshAllInternal().finally(() => {
      this.runningPromise = null;
    });

    return this.runningPromise;
  };

  private refreshAllInternal = async (): Promise<void> => {
    const accounts = await this.accountService.list();

    await runConcurrently(accounts, this.concurrency, async (account) => {
      try {
        const authJson = await this.accountService.getAuthJson(account.id);
        const limits = await this.limitProvider.readLimits(account.id, authJson);
        await this.accountService.updateLimits(account.id, limits);
        this.eventBus.publish({
          type: "limits.updated",
          accountId: account.id,
          at: new Date().toISOString(),
          payload: {
            source: limits.source,
            stale: limits.stale
          }
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await this.accountService.updateLimits(account.id, {
          primary: account.limits?.primary ?? null,
          secondary: account.limits?.secondary ?? null,
          fetchedAt: new Date().toISOString(),
          source: account.limits?.source ?? "fallback",
          stale: true,
          error: message
        });
        this.eventBus.publish({
          type: "limits.failed",
          accountId: account.id,
          at: new Date().toISOString(),
          payload: {
            error: message
          }
        });
      }
    });
  };
}
