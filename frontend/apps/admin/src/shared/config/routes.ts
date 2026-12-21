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
