import type { components, paths } from '@/shared/api'

type Schemas = components['schemas']

/** 추천 대상 한 곳. 호텔·맛집·카페·관광지·바다가 모두 같은 표에 있다 (설계서 1장). */
export type Place = Schemas['V2PlaceDto']

/** 장소 하나와 딸린 것 전부 — 영업시간·태그·시설·종류별 상세·예약 링크·임베딩. */
export type PlaceDetail = Schemas['V2PlaceDetailDto']

export type PlaceHour = Schemas['V2PlaceHourDto']
export type PlaceTag = Schemas['V2PlaceTagDto']
export type PlaceFacility = Schemas['V2PlaceFacilityDto']
export type PlaceLink = Schemas['V2PlaceLinkDto']
export type StayDetail = Schemas['V2StayDetailDto']
export type AttractionDetail = Schemas['V2AttractionDetailDto']
export type PlaceEmbedding = Schemas['V2PlaceEmbeddingDto']

export type PlacesQuery = NonNullable<paths['/api/v2/admin/places']['get']['parameters']['query']>

export const VERIFY_STATUSES = ['VERIFIED', 'AUTO', 'REJECTED'] as const
export const STAY_TYPES = ['HOTEL', 'RESORT', 'PENSION', 'GUESTHOUSE', 'HANOK'] as const
export const ATTRACTION_TYPES = [
  'NATURE',
  'HISTORY',
  'MUSEUM',
  'THEMEPARK',
  'VIEWPOINT',
  'ETC',
] as const
export const FACILITY_STATUSES = ['YES', 'NO', 'UNKNOWN'] as const
