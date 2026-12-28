import type { BatchStatus, FlightBatchRoute, FlightMonthPrice } from '../model/types'

/**
 * 이보다 묵은 값은 봇이 쓰지 않는다 (설계서 12장). 수집 한 바퀴가 12일이라 멀쩡히
 * 돌아도 가장 묵은 달은 11일 전 값이다 — 45일이면 값이 묵은 게 아니라 배치가 멈춘 것이다.
 */
export const STALE_DAYS = 45

/** 배치가 하루를 건너뛰면 멈춘 것으로 본다 — 하루 한 번 도는 일이다. */
export const STALLED_HOURS = 30

const HOUR = 60 * 60 * 1000

/** 지난 시간(시). 값이 없으면 `null`. */
export function hoursSince(iso: string | null, now: number): number | null {
  if (!iso) return null
  const at = Date.parse(iso)
  return Number.isNaN(at) ? null : (now - at) / HOUR
}

/** 지난 날수. 화면에 "11일 전" 으로 쓴다. */
export function daysSince(iso: string | null, now: number): number | null {
  const hours = hoursSince(iso, now)
  return hours === null ? null : Math.floor(hours / 24)
}

/** 봇이 더는 쓰지 않는 값인가. */
export function isStale(price: FlightMonthPrice, now: number): boolean {
  const days = daysSince(price.fetchedAt, now)
  return days === null || days > STALE_DAYS
}

/**
 * 켜져 있는데 안 도는 노선. 한 번도 안 돈 것(`lastRunAt === null`)도 포함한다 —
 * 등록만 해 두고 배치에 안 들어간 경우라 똑같이 눈에 띄어야 한다.
 */
export function isStalled(route: FlightBatchRoute, now: number): boolean {
  if (!route.isActive) return false
  const hours = hoursSince(route.lastRunAt, now)
  return hours === null || hours > STALLED_HOURS
}

export interface BatchSummary {
  total: number
  active: number
  inactive: number
  /** 결과별 노선 수. `none` 은 한 번도 안 돈 것. */
  byStatus: Record<BatchStatus | 'none', number>
  /** 켜져 있는데 안 도는 노선 (우선순위 높은 것부터) */
  stalled: FlightBatchRoute[]
  /** 가장 최근에 돈 시각 */
  lastRunAt: string | null
}

/** 노선 목록 한 벌 → 요약. 화면은 이 결과만 그린다. */
export function summarizeRoutes(routes: FlightBatchRoute[], now: number): BatchSummary {
  const byStatus: Record<string, number> = { SUCCESS: 0, EMPTY: 0, FAILED: 0, none: 0 }
  let active = 0
  let lastRunAt: string | null = null

  for (const route of routes) {
    if (route.isActive) active += 1
    const key = route.lastStatus ?? 'none'
    byStatus[key] = (byStatus[key] ?? 0) + 1
    if (route.lastRunAt && (!lastRunAt || route.lastRunAt > lastRunAt)) lastRunAt = route.lastRunAt
  }

  const stalled = routes
    .filter((route) => isStalled(route, now))
    .sort((a, b) => b.priority - a.priority)

  return {
    total: routes.length,
    active,
    inactive: routes.length - active,
    byStatus: byStatus as BatchSummary['byStatus'],
    stalled,
    lastRunAt,
  }
}
