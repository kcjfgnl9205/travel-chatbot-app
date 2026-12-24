import type { components } from '@/shared/api'

type Schemas = components['schemas']

/** 하루 한 번 예상가를 받아 두는 노선. 우선순위가 클수록 먼저 돈다 (설계서 12장). */
export type FlightBatchRoute = Schemas['V2FlightBatchRouteDto']

/**
 * 노선 × 달 최저가. 이력이 아니라 **상태**다 — 같은 칸이 오면 덮어쓴다.
 * 카드에 나가는 값이 이것이고, 날짜별 표(`v2_flight_prices`)는 아직 쓰지 않는다.
 */
export type FlightMonthPrice = Schemas['V2FlightMonthPriceDto']

/** 배치 결과. `null` 은 한 번도 안 돈 노선이다. */
export type BatchStatus = NonNullable<FlightBatchRoute['lastStatus']>

export const BATCH_STATUS_LABELS: Record<string, string> = {
  SUCCESS: '받음',
  EMPTY: '값 없음',
  FAILED: '실패',
}
