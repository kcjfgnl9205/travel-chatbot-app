import type { components } from '@/shared/api'

export type Attraction = components['schemas']['AttractionDto']
export type AttractionStatsItem = components['schemas']['AttractionStatsItemDto']
export type AttractionSource = Attraction['source']

export interface AttractionsQuery {
  /** 도시 이름·별칭·슬러그. 비어 있으면 요청하지 않는다(서버가 필수로 받는다). */
  city: string
  /** `ai` 면 모델이 채운 초안만 — 검수용 */
  source?: AttractionSource
}

export interface AttractionStatsQuery {
  /** 비우면 전체 도시 */
  city?: string
  limit?: string
}
