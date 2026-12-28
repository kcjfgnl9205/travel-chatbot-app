import { AppRoute, AppRouteName } from '@/shared/config/routes'

import type { RouteRecordRaw } from 'vue-router'

export const v2TestRunsRoute: RouteRecordRaw = {
  path: AppRoute.V2TestRuns,
  name: AppRouteName.V2TestRuns,
  component: () => import('./ui/TestRunsPage.vue'),
  meta: { title: 'v2 발화 테스트' },
}
