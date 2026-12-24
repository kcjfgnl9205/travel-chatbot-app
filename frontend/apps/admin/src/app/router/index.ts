import { createRouter, createWebHistory } from 'vue-router'

import { attractionsRoute } from '@/pages/attractions'
import { botMessagesRoute } from '@/pages/bot-messages'
import { clickPositionsRoute } from '@/pages/click-positions'
import { dashboardHomeRoute } from '@/pages/dashboard-home'
import { loginRoute } from '@/pages/login'
import { messageDetailRoute } from '@/pages/message-detail'
import { messageLogRoute } from '@/pages/message-log'
import { placesRoute } from '@/pages/places'
import { rankingsRoute } from '@/pages/rankings'
import { userDetailRoute } from '@/pages/user-detail'
import { usersRoute } from '@/pages/users'
import { v2FlightsRoute } from '@/pages/v2-flights'
import { v2PlaceDetailRoute } from '@/pages/v2-place-detail'
import { v2PlacesRoute } from '@/pages/v2-places'
import { v2ResourceRoutes } from '@/pages/v2-resource'
import { v2ScenariosRoute } from '@/pages/v2-scenarios'
import { v2TestRunDetailRoute } from '@/pages/v2-test-run-detail'
import { v2TestRunsRoute } from '@/pages/v2-test-runs'
import { AppRoute, AppRouteName } from '@/shared/config/routes'
import { useAuthStore } from '@/shared/stores'
import { AdminLayout } from '@/widgets/admin-layout'

import type { RouteRecordRaw } from 'vue-router'

// `/login` 은 공개, 레이아웃 라우트 아래는 전부 인증이 필요하다. RouteRecordRaw 는
// 각 페이지 슬라이스가 소유하고, 레이아웃 라우트가 보호 대상 자식들을 모은다.
const routes: RouteRecordRaw[] = [
  loginRoute,
  {
    // 레이아웃이 붙는 지점. 자식들이 각자 절대 경로를 선언하므로 공통 접두사가 아니라,
    // 레이아웃이 감싸는 라우트의 범위를 표시하는 역할이다.
    path: AppRoute.Dashboard,
    component: AdminLayout,
    // `title` 은 첫 크럼이다. 자식과 경로(`/`)가 같으면 접힌다.
    meta: { requiresAuth: true, title: '홈' },
    children: [
      dashboardHomeRoute,
      messageLogRoute,
      messageDetailRoute,
      rankingsRoute,
      clickPositionsRoute,
      attractionsRoute,
      placesRoute,
      usersRoute,
      userDetailRoute,
      botMessagesRoute,

      // v2 — 새 추천 엔진. 같은 레이아웃 안에서 `/v2/*` 로 모인다.
      v2TestRunsRoute,
      v2TestRunDetailRoute,
      v2PlacesRoute,
      v2PlaceDetailRoute,
      v2FlightsRoute,
      v2ScenariosRoute,
      ...v2ResourceRoutes,
    ],
  },
]

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

// 인증 가드: 로그아웃 상태면 보호 라우트를 막고, 로그인 상태면 로그인 페이지에서
// 되돌려 보낸다. `useAuthStore()` 를 모듈 로드 시점이 아니라 여기서 부르는 이유는
// 그래야 활성 Pinia 가 준비돼 있기 때문이다.
router.beforeEach((to) => {
  const auth = useAuthStore()
  const requiresAuth = to.matched.some((record) => record.meta.requiresAuth)

  if (requiresAuth && !auth.isAuthenticated) {
    return { name: AppRouteName.Login }
  }
  if (to.name === AppRouteName.Login && auth.isAuthenticated) {
    return { path: AppRoute.Dashboard }
  }
  return true
})
