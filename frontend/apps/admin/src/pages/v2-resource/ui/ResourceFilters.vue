<script setup lang="ts">
import { computed } from 'vue'

import {
  ResourceFormField,
  resolveFilterField,
  setFilterValue,
  type ResourceField,
  type V2ResourceConfig,
} from '@/entities/v2-resource'
import { Input, Tabs } from '@/shared/ui'

/** 주소에 그대로 올라가는 조건들. 빈 값은 화면이 보내기 전에 뺀다. */
export type ResourceFilterValue = Record<string, string>

interface Props {
  config: V2ResourceConfig
  modelValue: ResourceFilterValue
}

const props = defineProps<Props>()
const emit = defineEmits<{ 'update:modelValue': [value: ResourceFilterValue] }>()

// 고를 것이 하나도 없는 표(태그 종류)에서는 빈 줄을 남기지 않는다.
const hasAny = computed(
  () => props.config.searchable || props.config.filters.length > 0 || props.config.sorts.length > 1,
)

// 정렬을 안 보냈으면 서버 기본(첫 항목)으로 정렬된 것이다
const sort = computed(() => props.modelValue.sort || props.config.sorts[0]?.value || '')

// 출발 나라를 고르면 출발 도시 선택지가 그 나라로 좁혀진다
const filters = computed(() =>
  props.config.filters.map((filter) => resolveFilterField(filter, props.modelValue)),
)

// 줄 번호(`row`)가 같은 필터끼리 한 줄에 둔다. 번호가 없으면 모두 한 줄이다.
const rows = computed(() => {
  const byRow = new Map<number, ResourceField[]>()
  for (const filter of filters.value) {
    const row = filter.row ?? 0
    byRow.set(row, [...(byRow.get(row) ?? []), filter])
  }
  const sorted = [...byRow.entries()].sort(([a], [b]) => a - b).map(([, fields]) => fields)
  return sorted.length ? sorted : [[]]
})

function set(key: string, value: string) {
  emit('update:modelValue', setFilterValue(props.config.filters, props.modelValue, { key, value }))
}
</script>

<template>
  <div v-if="hasAny" class="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
    <div class="flex-1 space-y-3">
      <div
        v-for="(row, index) in rows"
        :key="index"
        class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
      >
        <Input
          v-if="index === 0 && config.searchable"
          :model-value="modelValue.q ?? ''"
          label="이름 찾기"
          size="sm"
          placeholder="앞부분만 적어도 됩니다"
          @update:model-value="set('q', $event)"
        />

        <ResourceFormField
          v-for="filter in row"
          :key="filter.key"
          :field="filter"
          :model-value="modelValue[filter.key] ?? ''"
          @update:model-value="set(filter.key, $event)"
        />
      </div>
    </div>

    <Tabs
      v-if="config.sorts.length > 1"
      :model-value="sort"
      :items="config.sorts"
      size="sm"
      label="정렬"
      class="shrink-0 self-start border border-slate-200 lg:self-auto"
      @update:model-value="set('sort', $event)"
    />
  </div>
</template>
