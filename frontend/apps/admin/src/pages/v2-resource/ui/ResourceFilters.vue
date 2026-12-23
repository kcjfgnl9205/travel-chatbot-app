<script setup lang="ts">
import { computed, useId } from 'vue'

import type { V2ResourceConfig } from '@/entities/v2-resource'
import { ResourceFormField } from '@/features/v2-resource-edit'
import { Input } from '@/shared/ui'

/** 주소에 그대로 올라가는 조건들. 빈 값은 화면이 보내기 전에 뺀다. */
export type ResourceFilterValue = Record<string, string>

interface Props {
  config: V2ResourceConfig
  modelValue: ResourceFilterValue
}

const props = defineProps<Props>()
const emit = defineEmits<{ 'update:modelValue': [value: ResourceFilterValue] }>()

const sortId = useId()

// 고를 것이 하나도 없는 표(태그 종류)에서는 빈 줄을 남기지 않는다.
const hasAny = computed(
  () => props.config.searchable || props.config.filters.length > 0 || props.config.sorts.length > 1,
)

function set(key: string, value: string) {
  emit('update:modelValue', { ...props.modelValue, [key]: value })
}
</script>

<template>
  <div v-if="hasAny" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
    <Input
      v-if="config.searchable"
      :model-value="modelValue.q ?? ''"
      label="이름 찾기"
      size="sm"
      placeholder="앞부분만 적어도 됩니다"
      @update:model-value="set('q', $event)"
    />

    <ResourceFormField
      v-for="filter in config.filters"
      :key="filter.key"
      :field="filter"
      :model-value="modelValue[filter.key] ?? ''"
      @update:model-value="set(filter.key, $event)"
    />

    <div v-if="config.sorts.length > 1">
      <label :for="sortId" class="mb-1.5 block text-sm font-medium text-slate-700">정렬</label>
      <select
        :id="sortId"
        :value="modelValue.sort ?? ''"
        class="block h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-900 transition focus:ring-2 focus:ring-emerald-500/40 focus:outline-none"
        @change="set('sort', ($event.target as HTMLSelectElement).value)"
      >
        <option value="">기본</option>
        <option v-for="sort in config.sorts" :key="sort.value" :value="sort.value">
          {{ sort.label }}
        </option>
      </select>
    </div>
  </div>
</template>
