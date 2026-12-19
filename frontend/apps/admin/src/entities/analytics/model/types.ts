import type { components, paths } from '@/shared/api'

type Schemas = components['schemas']

export type Overview = Schemas['OverviewDto']
export type DailyRow = Schemas['DailyRowDto']
export type Message = Schemas['MessageDto']
export type MessageDetail = Schemas['MessageDetailDto']
export type MessageRecommendation = Schemas['MessageRecommendationDto']
export type MessageItem = Schemas['MessageItemDto']
export type TopItem = Schemas['TopItemDto']
export type TopPlace = Schemas['TopPlaceDto']
export type TopUtterance = Schemas['TopUtteranceDto']
export type TopUser = Schemas['TopUserDto']
export type Position = Schemas['PositionDto']

export type MessageOutcome = Message['outcome']
export type MessageDomain = Message['domain']

/** 통계 API 가 공통으로 받는 기간(서울 날짜, 양끝 포함). 비우면 서버 기본값(최근 7일). */
export interface PeriodQuery {
  from?: string
  to?: string
}

type GetQuery<P extends keyof paths> = paths[P] extends {
  get: { parameters: { query?: infer Q } }
}
  ? NonNullable<Q>
  : never

export type MessagesQuery = GetQuery<'/api/v1/admin/analytics/messages'>
export type TopItemsQuery = GetQuery<'/api/v1/admin/analytics/top/items'>
export type TopPlacesQuery = GetQuery<'/api/v1/admin/analytics/top/places'>
export type TopUtterancesQuery = GetQuery<'/api/v1/admin/analytics/top/utterances'>
export type TopUsersQuery = GetQuery<'/api/v1/admin/analytics/top/users'>
export type PositionsQuery = GetQuery<'/api/v1/admin/analytics/positions'>
