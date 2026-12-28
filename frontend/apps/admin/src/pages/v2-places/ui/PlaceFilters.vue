<script setup lang="ts">
import { PLACE_FILTERS, PLACE_SORTS } from '@/entities/v2-place'
import { ResourceFormField } from '@/entities/v2-resource'
import { Input, Tabs } from '@/shared/ui'

/** 주소에 그대로 올라가는 조건들. 빈 값은 화면이 보내기 전에 뺀다. */
export type PlaceFilterValue = Record<string, string>

interface Props {
  modelValue: PlaceFilterValue
}

const props = defineProps<Props>()
const emit = defineEmits<{ 'update:modelValue': [value: PlaceFilterValue] }>()

const sortItems = [...PLACE_SORTS]

function set(key: string, value: string) {
  emit('update:modelValue', { ...props.modelValue, [key]: value })
}
</script>

<template>
  <div class="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
    <div class="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Input
        :model-value="modelValue.q ?? ''"
        label="이름 찾기"
        size="sm"
        placeholder="앞부분만 적어도 됩니다"
        @update:model-value="set('q', $event)"
      />

      <ResourceFormField
        v-for="filter in PLACE_FILTERS"
        :key="filter.key"
        :field="filter"
        :model-value="modelValue[filter.key] ?? ''"
        @update:model-value="set(filter.key, $event)"
      />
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
