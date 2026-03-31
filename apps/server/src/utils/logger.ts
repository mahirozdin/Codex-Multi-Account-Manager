const SECRET_PATTERNS = [
  /(?:Bearer\s+)[A-Za-z0-9._-]+/gi,
  /"access_token"\s*:\s*"[^"]+"/gi,
  /"refresh_token"\s*:\s*"[^"]+"/gi,
  /"id_token"\s*:\s*"[^"]+"/gi,
  /"OPENAI_API_KEY"\s*:\s*"[^"]+"/gi,
  /sk-[A-Za-z0-9_-]+/gi
];

export const redact = (input: string): string => {
  return SECRET_PATTERNS.reduce((acc, pattern) => acc.replace(pattern, "[REDACTED]"), input);
};

export const logInfo = (message: string, detail?: unknown): void => {
  if (detail === undefined) {
    console.log(message);
    return;
  }

  const payload = typeof detail === "string" ? detail : JSON.stringify(detail);
  console.log(`${message} ${redact(payload)}`);
};

export const logError = (message: string, error: unknown): void => {
  const payload = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  console.error(`${message} ${redact(payload)}`);
};
