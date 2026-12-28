import { describe, expect, it } from 'vitest'

import { ApiError } from '@/shared/api'

import { shouldRetry } from './queryClient'

const apiError = (status: number) => new ApiError({ status, messages: [] })

describe('shouldRetry', () => {
  it.each([400, 401, 403, 404])('%s 는 다시 부르지 않는다', (status) => {
    expect(shouldRetry(0, apiError(status))).toBe(false)
  })

  it('네트워크·5xx 는 한 번만 더 부른다', () => {
    expect(shouldRetry(0, apiError(503))).toBe(true)
    expect(shouldRetry(1, apiError(503))).toBe(false)
    expect(shouldRetry(0, new TypeError('Failed to fetch'))).toBe(true)
    expect(shouldRetry(1, new TypeError('Failed to fetch'))).toBe(false)
  })
})
