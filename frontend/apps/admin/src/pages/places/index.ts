import { AppRoute, AppRouteName } from '@/shared/config/routes'

import type { RouteRecordRaw } from 'vue-router'

// 관리자 레이아웃 라우트의 자식(절대 경로 — 이유는 `dashboard-home` 참고).
export const placesRoute: RouteRecordRaw = {
  path: AppRoute.Places,
  name: AppRouteName.Places,
  component: () => import('./ui/PlacesPage.vue'),
  meta: { title: '도시 관리' },
}
