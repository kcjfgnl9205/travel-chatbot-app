import { AppRoute, AppRouteName } from '@/shared/config/routes'

import type { RouteRecordRaw } from 'vue-router'

// Route colocated with its page slice; `app/router` imports and aggregates these.
export const homeRoute: RouteRecordRaw = {
  path: AppRoute.Home,
  name: AppRouteName.Home,
  component: () => import('./ui/HomePage.vue'),
}
