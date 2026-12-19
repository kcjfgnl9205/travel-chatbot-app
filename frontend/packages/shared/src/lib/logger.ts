/**
 * Shared logger — the single place every app routes diagnostics through.
 *
 * The point is not to wrap `console`; it is to keep *where logs go* out of call
 * sites. Modules log against this API, and the app decides at startup how loud
 * it is and where the records land (`app/providers`) — the same split the API
 * interceptor uses, so this module stays free of any app/env/bundler import and
 * works unchanged in every app and in tests.
 *
 * ```ts
 * // module scope — created once, configuration applied later still applies
 * const log = createLogger('api.auth')
 *
 * log.debug('refreshing token', { attempt })
 * log.error('refresh failed', error)
 * ```
 */

/** Levels a record can be emitted at, quietest first. */
export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const

export type LogLevel = (typeof LOG_LEVELS)[number]

/** A threshold to compare against. `silent` mutes everything, including errors. */
export type LogThreshold = LogLevel | 'silent'

const WEIGHT: Record<LogThreshold, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: Number.POSITIVE_INFINITY,
}

export interface LogRecord {
  level: LogLevel
  /** Dot-joined scope of the emitting logger (`''` for the root logger). */
  scope: string
  message: string
  /** Whatever was passed after the message — context objects, errors, ids. */
  args: unknown[]
  timestamp: Date
}

/** Where records go. Swap it to ship logs to a collector instead of the console. */
export type LogSink = (record: LogRecord) => void

export interface Logger {
  /** Dot-joined scope of this logger (`''` for the root logger). */
  readonly scope: string
  debug(message: string, ...args: unknown[]): void
  info(message: string, ...args: unknown[]): void
  warn(message: string, ...args: unknown[]): void
  error(message: string, ...args: unknown[]): void
  /** A narrower logger. Scopes nest with a dot: `api` → `api.auth`. */
  child(scope: string): Logger
}

const CONSOLE_METHOD: Record<LogLevel, 'debug' | 'info' | 'warn' | 'error'> = {
  debug: 'debug',
  info: 'info',
  warn: 'warn',
  error: 'error',
}

/** Default sink: the browser console, with the scope as a `[prefix]`. */
export const consoleSink: LogSink = ({ level, scope, message, args }) => {
  const line = scope ? `[${scope}] ${message}` : message
  console[CONSOLE_METHOD[level]](line, ...args)
}

/**
 * Quiet by default: an app that never calls `configureLogger` still gets its
 * warnings and errors, but none of the debug chatter.
 */
const DEFAULT_THRESHOLD: LogThreshold = 'warn'

let threshold: LogThreshold = DEFAULT_THRESHOLD
let sink: LogSink = consoleSink

export interface LoggerOptions {
  /** Records below this level are dropped. */
  level?: LogThreshold
  /** Where surviving records go. Defaults to {@link consoleSink}. */
  sink?: LogSink
}

/**
 * Set the level and/or sink for every logger, including ones already created.
 * Call it once from `app/providers` — e.g. verbose in dev, warnings-only in prod.
 */
export function configureLogger(options: LoggerOptions): void {
  if (options.level !== undefined) threshold = options.level
  if (options.sink !== undefined) sink = options.sink
}

/** Restore the defaults. Mainly for tests and teardown. */
export function resetLogger(): void {
  threshold = DEFAULT_THRESHOLD
  sink = consoleSink
}

/** The current threshold — handy for guarding an expensive payload build. */
export function getLogLevel(): LogThreshold {
  return threshold
}

// Read module state at call time (not at logger creation) so a logger built at
// import time still honours a `configureLogger` that runs later during startup.
function emit(scope: string, level: LogLevel, message: string, args: unknown[]): void {
  if (WEIGHT[level] < WEIGHT[threshold]) return

  try {
    sink({ level, scope, message, args, timestamp: new Date() })
  } catch {
    // A sink that throws — a collector that is down, a payload that will not
    // serialise — must never take the caller down with it. Drop the record.
  }
}

/**
 * Create a scoped logger. Prefer a scope over the bare {@link logger} so output
 * says where it came from.
 */
export function createLogger(scope = ''): Logger {
  return {
    scope,
    debug: (message, ...args) => emit(scope, 'debug', message, args),
    info: (message, ...args) => emit(scope, 'info', message, args),
    warn: (message, ...args) => emit(scope, 'warn', message, args),
    error: (message, ...args) => emit(scope, 'error', message, args),
    child: (name) => createLogger(scope && name ? `${scope}.${name}` : name || scope),
  }
}

/** Unscoped root logger. Fine for one-offs; prefer `createLogger('…')` in modules. */
export const logger: Logger = createLogger()
