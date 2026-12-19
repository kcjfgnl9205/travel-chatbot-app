<script setup lang="ts">
import { RadioGroupRoot } from 'reka-ui'
import { type HTMLAttributes } from 'vue'

import { cn } from '../../lib/utils'

interface Props {
  /** v-model selected value. */
  modelValue?: string
  disabled?: boolean
  /** Layout direction of the radio items. */
  orientation?: 'vertical' | 'horizontal'
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: '',
  disabled: false,
  orientation: 'vertical',
  class: '',
})

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
</script>

<template>
  <RadioGroupRoot
    :model-value="modelValue"
    :disabled="disabled"
    :orientation="orientation"
    :class="cn('flex gap-3', orientation === 'vertical' ? 'flex-col' : 'flex-row', props.class)"
    @update:model-value="(v) => emit('update:modelValue', String(v ?? ''))"
  >
    <slot />
  </RadioGroupRoot>
</template>
