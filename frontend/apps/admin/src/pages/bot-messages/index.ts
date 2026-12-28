import { AppRoute, AppRouteName } from '@/shared/config/routes'

import type { RouteRecordRaw } from 'vue-router'

// 관리자 레이아웃 라우트의 자식(절대 경로 — 이유는 `dashboard-home` 참고).
export const botMessagesRoute: RouteRecordRaw = {
  path: AppRoute.BotMessages,
  name: AppRouteName.BotMessages,
  component: () => import('./ui/BotMessagesPage.vue'),
  meta: { title: '봇 문구' },
}
