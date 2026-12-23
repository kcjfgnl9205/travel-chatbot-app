import { AppRoute, AppRouteName } from '@/shared/config/routes'

import type { RouteRecordRaw } from 'vue-router'

export const v2TestRunDetailRoute: RouteRecordRaw = {
  path: AppRoute.V2TestRunDetail,
  name: AppRouteName.V2TestRunDetail,
  component: () => import('./ui/TestRunDetailPage.vue'),
  meta: { title: '실행 결과' },
}
