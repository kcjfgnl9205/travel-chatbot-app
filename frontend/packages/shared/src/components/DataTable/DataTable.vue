<script setup lang="ts" generic="T extends object">
import { type HTMLAttributes } from 'vue'

import { cn } from '../../lib/utils'

import type { DataTableColumn } from './types'

interface Props {
  columns: DataTableColumn[]
  rows: T[]
  /** 행 key 로 쓸 필드. 없으면 순번을 쓴다(정렬이 바뀌지 않는 읽기 전용 표에서만). */
  rowKey?: keyof T
  /** 스크린리더용 표 제목 */
  caption?: string
  /** 줄 전체를 눌러(Enter 포함) `rowClick` 을 받는다. 상세로 들어가는 목록에 쓴다. */
  clickableRows?: boolean
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  rowKey: undefined,
  caption: '',
  clickableRows: false,
  class: '',
})

const emit = defineEmits<{ rowClick: [row: T, index: number] }>()

defineSlots<Record<string, (scope: { row: T; index: number }) => unknown>>()

const alignClass = { left: 'text-left', center: 'text-center', right: 'text-right' } as const

function cellValue(row: T, key: string): unknown {
  return (row as Record<string, unknown>)[key] ?? '—'
}

function keyOf(row: T, index: number): PropertyKey {
  return props.rowKey ? (row[props.rowKey] as PropertyKey) : index
}

// 줄 안의 링크·버튼·입력은 자기 동작을 하게 둔다 — 줄 이동까지 겹쳐 일어나지 않게.
const INTERACTIVE = 'a, button, input, select, textarea, label'

function onRowActivate(event: Event, row: T, index: number) {
  if (!props.clickableRows) return
  if (event.target instanceof Element && event.target.closest(INTERACTIVE)) return
  emit('rowClick', row, index)
}
</script>

<template>
  <div :class="cn('overflow-x-auto rounded-xl border border-slate-200/70', props.class)">
    <table class="w-full text-sm">
      <caption v-if="caption" class="sr-only">
        {{
          caption
        }}
      </caption>
      <thead class="bg-slate-50/80 text-xs font-semibold text-slate-500">
        <tr>
          <th
            v-for="col in columns"
            :key="col.key"
            scope="col"
            :class="cn('px-4 py-2.5 whitespace-nowrap', alignClass[col.align ?? 'left'], col.class)"
          >
            {{ col.label }}
          </th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        <tr
          v-for="(row, index) in rows"
          :key="keyOf(row, index)"
          :class="
            cn(
              'transition-colors duration-150 hover:bg-slate-50/70',
              clickableRows &&
                'cursor-pointer focus-visible:bg-emerald-50/60 focus-visible:outline-none',
            )
          "
          :tabindex="clickableRows ? 0 : undefined"
          @click="onRowActivate($event, row, index)"
          @keydown.enter="onRowActivate($event, row, index)"
        >
          <td
            v-for="col in columns"
            :key="col.key"
            :class="cn('px-4 py-3 text-slate-700', alignClass[col.align ?? 'left'], col.class)"
          >
            <slot :name="col.key" :row="row" :index="index">{{ cellValue(row, col.key) }}</slot>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
