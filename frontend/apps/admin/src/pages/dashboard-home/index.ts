import { AppRoute, AppRouteName } from '@/shared/config/routes'

import type { RouteRecordRaw } from 'vue-router'

// 관리자 레이아웃 라우트의 자식이고 `/` 에서 렌더된다. 자식이 **절대 경로**를 선언하는 것은
// vue-router 가 허용하는 방식이고, 그래야 전체 경로를 `AppRoute` 하나만 보고 읽을 수 있다
// (상대 경로 `path: ''` 로는 enum 을 못 쓴다). 부모의 `meta` 는 그대로 상속된다.
export const dashboardHomeRoute: RouteRecordRaw = {
  path: AppRoute.Dashboard,
  name: AppRouteName.Dashboard,
  component: () => import('./ui/DashboardHomePage.vue'),
  // 브레드크럼 라벨 — 페이지 자체는 더 이상 제목을 렌더하지 않는다.
  meta: { title: '대시보드' },
}
