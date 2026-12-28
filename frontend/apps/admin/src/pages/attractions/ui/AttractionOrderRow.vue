<script setup lang="ts">
import type { AttractionOrderItem } from '@/entities/attraction'
import type { OrderSlot } from '@/features/attraction-reorder'
import { cn } from '@/shared/lib'
import { Badge } from '@/shared/ui'

import AttractionThumb from './AttractionThumb.vue'

interface Props {
  item: AttractionOrderItem
  placement: OrderSlot
  isFirst: boolean
  isLast: boolean
}

defineProps<Props>()
const emit = defineEmits<{ move: [delta: -1 | 1] }>()

const moveClass =
  'flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-30'
</script>

<template>
  <li
    :class="
      cn(
        'flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5',
        !placement.shown && 'bg-slate-50 opacity-60',
      )
    "
  >
    <span class="w-6 shrink-0 text-right text-sm font-semibold text-slate-400 tabular-nums">
      {{ placement.position ?? '—' }}
    </span>
    <AttractionThumb :src="item.imageUrl" />
    <div class="min-w-0 flex-1">
      <p class="truncate font-medium text-slate-900">{{ item.name }}</p>
      <p class="truncate text-xs text-slate-400">{{ item.area ?? '위치 없음' }}</p>
    </div>
    <div class="hidden shrink-0 items-center gap-1.5 sm:flex">
      <Badge v-if="item.source === 'ai'" size="sm" variant="warning">AI 초안</Badge>
      <!-- 카카오는 http·빈 주소 사진을 그리지 않는다 — 사진 없이 나간다. -->
      <Badge v-if="placement.shown && !item.imageShown" size="sm">사진 없이 나감</Badge>
    </div>
    <div class="flex shrink-0 gap-0.5">
      <button
        type="button"
        :class="moveClass"
        :disabled="isFirst"
        :aria-label="`${item.name} 위로`"
        @click="emit('move', -1)"
      >
        <span aria-hidden="true">↑</span>
      </button>
      <button
        type="button"
        :class="moveClass"
        :disabled="isLast"
        :aria-label="`${item.name} 아래로`"
        @click="emit('move', 1)"
      >
        <span aria-hidden="true">↓</span>
      </button>
    </div>
  </li>
</template>
