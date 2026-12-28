import { AppRoute, AppRouteName } from '@/shared/config/routes'

import type { RouteRecordRaw } from 'vue-router'

export const v2ScenariosRoute: RouteRecordRaw = {
  path: AppRoute.V2Scenarios,
  name: AppRouteName.V2Scenarios,
  component: () => import('./ui/V2ScenariosPage.vue'),
  meta: { title: 'v2 발화 사례' },
}
