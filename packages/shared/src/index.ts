import { z } from "zod";

export const authSourceSchema = z.enum(["oauth", "import"]);

export const limitSourceSchema = z.enum(["official", "fallback"]);

export const switchModeSchema = z.enum(["hot", "soft-restart"]);

export const limitWindowSchema = z.object({
  usedPercent: z.number().min(0).max(100),
  windowDurationMins: z.number().int().positive().nullable(),
  resetsAt: z.number().int().nullable()
});

export const accountLimitsSchema = z.object({
  primary: limitWindowSchema.nullable(),
  secondary: limitWindowSchema.nullable(),
  fetchedAt: z.string().datetime(),
  source: limitSourceSchema,
  stale: z.boolean(),
  error: z.string().nullable().optional()
});

export const accountRecordSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  email: z.string().email().nullable().optional(),
  planType: z.string().nullable().optional(),
  createdAt: z.string().datetime(),
  lastActivatedAt: z.string().datetime().nullable().optional(),
  source: authSourceSchema,
  isActive: z.boolean(),
  lastThreadId: z.string().uuid().nullable().optional(),
  continueUrl: z.string().nullable().optional(),
  limits: accountLimitsSchema.nullable().optional()
});

export const authSnapshotSchema = z.object({
  encryptedBlob: z.string(),
  version: z.number().int().positive(),
  createdAt: z.string().datetime()
});

export const switchResultSchema = z.object({
  mode: switchModeSchema,
  verified: z.boolean(),
  notes: z.array(z.string())
});

export const runtimeStatusSchema = z.object({
  codexRunning: z.boolean(),
  processCount: z.number().int().nonnegative(),
  canHotSwitch: z.boolean(),
  platform: z.enum(["win32", "darwin", "linux", "unknown"]),
  codexBinaryAvailable: z.boolean(),
  codexBinaryPath: z.string().nullable(),
  codexBinarySource: z.string(),
  codexBinaryChecked: z.array(z.string())
});

export const loginStartBodySchema = z.object({
  name: z.string().min(1).max(80)
});

export const loginCompleteBodySchema = z.object({
  loginId: z.string().min(1)
});

export const importAuthBodySchema = z.object({
  name: z.string().min(1).max(80),
  authJson: z.string().min(2)
});

export const activateAccountBodySchema = z.object({
  forceFallback: z.boolean().optional()
});

export const threadUpdateBodySchema = z.object({
  threadId: z.string().uuid().nullable()
});

export const eventTypeSchema = z.enum([
  "switch.started",
  "switch.hot_success",
  "switch.fallback_required",
  "switch.completed",
  "switch.failed",
  "limits.updated",
  "limits.failed"
]);

export const eventMessageSchema = z.object({
  type: eventTypeSchema,
  accountId: z.string().uuid().optional(),
  at: z.string().datetime(),
  payload: z.record(z.any()).optional()
});

export type AuthSource = z.infer<typeof authSourceSchema>;
export type LimitSource = z.infer<typeof limitSourceSchema>;
export type SwitchMode = z.infer<typeof switchModeSchema>;
export type LimitWindow = z.infer<typeof limitWindowSchema>;
export type AccountLimits = z.infer<typeof accountLimitsSchema>;
export type AccountRecord = z.infer<typeof accountRecordSchema>;
export type AuthSnapshot = z.infer<typeof authSnapshotSchema>;
export type SwitchResult = z.infer<typeof switchResultSchema>;
export type RuntimeStatus = z.infer<typeof runtimeStatusSchema>;
export type LoginStartBody = z.infer<typeof loginStartBodySchema>;
export type LoginCompleteBody = z.infer<typeof loginCompleteBodySchema>;
export type ImportAuthBody = z.infer<typeof importAuthBodySchema>;
export type ActivateAccountBody = z.infer<typeof activateAccountBodySchema>;
export type ThreadUpdateBody = z.infer<typeof threadUpdateBodySchema>;
export type EventMessage = z.infer<typeof eventMessageSchema>;

export const apiErrorSchema = z.object({
  error: z.string(),
  detail: z.string().optional()
});

export type ApiError = z.infer<typeof apiErrorSchema>;
