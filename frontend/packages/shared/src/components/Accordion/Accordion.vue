<script setup lang="ts">
import { AccordionRoot } from 'reka-ui'
import { type HTMLAttributes } from 'vue'

import { cn } from '../../lib/utils'

interface Props {
  /** `single` = 하나만 열림, `multiple` = 여러 개 동시 열림. */
  type?: 'single' | 'multiple'
  /** v-model — 열린 항목의 value (single: string, multiple: string[]). */
  modelValue?: string | string[]
  /** single 모드에서 열린 항목을 다시 눌러 닫을 수 있게 한다. */
  collapsible?: boolean
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  type: 'single',
  modelValue: undefined,
  collapsible: true,
  class: '',
})

const emit = defineEmits<{ 'update:modelValue': [value: string | string[]] }>()
</script>

<template>
  <AccordionRoot
    :type="type"
    :model-value="modelValue"
    :collapsible="collapsible"
    :class="cn('divide-y divide-slate-200 rounded-md border border-slate-200', props.class)"
    @update:model-value="(v) => emit('update:modelValue', v as string | string[])"
  >
    <slot />
  </AccordionRoot>
</template>
