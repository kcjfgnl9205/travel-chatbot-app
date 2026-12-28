import { describe, expect, it } from 'vitest'

import { ApiError, toApiError } from './errors'

describe('toApiError', () => {
  it('keeps an ApiError as-is', () => {
    const original = new ApiError({ status: 404, messages: ['nope'] })
    expect(toApiError(original)).toBe(original)
  })

  it('reads a single message from the envelope', () => {
    const error = toApiError({ message: '권한이 없습니다.' }, 403)
    expect(error.status).toBe(403)
    expect(error.messages).toEqual(['권한이 없습니다.'])
    expect(error.message).toBe('권한이 없습니다.')
  })

  it('collects validation messages from an array', () => {
    const error = toApiError({ messages: ['이름은 필수입니다.', '이메일 형식이 아닙니다.'] }, 422)
    expect(error.messages).toHaveLength(2)
  })

  it('reads messages out of an errors array of objects', () => {
    const error = toApiError({ errors: [{ message: 'a' }, { message: 'b' }] }, 422)
    expect(error.messages).toEqual(['a', 'b'])
  })

  it('picks up a backend error code', () => {
    expect(toApiError({ code: 'USER_NOT_FOUND', message: 'x' }, 404).code).toBe('USER_NOT_FOUND')
  })

  it('falls back to a status message when the envelope carries none', () => {
    const error = toApiError({}, 500)
    expect(error.messages).toEqual(['Request failed with status 500'])
  })

  it('wraps a thrown Error (network failure, status unknown)', () => {
    const error = toApiError(new Error('Failed to fetch'))
    expect(error.status).toBe(0)
    expect(error.messages).toEqual(['Failed to fetch'])
  })
})
