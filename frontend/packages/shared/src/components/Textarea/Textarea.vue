<script setup lang="ts">
import { computed, useId, type HTMLAttributes } from 'vue'

import { cn } from '../../lib/utils'

interface Props {
  /** v-model value. */
  modelValue?: string
  label?: string
  /** Error message; sets `aria-invalid` and links via `aria-describedby`. */
  error?: string
  placeholder?: string
  rows?: number
  disabled?: boolean
  id?: string
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: '',
  label: '',
  error: '',
  placeholder: '',
  rows: 4,
  disabled: false,
  id: '',
  class: '',
})

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const generatedId = useId()
const fieldId = computed(() => props.id || generatedId)
const errorId = computed(() => `${fieldId.value}-error`)

const classes = computed(() =>
  cn(
    'block w-full rounded-md border bg-white px-3 py-2 text-slate-900 transition placeholder:text-slate-400 focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-50',
    props.error
      ? 'border-red-500 focus:ring-red-500/40'
      : 'border-slate-300 focus:ring-emerald-500/40',
    props.class,
  ),
)

function onInput(event: Event) {
  emit('update:modelValue', (event.target as HTMLTextAreaElement).value)
}
</script>

<template>
  <div>
    <label v-if="label" :for="fieldId" class="mb-1 block text-sm font-medium text-slate-700">
      {{ label }}
    </label>
    <textarea
      :id="fieldId"
      :value="modelValue"
      :placeholder="placeholder"
      :rows="rows"
      :disabled="disabled"
      :class="classes"
      :aria-invalid="error ? true : undefined"
      :aria-describedby="error ? errorId : undefined"
      @input="onInput"
    />
    <p v-if="error" :id="errorId" class="mt-1 text-sm text-red-600">
      {{ error }}
    </p>
  </div>
</template>
