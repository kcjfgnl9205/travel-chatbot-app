import { AppRoute, AppRouteName } from '@/shared/config/routes'

import type { RouteRecordRaw } from 'vue-router'

export const v2PlaceDetailRoute: RouteRecordRaw = {
  path: AppRoute.V2PlaceDetail,
  name: AppRouteName.V2PlaceDetail,
  component: () => import('./ui/V2PlaceDetailPage.vue'),
  meta: { title: 'v2 장소 상세' },
}
