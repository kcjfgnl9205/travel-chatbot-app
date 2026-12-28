import { describe, expect, it } from 'vitest'

import { cityLabel } from './cityLabel'

describe('cityLabel', () => {
  it('이름이 있으면 "이름 (코드)", 없으면 코드, 코드도 없으면 가로줄', () => {
    expect(cityLabel('서울', 'SEL')).toBe('서울 (SEL)')
    expect(cityLabel(null, 'OSA')).toBe('OSA')
    expect(cityLabel(null, null)).toBe('—')
  })
})
