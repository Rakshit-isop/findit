// Minimal structured logging. In production this can be swapped for a remote
// error service (Sentry, etc.) without touching the rest of the codebase.

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

function write(level: LogLevel, message: string, meta?: unknown) {
  const line = `[${new Date().toISOString()}] [${level.toUpperCase()}] ${message}`
  const payload = meta === undefined ? '' : ` ${safeStringify(meta)}`
  if (level === 'error') {
    console.error(line + payload)
  } else if (level === 'warn') {
    console.warn(line + payload)
  } else {
    console.log(line + payload)
  }
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

export function logError(context: string, error: unknown, meta?: Record<string, unknown>) {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
  write('error', `${context} — ${message}`, {
    ...(meta ?? {}),
    stack: error instanceof Error ? error.stack : undefined,
  })
}

export function logWarn(context: string, message: string, meta?: Record<string, unknown>) {
  write('warn', `${context} — ${message}`, meta)
}

export function logInfo(context: string, message: string, meta?: Record<string, unknown>) {
  write('info', `${context} — ${message}`, meta)
}

export const logger = {
  error: logError,
  warn: logWarn,
  info: logInfo,
}