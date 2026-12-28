<script setup lang="ts">
import { computed, useId, type HTMLAttributes } from 'vue'

import { cn } from '../../lib/utils'

import Pagination from './Pagination.vue'

interface Props {
  page: number
  totalPages: number
  pageSize: number
  /** 고를 수 있는 쪽당 개수 — `usePaginationQuery` 의 `pageSizeOptions` 를 그대로 넘긴다. */
  pageSizeOptions: readonly number[]
  /** 전체 개수. 가장 작은 쪽당 개수보다 적으면 바를 그리지 않는다. */
  total: number
  /** 쪽당 개수 선택의 접근성 이름. admin 은 한글 전용이라 한국어가 기본이다. */
  sizeLabel?: string
  /** 선택지 문구. 기본은 `20개씩`. */
  formatSize?: (size: number) => string
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  sizeLabel: '한 페이지에 볼 개수',
  formatSize: (size: number) => `${size}개씩`,
  class: '',
})

const emit = defineEmits<{
  'update:page': [page: number]
  'update:pageSize': [size: number]
}>()

const selectId = useId()
const visible = computed(() => props.total > Math.min(...props.pageSizeOptions))

function onSizeChange(event: Event) {
  emit('update:pageSize', Number((event.target as HTMLSelectElement).value))
}
</script>

<template>
  <div v-if="visible" :class="cn('flex flex-wrap items-center justify-between gap-3', props.class)">
    <div>
      <label :for="selectId" class="sr-only">{{ sizeLabel }}</label>
      <select
        :id="selectId"
        :value="pageSize"
        class="h-8 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700 transition-colors duration-150 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 focus:outline-none"
        @change="onSizeChange"
      >
        <option v-for="size in pageSizeOptions" :key="size" :value="size">
          {{ formatSize(size) }}
        </option>
      </select>
    </div>
    <Pagination
      v-if="totalPages > 1"
      :page="page"
      :total-pages="totalPages"
      size="sm"
      @update:page="emit('update:page', $event)"
    />
  </div>
</template>
