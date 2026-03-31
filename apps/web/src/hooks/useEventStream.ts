import { useEffect, useState } from "react";
import type { EventMessage } from "@codex-switcher/shared";

export const useEventStream = () => {
  const [events, setEvents] = useState<EventMessage[]>([]);

  useEffect(() => {
    const source = new EventSource("/api/events/sse");

    source.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as EventMessage;
        setEvents((prev) => [payload, ...prev].slice(0, 30));
      } catch {
        // ignore malformed event chunks
      }
    };

    return () => {
      source.close();
    };
  }, []);

  return events;
};
