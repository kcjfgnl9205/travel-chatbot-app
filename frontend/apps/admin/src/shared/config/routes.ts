/**
 * 라우트 경로와 이름을 타입 있는 enum 으로 모아 둔 곳. `app` 이 아니라 `shared` 에 두어
 * **페이지 슬라이스가 자기 라우트 정의에서 import** 해도 FSD 계층이 깨지지 않게 한다.
 *
 * - `AppRoute` — 경로. `<RouterLink :to>`, `router.push(path)`, 가드에서 쓴다.
 * - `AppRouteName` — 라우트 이름. `router.push({ name })` 과 `to.name` 비교에 쓴다.
 *
 * 라우트 문자열은 다른 어디에도 직접 쓰지 않는다. 경로 변경은 여기 한 곳에서만 일어나고,
 * 오타는 런타임이 아니라 컴파일 타임에 걸린다.
 */

export enum AppRoute {
  Login = '/login',
  /** 대시보드 홈 — 관리자 레이아웃 안에서 렌더된다. */
  Dashboard = '/',
  Messages = '/messages',
  MessageDetail = '/messages/:id',
  Rankings = '/rankings',
  Positions = '/positions',
  Attractions = '/attractions',
  Places = '/places',
  Users = '/users',
  UserDetail = '/users/:id',
  BotMessages = '/bot-messages',

  /**
   * v2 — 새 추천 엔진(`/api/v2/admin/*`). v1 화면과 섞이지 않게 경로를 `/v2` 아래로 모은다.
   * 기준 목록 다섯 개는 생김새가 같아 화면 하나(`pages/v2-resource`)가 함께 쓴다.
   */
  V2TestRuns = '/v2/test-runs',
  V2TestRunDetail = '/v2/test-runs/:id',
  V2Scenarios = '/v2/scenarios',
  V2Flights = '/v2/flights',
  V2Places = '/v2/places',
  V2PlaceDetail = '/v2/places/:id',
  V2Regions = '/v2/regions',
  V2Categories = '/v2/categories',
  V2TagTypes = '/v2/tag-types',
  V2Tags = '/v2/tags',
  V2Facilities = '/v2/facilities',
  V2PlaceLinks = '/v2/place-links',
  V2RoomTypes = '/v2/room-types',
  V2FlightCities = '/v2/flight-cities',
  V2FlightAirports = '/v2/flight-airports',
  V2FlightBatchRoutes = '/v2/flight-batch-routes',
  V2FlightPrices = '/v2/flight-prices',
  V2FlightMonthPrices = '/v2/flight-month-prices',
  V2FlightSearches = '/v2/flight-searches',
  V2OutboundLinks = '/v2/outbound-links',
  V2AffiliateLinks = '/v2/affiliate-links',
  V2PlaceFillLogs = '/v2/place-fill-logs',
  V2ChatSessions = '/v2/chat-sessions',
  V2ChatMessages = '/v2/chat-messages',
  V2Courses = '/v2/courses',
  V2CourseItems = '/v2/course-items',
}

export enum AppRouteName {
  Login = 'login',
  Dashboard = 'dashboard-home',
  Messages = 'messages',
  MessageDetail = 'message-detail',
  Rankings = 'rankings',
  Positions = 'positions',
  Attractions = 'attractions',
  Places = 'places',
  Users = 'users',
  UserDetail = 'user-detail',
  BotMessages = 'bot-messages',

  V2TestRuns = 'v2-test-runs',
  V2TestRunDetail = 'v2-test-run-detail',
  V2Scenarios = 'v2-scenarios',
  V2Flights = 'v2-flights',
  V2Places = 'v2-places',
  V2PlaceDetail = 'v2-place-detail',
  V2Regions = 'v2-regions',
  V2Categories = 'v2-categories',
  V2TagTypes = 'v2-tag-types',
  V2Tags = 'v2-tags',
  V2Facilities = 'v2-facilities',
  V2PlaceLinks = 'v2-place-links',
  V2RoomTypes = 'v2-room-types',
  V2FlightCities = 'v2-flight-cities',
  V2FlightAirports = 'v2-flight-airports',
  V2FlightBatchRoutes = 'v2-flight-batch-routes',
  V2FlightPrices = 'v2-flight-prices',
  V2FlightMonthPrices = 'v2-flight-month-prices',
  V2FlightSearches = 'v2-flight-searches',
  V2OutboundLinks = 'v2-outbound-links',
  V2AffiliateLinks = 'v2-affiliate-links',
  V2PlaceFillLogs = 'v2-place-fill-logs',
  V2ChatSessions = 'v2-chat-sessions',
  V2ChatMessages = 'v2-chat-messages',
  V2Courses = 'v2-courses',
  V2CourseItems = 'v2-course-items',
}

/**
 * 라우트 `meta` 타입. 이 보강이 없으면 `meta.title` 이 `unknown` 이라
 * 헤더 브레드크럼이 그 값을 렌더할 수 없다.
 */
declare module 'vue-router' {
  interface RouteMeta {
    /** 브레드크럼 라벨. 이 값이 없는 라우트는 경로 표시에서 건너뛴다. */
    title?: string
    /** 레이아웃 라우트에 붙인다. 가드가 `to.matched` 전체에서 확인한다. */
    requiresAuth?: boolean
  }
}
