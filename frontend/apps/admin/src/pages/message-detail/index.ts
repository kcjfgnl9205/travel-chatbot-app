import { AppRoute, AppRouteName } from '@/shared/config/routes'

import type { RouteRecordRaw } from 'vue-router'

// 관리자 레이아웃 라우트의 자식(절대 경로 — 이유는 `dashboard-home` 참고).
export const messageDetailRoute: RouteRecordRaw = {
  path: AppRoute.MessageDetail,
  name: AppRouteName.MessageDetail,
  component: () => import('./ui/MessageDetailPage.vue'),
  meta: { title: '발화 상세' },
}
