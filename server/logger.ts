function safeErrorCode(err: unknown): string {
  if (!err || typeof err !== "object") return "UNKNOWN";
  if ("code" in err && typeof err.code === "string" && /^[A-Z0-9_]{1,48}$/.test(err.code)) {
    return err.code;
  }
  if (err instanceof Error && /^[A-Za-z0-9_]{1,48}$/.test(err.name)) {
    return err.name;
  }
  return "UNKNOWN";
}

function writeLog(
  level: "info" | "warn" | "error",
  event: string,
  meta?: Record<string, string | number>
): void {
  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(meta || {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }
}

export function logInfo(event: string, meta?: Record<string, string | number>): void {
  writeLog("info", event, meta);
}

export function logWarn(event: string, err?: unknown, meta?: Record<string, string | number>): void {
  writeLog("warn", event, {
    ...(meta || {}),
    ...(err !== undefined ? { code: safeErrorCode(err) } : {}),
  });
}

export function logError(event: string, err?: unknown, meta?: Record<string, string | number>): void {
  writeLog("error", event, {
    ...(meta || {}),
    ...(err !== undefined ? { code: safeErrorCode(err) } : {}),
  });
}
