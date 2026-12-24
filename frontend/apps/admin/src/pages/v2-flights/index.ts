import { AppRoute, AppRouteName } from '@/shared/config/routes'

import type { RouteRecordRaw } from 'vue-router'

export const v2FlightsRoute: RouteRecordRaw = {
  path: AppRoute.V2Flights,
  name: AppRouteName.V2Flights,
  component: () => import('./ui/V2FlightsPage.vue'),
  meta: { title: 'v2 항공권 배치 현황' },
}
