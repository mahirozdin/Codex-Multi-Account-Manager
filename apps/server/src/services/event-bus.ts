import { EventEmitter } from "node:events";

import type { EventMessage } from "@codex-switcher/shared";

export class EventBus {
  private readonly emitter = new EventEmitter();

  publish(message: EventMessage): void {
    this.emitter.emit("event", message);
  }

  subscribe(listener: (message: EventMessage) => void): () => void {
    this.emitter.on("event", listener);
    return () => this.emitter.off("event", listener);
  }
}
