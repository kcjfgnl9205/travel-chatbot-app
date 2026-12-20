import type { components, paths } from '@/shared/api'

type Schemas = components['schemas']

export type Attraction = Schemas['AttractionDto']
export type AttractionSource = Attraction['source']
export type AttractionCity = Schemas['AttractionCityDto']
export type AttractionCountry = Schemas['AttractionCountryDto']
export type AttractionOrder = Schemas['AttractionOrderDto']
export type AttractionOrderItem = Schemas['AttractionOrderItemDto']
export type AttractionPeriodItem = Schemas['AttractionPeriodItemDto']
export type AttractionDaily = Schemas['AttractionDailyDto']
export type Pagination = Schemas['PaginationDto']

type GetQuery<P extends keyof paths> = paths[P] extends {
  get: { parameters: { query?: infer Q } }
}
  ? NonNullable<Q>
  : never

/** 관리 탭 목록 — country·cityId·q 필터, page(1부터)/pageSize */
export type AttractionsQuery = GetQuery<'/api/v1/admin/attractions'>
export type AttractionCitiesQuery = GetQuery<'/api/v1/admin/attractions/cities'>
/** 많이 눌린 곳 — 기간(서울 날짜, 양끝 포함)·country·cityId */
export type AttractionStatsQuery = GetQuery<'/api/v1/admin/attractions/stats'>
export type AttractionDailyQuery = GetQuery<'/api/v1/admin/attractions/{id}/daily'>

/** `GET /countries` 가 나라를 모르는 도시 묶음(code: null)에 쓰라는 값 */
export const UNKNOWN_COUNTRY = 'none'
