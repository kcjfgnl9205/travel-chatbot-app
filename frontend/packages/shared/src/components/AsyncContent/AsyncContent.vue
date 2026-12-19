<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  loading?: boolean
  /** 쿼리의 `error`. `Error` 면 그 메시지를 보여 준다. */
  error?: unknown
  /** 불러왔지만 보여 줄 게 없을 때 */
  empty?: boolean
  emptyText?: string
  /** 로딩 자리표시 줄 수 */
  skeletonRows?: number
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  error: undefined,
  empty: false,
  emptyText: '표시할 데이터가 없습니다.',
  skeletonRows: 4,
})

const emit = defineEmits<{ retry: [] }>()

const errorMessage = computed(() =>
  props.error instanceof Error && props.error.message
    ? props.error.message
    : '데이터를 불러오지 못했습니다.',
)
</script>

<template>
  <!-- 로딩 → 에러 → 빈 상태 → 내용 순으로 하나만 보여 준다. -->
  <div v-if="loading" role="status" aria-label="불러오는 중" class="space-y-2.5">
    <div
      v-for="n in skeletonRows"
      :key="n"
      class="h-9 animate-pulse rounded-lg bg-slate-100"
      aria-hidden="true"
    />
  </div>

  <div
    v-else-if="error"
    role="alert"
    class="flex flex-col items-center gap-3 rounded-xl border border-red-100 bg-red-50/60 px-4 py-8 text-center"
  >
    <p class="text-sm text-red-700">{{ errorMessage }}</p>
    <button
      type="button"
      class="rounded-lg px-3 py-1.5 text-sm font-medium text-red-700 transition-colors duration-150 hover:bg-red-100 focus-visible:ring-2 focus-visible:ring-red-500/40 focus-visible:outline-none"
      @click="emit('retry')"
    >
      다시 시도
    </button>
  </div>

  <p
    v-else-if="empty"
    class="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-10 text-center text-sm text-slate-400"
  >
    {{ emptyText }}
  </p>

  <slot v-else />
</template>
