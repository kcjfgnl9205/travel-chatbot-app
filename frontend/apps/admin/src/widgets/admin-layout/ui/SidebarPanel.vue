<script setup lang="ts">
import { computed } from 'vue'

import { useAuthStore } from '@/shared/stores'

import SidebarNav from './SidebarNav.vue'

// 고정 레일(md 이상)과 모바일 드로어의 내용이 완전히 같아서,
// AdminLayout 의 두 aside 가 이 컴포넌트 하나를 함께 렌더한다.
const auth = useAuthStore()

const initial = computed(() => auth.user?.email.charAt(0).toUpperCase() ?? '?')

const emit = defineEmits<{ navigate: [] }>()
</script>

<template>
  <div class="flex h-full flex-col">
    <!-- 브랜드 영역 -->
    <div class="flex items-center gap-3 px-2">
      <span
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-600/30"
        aria-hidden="true"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" class="h-5 w-5">
          <path
            d="M3.105 2.288a.75.75 0 0 0-.826.95l1.414 4.926A1.5 1.5 0 0 0 5.135 9.25h6.115a.75.75 0 0 1 0 1.5H5.135a1.5 1.5 0 0 0-1.442 1.086l-1.414 4.926a.75.75 0 0 0 .826.95 28.897 28.897 0 0 0 15.293-7.155.75.75 0 0 0 0-1.114A28.897 28.897 0 0 0 3.105 2.288Z"
          />
        </svg>
      </span>
      <span class="min-w-0">
        <span class="block truncate text-[15px] font-bold tracking-tight text-slate-900">
          Travel Bot
        </span>
        <span class="block truncate text-xs text-slate-500">관리자 콘솔</span>
      </span>
    </div>

    <div class="mt-7 -mr-2 flex-1 overflow-y-auto pr-2">
      <SidebarNav @navigate="emit('navigate')" />
    </div>

    <!-- 로그인한 사용자 -->
    <div class="mt-4 flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50 p-3">
      <span
        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-700"
        aria-hidden="true"
      >
        {{ initial }}
      </span>
      <span class="min-w-0">
        <span class="block truncate text-sm font-semibold text-slate-900">
          {{ auth.user?.email }}
        </span>
        <span class="block truncate text-xs text-slate-500">{{
          auth.user?.role === 'admin' ? '관리자' : auth.user?.role
        }}</span>
      </span>
    </div>
  </div>
</template>
