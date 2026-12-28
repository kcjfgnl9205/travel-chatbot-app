import { AppRoute, AppRouteName } from '@/shared/config/routes'

import type { RouteRecordRaw } from 'vue-router'

// Public route (no layout, no auth). The router guard redirects to the dashboard
// if an authenticated user lands here.
export const loginRoute: RouteRecordRaw = {
  path: AppRoute.Login,
  name: AppRouteName.Login,
  component: () => import('./ui/LoginPage.vue'),
}
