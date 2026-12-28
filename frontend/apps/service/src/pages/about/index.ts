import { AppRoute, AppRouteName } from '@/shared/config/routes'

import type { RouteRecordRaw } from 'vue-router'

// Route colocated with its page slice; `app/router` imports and aggregates these.
export const aboutRoute: RouteRecordRaw = {
  path: AppRoute.About,
  name: AppRouteName.About,
  component: () => import('./ui/AboutPage.vue'),
}
