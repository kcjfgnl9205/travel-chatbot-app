<script setup lang="ts">
import { computed } from 'vue'

import { PLACE_FILTERS, PLACE_SORTS } from '@/entities/v2-place'
import { ResourceFormField, resolveFilterField, setFilterValue } from '@/entities/v2-resource'
import { Input, Tabs } from '@/shared/ui'

/** 주소에 그대로 올라가는 조건들. 빈 값은 화면이 보내기 전에 뺀다. */
export type PlaceFilterValue = Record<string, string>

interface Props {
  modelValue: PlaceFilterValue
}

const props = defineProps<Props>()
const emit = defineEmits<{ 'update:modelValue': [value: PlaceFilterValue] }>()

const sortItems = [...PLACE_SORTS]

// 나라를 고르면 지역 선택지가 그 나라로 좁혀진다
const rows = computed(() => {
  const fields = PLACE_FILTERS.map((filter) => resolveFilterField(filter, props.modelValue))
  return [0, 1].map((row) => fields.filter((field) => field.row === row))
})

/** 나라를 바꾸면 골라 둔 지역은 비운다 — 다른 나라 지역이 남으면 결과가 늘 0건이다. */
function set(key: string, value: string) {
  emit('update:modelValue', setFilterValue(PLACE_FILTERS, props.modelValue, { key, value }))
}
</script>

<template>
  <div class="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
    <div class="flex-1 space-y-3">
      <div
        v-for="(row, index) in rows"
        :key="index"
        class="grid gap-3 sm:grid-cols-2"
        :class="index === 0 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'"
      >
        <Input
          v-if="index === 0"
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

    <!-- 정렬을 안 보냈으면 서버 기본(첫 항목)으로 정렬된 것이다 -->
    <Tabs
      :model-value="modelValue.sort || sortItems[0]?.value || ''"
      :items="sortItems"
      size="sm"
      label="정렬"
      class="shrink-0 self-start border border-slate-200 xl:self-auto"
      @update:model-value="set('sort', $event)"
    />
  </div>
</template>
