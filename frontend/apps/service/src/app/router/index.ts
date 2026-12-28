import { createRouter, createWebHistory } from 'vue-router'

import { aboutRoute } from '@/pages/about'
import { homeRoute } from '@/pages/home'

import type { RouteRecordRaw } from 'vue-router'

// Each route is colocated with its page slice (`pages/<name>/index.ts`); the app
// layer just imports and aggregates them. Add a page → export its route there and
// add it to this array.
const routes: RouteRecordRaw[] = [homeRoute, aboutRoute]

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})
