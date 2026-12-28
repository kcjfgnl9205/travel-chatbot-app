import { describe, expect, it } from 'vitest'

import { recentRange, seoulToday, shiftDays } from './period'

describe('seoulToday', () => {
  it('uses the Seoul date even when UTC is still on the previous day', () => {
    // UTC 12/18 16:00 = 서울 12/19 01:00
    expect(seoulToday(new Date('2026-12-18T16:00:00Z'))).toBe('2026-12-19')
  })
})

describe('shiftDays', () => {
  it('moves across month and year boundaries', () => {
    expect(shiftDays('2026-01-01', -1)).toBe('2025-12-31')
    expect(shiftDays('2026-02-28', 1)).toBe('2026-03-01')
  })
})

describe('recentRange', () => {
  it('includes today in the window', () => {
    expect(recentRange(7, '2026-12-19')).toEqual({ from: '2026-12-13', to: '2026-12-19' })
    expect(recentRange(1, '2026-12-19')).toEqual({ from: '2026-12-19', to: '2026-12-19' })
  })
})
