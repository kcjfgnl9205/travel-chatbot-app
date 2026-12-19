<script setup lang="ts">
import { computed } from 'vue'

import { useAuthStore } from '@/shared/stores'

import SidebarNav from './SidebarNav.vue'

// 고정 레일(md 이상)과 모바일 드로어의 내용이 완전히 같아서,
// AdminLayout 의 두 aside 가 이 컴포넌트 하나를 함께 렌더한다.
const auth = useAuthStore()

const initial = computed(() => auth.user?.name.trim().charAt(0).toUpperCase() ?? '?')

const emit = defineEmits<{ navigate: [] }>()
</script>

<template>
  <div class="flex h-full flex-col">
    <!-- 브랜드 영역 -->
    <div class="flex items-center gap-3 px-3">
      <span
        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-sm font-bold text-white"
        aria-hidden="true"
      >
        A
      </span>
      <span class="min-w-0">
        <span class="block truncate text-sm font-bold text-slate-900">Admin</span>
        <span class="block truncate text-xs text-slate-500">관리자 콘솔</span>
      </span>
    </div>

    <div class="my-4 border-t border-slate-200" />

    <div class="-mr-2 flex-1 overflow-y-auto pr-2">
      <SidebarNav @navigate="emit('navigate')" />
    </div>

    <!-- 로그인한 사용자 -->
    <div class="mt-4 flex items-center gap-3 border-t border-slate-200 px-3 pt-4">
      <span
        class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600"
        aria-hidden="true"
      >
        {{ initial }}
      </span>
      <span class="min-w-0">
        <span class="block truncate text-sm font-medium text-slate-900">
          {{ auth.user?.name }}
        </span>
        <span class="block truncate text-xs text-slate-500">{{ auth.user?.id }}</span>
      </span>
    </div>
  </div>
</template>
