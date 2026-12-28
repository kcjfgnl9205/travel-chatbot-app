import { describe, expect, it } from 'vitest'

import { daysSince, isStale, isStalled, summarizeRoutes, type FlightBatchRoute } from '..'

const NOW = Date.parse('2026-12-24T00:00:00Z')
const hoursAgo = (h: number) => new Date(NOW - h * 3600_000).toISOString()

const route = (over: Partial<FlightBatchRoute> = {}): FlightBatchRoute => ({
  id: 1,
  originCity: 'SEL',
  originName: '서울',
  destCity: 'OSA',
  destName: '오사카',
  monthsAhead: 3,
  priority: 0,
  isActive: true,
  lastRunAt: hoursAgo(2),
  lastStatus: 'SUCCESS',
  ...over,
})

describe('daysSince', () => {
  it('값이 없으면 null 이다', () => {
    expect(daysSince(null, NOW)).toBeNull()
  })

  it('지난 날수를 내림한다', () => {
    expect(daysSince(hoursAgo(47), NOW)).toBe(1)
  })
})

describe('isStale', () => {
  const price = (fetchedAt: string) => ({ fetchedAt }) as Parameters<typeof isStale>[0]

  // 수집 한 바퀴가 12일이라 11일 전 값은 멀쩡히 도는 중이다.
  it('한 바퀴 안의 값은 멀쩡하다', () => {
    expect(isStale(price(hoursAgo(11 * 24)), NOW)).toBe(false)
  })

  it('45일을 넘으면 봇이 안 쓴다', () => {
    expect(isStale(price(hoursAgo(46 * 24)), NOW)).toBe(true)
  })
})

describe('isStalled', () => {
  it('꺼 둔 노선은 안 돌아도 문제가 아니다', () => {
    expect(isStalled(route({ isActive: false, lastRunAt: null }), NOW)).toBe(false)
  })

  // 등록만 해 두고 배치에 안 들어간 노선도 똑같이 눈에 띄어야 한다.
  it('한 번도 안 돈 노선은 멈춘 것으로 본다', () => {
    expect(isStalled(route({ lastRunAt: null }), NOW)).toBe(true)
  })

  it('하루 안에 돌았으면 멀쩡하다', () => {
    expect(isStalled(route({ lastRunAt: hoursAgo(25) }), NOW)).toBe(false)
  })

  it('30시간을 넘기면 멈춘 것이다', () => {
    expect(isStalled(route({ lastRunAt: hoursAgo(31) }), NOW)).toBe(true)
  })
})

describe('summarizeRoutes', () => {
  const routes = [
    route({ id: 1, lastStatus: 'SUCCESS', lastRunAt: hoursAgo(2) }),
    route({ id: 2, lastStatus: 'FAILED', lastRunAt: hoursAgo(40), priority: 5 }),
    route({ id: 3, lastStatus: null, lastRunAt: null, priority: 9 }),
    route({ id: 4, isActive: false, lastStatus: 'EMPTY', lastRunAt: hoursAgo(500) }),
  ]

  it('켜진 것과 꺼진 것을 센다', () => {
    const summary = summarizeRoutes(routes, NOW)
    expect(summary).toMatchObject({ total: 4, active: 3, inactive: 1 })
  })

  it('한 번도 안 돈 노선은 none 으로 센다', () => {
    expect(summarizeRoutes(routes, NOW).byStatus).toEqual({
      SUCCESS: 1,
      EMPTY: 1,
      FAILED: 1,
      none: 1,
    })
  })

  it('멈춘 노선을 우선순위 높은 것부터 준다', () => {
    expect(summarizeRoutes(routes, NOW).stalled.map((r) => r.id)).toEqual([3, 2])
  })

  it('가장 최근에 돈 시각을 고른다', () => {
    expect(summarizeRoutes(routes, NOW).lastRunAt).toBe(hoursAgo(2))
  })

  it('빈 목록도 센다', () => {
    expect(summarizeRoutes([], NOW)).toMatchObject({ total: 0, active: 0, lastRunAt: null })
  })
})
