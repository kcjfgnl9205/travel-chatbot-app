import { AppRoute, AppRouteName } from '@/shared/config/routes'

import type { RouteRecordRaw } from 'vue-router'

export const v2PlacesRoute: RouteRecordRaw = {
  path: AppRoute.V2Places,
  name: AppRouteName.V2Places,
  component: () => import('./ui/V2PlacesPage.vue'),
  meta: { title: 'v2 장소' },
}
