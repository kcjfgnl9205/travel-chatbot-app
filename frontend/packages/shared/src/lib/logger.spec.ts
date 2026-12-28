import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  configureLogger,
  createLogger,
  getLogLevel,
  logger,
  resetLogger,
  type LogRecord,
} from './logger'

/** Collect records through a stub sink instead of asserting on the console. */
function captureRecords(): { records: LogRecord[]; sink: (record: LogRecord) => void } {
  const records: LogRecord[] = []
  return { records, sink: (record) => void records.push(record) }
}

describe('logger', () => {
  afterEach(() => {
    resetLogger()
    vi.restoreAllMocks()
  })

  it('drops records below the threshold and keeps the rest', () => {
    const { records, sink } = captureRecords()
    configureLogger({ level: 'warn', sink })

    const log = createLogger('api')
    log.debug('noisy')
    log.info('also noisy')
    log.warn('heads up')
    log.error('broken')

    expect(records.map((r) => r.level)).toEqual(['warn', 'error'])
  })

  it('defaults to warn so an unconfigured app still sees problems', () => {
    expect(getLogLevel()).toBe('warn')
  })

  it('silences everything, errors included', () => {
    const { records, sink } = captureRecords()
    configureLogger({ level: 'silent', sink })

    createLogger('api').error('broken')

    expect(records).toHaveLength(0)
  })

  it('passes the scope, message and extra args to the sink', () => {
    const { records, sink } = captureRecords()
    configureLogger({ level: 'debug', sink })

    const error = new Error('nope')
    createLogger('api').error('refresh failed', error, { attempt: 2 })

    expect(records).toHaveLength(1)
    const [record] = records
    expect(record).toMatchObject({
      level: 'error',
      scope: 'api',
      message: 'refresh failed',
      args: [error, { attempt: 2 }],
    })
    expect(record?.timestamp).toBeInstanceOf(Date)
  })

  it('nests child scopes with a dot', () => {
    const { records, sink } = captureRecords()
    configureLogger({ level: 'debug', sink })

    const auth = createLogger('api').child('auth')
    auth.debug('hello')

    expect(auth.scope).toBe('api.auth')
    expect(records[0]?.scope).toBe('api.auth')
  })

  it('keeps the parent scope when a child is created without a name', () => {
    expect(createLogger('api').child('').scope).toBe('api')
    expect(createLogger().child('api').scope).toBe('api')
  })

  it('applies configuration to loggers that already exist', () => {
    // The realistic case: modules build their logger at import time, the app
    // configures logging later during startup.
    const log = createLogger('early')
    const { records, sink } = captureRecords()

    configureLogger({ level: 'debug', sink })
    log.debug('still routed')

    expect(records).toHaveLength(1)
  })

  it('leaves the root logger unscoped', () => {
    const { records, sink } = captureRecords()
    configureLogger({ level: 'debug', sink })

    logger.info('bare')

    expect(records[0]?.scope).toBe('')
  })

  it('swallows a throwing sink so logging cannot break the caller', () => {
    configureLogger({
      level: 'debug',
      sink: () => {
        throw new Error('collector is down')
      },
    })

    expect(() => createLogger('api').error('broken')).not.toThrow()
  })

  it('writes to the matching console method by default, prefixed with the scope', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    configureLogger({ level: 'debug' })

    createLogger('api').warn('heads up', { id: 1 })

    expect(warn).toHaveBeenCalledWith('[api] heads up', { id: 1 })
  })

  it('restores the defaults on reset', () => {
    const { records, sink } = captureRecords()
    configureLogger({ level: 'debug', sink })

    resetLogger()
    createLogger('api').debug('dropped')

    expect(getLogLevel()).toBe('warn')
    expect(records).toHaveLength(0)
  })
})
