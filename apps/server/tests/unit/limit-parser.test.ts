import { describe, expect, it } from "vitest";

import { parseFallbackRateLimits, parseOfficialRateLimits } from "../../src/services/limit-provider.js";

describe("limit parsing", () => {
  it("parses official response windows", () => {
    const parsed = parseOfficialRateLimits({
      rateLimits: {
        primary: { usedPercent: 20, windowDurationMins: 300, resetsAt: 123456 },
        secondary: { usedPercent: 40, windowDurationMins: 10080, resetsAt: 123999 }
      }
    });

    expect(parsed.primary?.usedPercent).toBe(20);
    expect(parsed.secondary?.windowDurationMins).toBe(10080);
    expect(parsed.source).toBe("official");
  });

  it("parses fallback response windows", () => {
    const parsed = parseFallbackRateLimits({
      rate_limit: {
        primary_window: {
          used_percent: 10,
          limit_window_seconds: 18000,
          reset_at: 111
        },
        secondary_window: {
          used_percent: 60,
          limit_window_seconds: 604800,
          reset_at: 222
        }
      }
    });

    expect(parsed.primary?.windowDurationMins).toBe(300);
    expect(parsed.secondary?.windowDurationMins).toBe(10080);
    expect(parsed.source).toBe("fallback");
  });
});
