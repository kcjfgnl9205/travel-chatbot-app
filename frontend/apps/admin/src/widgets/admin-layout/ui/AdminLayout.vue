<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterView, useRouter } from 'vue-router'

import LogoutIcon from '@/shared/assets/icons/logout.svg?component'
import { AppRoute } from '@/shared/config/routes'
import { useAuthStore } from '@/shared/stores'

import HeaderBreadcrumb from './HeaderBreadcrumb.vue'
import SidebarPanel from './SidebarPanel.vue'

const router = useRouter()
const auth = useAuthStore()

// 모바일 드로어 상태 (사이드바는 `md` 이상에서 고정이다).
const sidebarOpen = ref(false)

const initial = computed(() => auth.user?.email.charAt(0).toUpperCase() ?? '?')

async function onLogout() {
  auth.logout()
  await router.push(AppRoute.Login)
}
</script>

<template>
  <div class="min-h-screen bg-slate-50">
    <!-- 고정 사이드바 (md 이상) -->
    <aside
      class="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-slate-200/80 bg-white px-4 py-5 md:flex"
    >
      <SidebarPanel />
    </aside>

    <!-- 모바일 드로어 + 배경 덮개 -->
    <div
      v-if="sidebarOpen"
      class="animate-fade-in fixed inset-0 z-40 bg-slate-900/40 md:hidden"
      @click="sidebarOpen = false"
    />
    <aside
      class="fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-white px-4 py-5 shadow-2xl transition-transform duration-300 md:hidden"
      :class="sidebarOpen ? 'translate-x-0' : '-translate-x-full'"
    >
      <SidebarPanel @navigate="sidebarOpen = false" />
    </aside>

    <!-- 메인 영역 (md 이상에서는 고정 사이드바만큼 밀어 둔다) -->
    <div class="flex min-h-screen flex-col md:pl-64">
      <header
        class="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200/80 bg-white/80 px-4 backdrop-blur sm:px-6 lg:px-8"
      >
        <button
          class="-ml-2 rounded-lg p-2 text-slate-500 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none md:hidden"
          aria-label="메뉴 열기"
          @click="sidebarOpen = true"
        >
          <svg viewBox="0 0 20 20" fill="currentColor" class="h-5 w-5" aria-hidden="true">
            <path
              fill-rule="evenodd"
              d="M3 5.75A.75.75 0 0 1 3.75 5h12.5a.75.75 0 0 1 0 1.5H3.75A.75.75 0 0 1 3 5.75Zm0 4.5A.75.75 0 0 1 3.75 9.5h12.5a.75.75 0 0 1 0 1.5H3.75A.75.75 0 0 1 3 10.25Zm0 4.5a.75.75 0 0 1 .75-.75h12.5a.75.75 0 0 1 0 1.5H3.75a.75.75 0 0 1-.75-.75Z"
              clip-rule="evenodd"
            />
          </svg>
        </button>

        <!-- 페이지 제목이 여기 있다: 마지막 크럼이 그 페이지의 h1 이다.
             폰에서는 숨긴다 — 헤더에 드로어 토글과 계정 액션만 들어갈 자리가 있다. -->
        <HeaderBreadcrumb class="hidden min-w-0 sm:block" />

        <div class="ml-auto flex items-center gap-2">
          <!-- `md` 이상에서는 숨긴다. 사이드바 하단이 이미 사용자를 보여준다. -->
          <span class="flex items-center gap-2 pr-1 md:hidden">
            <span
              class="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700"
              aria-hidden="true"
            >
              {{ initial }}
            </span>
            <span class="hidden text-sm font-medium text-slate-700 sm:inline">
              {{ auth.user?.email }}
            </span>
          </span>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-500 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
            @click="onLogout"
          >
            <LogoutIcon class="h-4 w-4" aria-hidden="true" />
            로그아웃
          </button>
        </div>
      </header>

      <main class="flex-1">
        <div class="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <RouterView />
        </div>
      </main>
    </div>
  </div>
</template>
