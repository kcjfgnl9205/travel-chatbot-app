<script setup lang="ts">
import { computed, type HTMLAttributes } from 'vue'

import { cn } from '../../lib/utils'

export interface BarListItem {
  label: string
  value: number
  /** 오른쪽에 보일 값. 없으면 `value` 를 그대로 쓴다(비율·단위를 붙일 때). */
  display?: string
}

interface Props {
  items: BarListItem[]
  /** 막대 100% 기준. 없으면 항목 중 최댓값 */
  max?: number
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), { max: undefined, class: '' })

const scale = computed(() => props.max ?? Math.max(0, ...props.items.map((item) => item.value)))

function width(value: number): string {
  return scale.value > 0 ? `${Math.max(0, Math.min(100, (value / scale.value) * 100))}%` : '0%'
}
</script>

<template>
  <ul :class="cn('space-y-2.5', props.class)">
    <!-- 막대는 장식이다. 값은 항상 글자로도 읽힌다. -->
    <li v-for="item in items" :key="item.label" class="space-y-1">
      <div class="flex items-baseline justify-between gap-3 text-sm">
        <span class="truncate text-slate-600">{{ item.label }}</span>
        <span class="shrink-0 font-semibold text-slate-900 tabular-nums">
          {{ item.display ?? item.value }}
        </span>
      </div>
      <div class="h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        <div class="h-full rounded-full bg-emerald-500" :style="{ width: width(item.value) }" />
      </div>
    </li>
  </ul>
</template>
