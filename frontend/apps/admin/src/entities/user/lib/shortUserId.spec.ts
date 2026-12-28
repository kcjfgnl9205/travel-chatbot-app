import { describe, expect, it } from 'vitest'

import { shortUserId } from './shortUserId'

describe('shortUserId', () => {
  it('긴 id 는 앞 8글자 + … 로 줄인다', () => {
    expect(shortUserId('3f2a9c1e-8b7d-4e6f-9a01-2c3d4e5f6a7b')).toBe('3f2a9c1e…')
  })

  it('8글자 이하는 그대로 둔다', () => {
    expect(shortUserId('3f2a9c1e')).toBe('3f2a9c1e')
  })
})
