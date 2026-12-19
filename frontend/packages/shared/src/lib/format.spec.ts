import { describe, expect, it } from 'vitest'

import { formatDateTime, formatNumber, formatPercent } from './format'

describe('formatNumber', () => {
  it('천 단위 구분 기호를 넣는다', () => {
    expect(formatNumber(1234567)).toBe('1,234,567')
  })

  it('값이 없으면 대시를 돌려준다', () => {
    expect(formatNumber(null)).toBe('—')
    expect(formatNumber(undefined)).toBe('—')
    expect(formatNumber(Number.NaN)).toBe('—')
  })
})

describe('formatPercent', () => {
  it('이미 백분율인 값을 소수 한 자리로 보여 준다', () => {
    expect(formatPercent(12.345)).toBe('12.3%')
    expect(formatPercent(0)).toBe('0.0%')
  })

  it('값이 없으면 대시를 돌려준다', () => {
    expect(formatPercent(null)).toBe('—')
  })
})

describe('formatDateTime', () => {
  it('서울 시간으로 바꿔 보여 준다', () => {
    // UTC 자정 = 서울 오전 9시
    expect(formatDateTime('2026-12-19T00:00:00Z')).toContain('09:00')
  })

  it('비었거나 잘못된 값이면 대시를 돌려준다', () => {
    expect(formatDateTime(null)).toBe('—')
    expect(formatDateTime('not-a-date')).toBe('—')
  })
})
