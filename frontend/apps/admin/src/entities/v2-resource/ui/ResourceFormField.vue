<script setup lang="ts">
import { computed, useId } from 'vue'

import { Input, Textarea } from '@/shared/ui'

import { useV2ResourceOptionsQuery } from '../api/useV2ResourceQueries'

import type { ResourceField } from '../model/types'

interface Props {
  field: ResourceField
  modelValue: string
  error?: string
}

const props = withDefaults(defineProps<Props>(), { error: '' })
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

// 다른 표에서 고르는 칸만 그 표를 부른다. 고정 선택지(`options`)면 부르지 않는다.
const { data: loaded } = useV2ResourceOptionsQuery(() => props.field.optionsFrom ?? null)

/** 참/거짓은 고정 선택지다 — 서버 필터도 'true'·'false' 글자를 받는다. */
const BOOLEAN_CHOICES = [
  { value: 'true', label: '예' },
  { value: 'false', label: '아니오' },
]

const choices = computed(() => {
  if (props.field.type === 'boolean') return BOOLEAN_CHOICES
  if (props.field.optionsFrom) return loaded.value ?? []
  return (props.field.options ?? []).map((value) => ({ value, label: value }))
})

// 숫자·월은 브라우저 입력기를 쓴다 — 월은 달력에서 고르면 YYYY-MM 이 들어온다
const INPUT_TYPES: Partial<Record<ResourceField['type'], string>> = {
  number: 'number',
  month: 'month',
}
const inputType = computed(() => INPUT_TYPES[props.field.type] ?? 'text')

const isSelect = computed(
  () => props.field.type === 'boolean' || Boolean(props.field.optionsFrom || props.field.options),
)

// 공용 `Select` 는 reka-ui 버튼이라 `<label for>` 로 묶이지 않는다. 폼은 칸마다
// 이름표가 붙어야 하므로(`rules/35`) 여기서는 네이티브 select 를 쓴다.
const id = useId()
const describedBy = computed(() => (props.field.hint ? `${id}-hint` : undefined))
</script>

<template>
  <div>
    <template v-if="isSelect">
      <label :for="id" class="mb-1.5 block text-sm font-medium text-slate-700">
        {{ field.label }}
        <span v-if="field.required" class="text-rose-500" aria-hidden="true">*</span>
      </label>
      <select
        :id="id"
        :value="modelValue"
        :required="field.required"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="describedBy"
        class="block h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-900 transition focus:ring-2 focus:ring-emerald-500/40 focus:outline-none"
        @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
      >
        <option value="">{{ field.required ? '고르세요' : '비움' }}</option>
        <option v-for="choice in choices" :key="choice.value" :value="choice.value">
          {{ choice.label }}
        </option>
      </select>
    </template>

    <Textarea
      v-else-if="field.type === 'multiline'"
      :model-value="modelValue"
      :label="field.required ? `${field.label} *` : field.label"
      :rows="3"
      :error="error"
      @update:model-value="emit('update:modelValue', $event)"
    />

    <Textarea
      v-else-if="field.type === 'json'"
      :model-value="modelValue"
      :label="field.required ? `${field.label} *` : field.label"
      :rows="4"
      :error="error"
      class="font-mono text-xs"
      @update:model-value="emit('update:modelValue', $event)"
    />

    <Input
      v-else
      :model-value="modelValue"
      :label="field.required ? `${field.label} *` : field.label"
      :type="inputType"
      size="sm"
      :error="error"
      @update:model-value="emit('update:modelValue', $event)"
    />

    <p v-if="field.hint" :id="`${id}-hint`" class="mt-1 text-xs text-slate-500">
      {{ field.hint }}
    </p>
    <p v-if="error && isSelect" class="mt-1 text-xs text-rose-600">{{ error }}</p>
  </div>
</template>
