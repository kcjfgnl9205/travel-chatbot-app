import { AppRoute, AppRouteName } from '@/shared/config/routes'

import type { RouteRecordRaw } from 'vue-router'

// 관리자 레이아웃 라우트의 자식이고 `/users` 에서 렌더된다(절대 경로 —
// 자식이 전체 경로를 선언하는 이유는 `dashboard-home` 참고).
export const usersRoute: RouteRecordRaw = {
  path: AppRoute.Users,
  name: AppRouteName.Users,
  component: () => import('./ui/UserManagementPage.vue'),
  // 브레드크럼 라벨 — 페이지 자체는 더 이상 제목을 렌더하지 않는다.
  meta: { title: '유저 관리' },
}
