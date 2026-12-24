import { AppRoute, AppRouteName } from '@/shared/config/routes'

import { CATEGORIES, FACILITIES, REGIONS, TAGS, TAG_TYPES } from './basics'
import { CHAT_MESSAGES, CHAT_SESSIONS, COURSES, COURSE_ITEMS } from './chats'
import {
  FLIGHT_AIRPORTS,
  FLIGHT_BATCH_ROUTES,
  FLIGHT_CITIES,
  FLIGHT_MONTH_PRICES,
  FLIGHT_PRICES,
} from './flights'
import { PLACE_LINKS, ROOM_TYPES } from './places'
import { AFFILIATE_LINKS, FLIGHT_SEARCHES, OUTBOUND_LINKS, PLACE_FILL_LOGS } from './tracking'

import type { V2ResourceConfig, V2ResourceGroup, V2ResourceKey } from '../types'

export { REGION_LEVELS, REGION_LEVEL_LABELS } from './basics'

/** 화면이 쓰는 설정 전부. 서버에 표가 늘면 여기에 한 벌 더한다. */
export const V2_RESOURCES: Record<V2ResourceKey, V2ResourceConfig> = {
  regions: REGIONS,
  categories: CATEGORIES,
  'tag-types': TAG_TYPES,
  tags: TAGS,
  facilities: FACILITIES,
  'place-links': PLACE_LINKS,
  'room-types': ROOM_TYPES,
  'flight-cities': FLIGHT_CITIES,
  'flight-airports': FLIGHT_AIRPORTS,
  'flight-batch-routes': FLIGHT_BATCH_ROUTES,
  'flight-prices': FLIGHT_PRICES,
  'flight-month-prices': FLIGHT_MONTH_PRICES,
  'flight-searches': FLIGHT_SEARCHES,
  'outbound-links': OUTBOUND_LINKS,
  'affiliate-links': AFFILIATE_LINKS,
  'place-fill-logs': PLACE_FILL_LOGS,
  'chat-sessions': CHAT_SESSIONS,
  'chat-messages': CHAT_MESSAGES,
  courses: COURSES,
  'course-items': COURSE_ITEMS,
}

/**
 * 사이드바와 라우트 차례. 사람이 채우는 것(기준 목록 → 장소 → 항공권)이 먼저고,
 * 봇이 남긴 기록이 뒤다.
 */
export const V2_RESOURCE_ORDER: V2ResourceKey[] = [
  'regions',
  'categories',
  'tag-types',
  'tags',
  'facilities',
  'place-links',
  'room-types',
  'flight-cities',
  'flight-airports',
  'flight-batch-routes',
  'flight-month-prices',
  'flight-prices',
  'chat-sessions',
  'chat-messages',
  'courses',
  'course-items',
  'outbound-links',
  'affiliate-links',
  'flight-searches',
  'place-fill-logs',
]

/** 사이드바 묶음 차례. */
export const V2_RESOURCE_GROUPS: V2ResourceGroup[] = ['기준 목록', '장소', '항공권', '기록']

/** 한 묶음에 든 표들을 `V2_RESOURCE_ORDER` 차례로 준다. */
export function resourcesOfGroup(group: V2ResourceGroup): V2ResourceConfig[] {
  return V2_RESOURCE_ORDER.map((key) => V2_RESOURCES[key]).filter(
    (config) => config.group === group,
  )
}

/** 설정 하나가 쓰는 라우트 주소와 이름. 경로 문자열은 `shared/config/routes` 에만 있다. */
export const V2_RESOURCE_ROUTES: Record<V2ResourceKey, { path: AppRoute; name: AppRouteName }> = {
  regions: { path: AppRoute.V2Regions, name: AppRouteName.V2Regions },
  categories: { path: AppRoute.V2Categories, name: AppRouteName.V2Categories },
  'tag-types': { path: AppRoute.V2TagTypes, name: AppRouteName.V2TagTypes },
  tags: { path: AppRoute.V2Tags, name: AppRouteName.V2Tags },
  facilities: { path: AppRoute.V2Facilities, name: AppRouteName.V2Facilities },
  'place-links': { path: AppRoute.V2PlaceLinks, name: AppRouteName.V2PlaceLinks },
  'room-types': { path: AppRoute.V2RoomTypes, name: AppRouteName.V2RoomTypes },
  'flight-cities': { path: AppRoute.V2FlightCities, name: AppRouteName.V2FlightCities },
  'flight-airports': { path: AppRoute.V2FlightAirports, name: AppRouteName.V2FlightAirports },
  'flight-batch-routes': {
    path: AppRoute.V2FlightBatchRoutes,
    name: AppRouteName.V2FlightBatchRoutes,
  },
  'flight-prices': { path: AppRoute.V2FlightPrices, name: AppRouteName.V2FlightPrices },
  'flight-month-prices': {
    path: AppRoute.V2FlightMonthPrices,
    name: AppRouteName.V2FlightMonthPrices,
  },
  'flight-searches': { path: AppRoute.V2FlightSearches, name: AppRouteName.V2FlightSearches },
  'outbound-links': { path: AppRoute.V2OutboundLinks, name: AppRouteName.V2OutboundLinks },
  'affiliate-links': { path: AppRoute.V2AffiliateLinks, name: AppRouteName.V2AffiliateLinks },
  'place-fill-logs': { path: AppRoute.V2PlaceFillLogs, name: AppRouteName.V2PlaceFillLogs },
  'chat-sessions': { path: AppRoute.V2ChatSessions, name: AppRouteName.V2ChatSessions },
  'chat-messages': { path: AppRoute.V2ChatMessages, name: AppRouteName.V2ChatMessages },
  courses: { path: AppRoute.V2Courses, name: AppRouteName.V2Courses },
  'course-items': { path: AppRoute.V2CourseItems, name: AppRouteName.V2CourseItems },
}
