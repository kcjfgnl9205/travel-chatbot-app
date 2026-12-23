import { V2_RESOURCES, V2_RESOURCE_ORDER, V2_RESOURCE_ROUTES } from '@/entities/v2-resource'

import type { RouteRecordRaw } from 'vue-router'

/**
 * 기준 목록 다섯 개는 화면 하나를 함께 쓴다 — 설정(`V2_RESOURCES`)만 다르다.
 * 라우트를 따로 두는 이유는 브레드크럼 제목이 라우트 `meta` 에서 나오기 때문이다.
 */
export const v2ResourceRoutes: RouteRecordRaw[] = V2_RESOURCE_ORDER.map((key) => ({
  path: V2_RESOURCE_ROUTES[key].path,
  name: V2_RESOURCE_ROUTES[key].name,
  component: () => import('./ui/V2ResourcePage.vue'),
  props: { resourceKey: key },
  meta: { title: `v2 ${V2_RESOURCES[key].label}` },
}))
