<script setup lang="ts">
import { CheckboxIndicator, CheckboxRoot } from 'reka-ui'
import { computed, useId, type HTMLAttributes } from 'vue'

import { cn } from '../../lib/utils'

interface Props {
  /** v-model checked state. */
  modelValue?: boolean
  label?: string
  disabled?: boolean
  id?: string
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: false,
  label: '',
  disabled: false,
  id: '',
  class: '',
})

const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const generatedId = useId()
const fieldId = computed(() => props.id || generatedId)
</script>

<template>
  <div class="inline-flex items-center gap-2">
    <CheckboxRoot
      :id="fieldId"
      :model-value="modelValue"
      :disabled="disabled"
      :class="
        cn(
          'flex h-5 w-5 shrink-0 items-center justify-center rounded border border-slate-300 bg-white transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-emerald-600 data-[state=checked]:bg-emerald-600',
          props.class,
        )
      "
      @update:model-value="(v) => emit('update:modelValue', v === true)"
    >
      <CheckboxIndicator class="text-white">
        <svg viewBox="0 0 20 20" fill="currentColor" class="h-3.5 w-3.5" aria-hidden="true">
          <path
            fill-rule="evenodd"
            d="M16.707 5.293a1 1 0 0 1 0 1.414l-8 8a1 1 0 0 1-1.414 0l-4-4a1 1 0 1 1 1.414-1.414L8 12.586l7.293-7.293a1 1 0 0 1 1.414 0Z"
            clip-rule="evenodd"
          />
        </svg>
      </CheckboxIndicator>
    </CheckboxRoot>
    <label v-if="label" :for="fieldId" class="text-sm text-slate-800 select-none">
      {{ label }}
    </label>
  </div>
</template>
