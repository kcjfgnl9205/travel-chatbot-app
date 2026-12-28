<script setup lang="ts">
import { RadioGroupIndicator, RadioGroupItem } from 'reka-ui'
import { computed, useId, type HTMLAttributes } from 'vue'

import { cn } from '../../lib/utils'

interface Props {
  /** The value this radio selects in the parent RadioGroup. */
  value: string
  label?: string
  disabled?: boolean
  id?: string
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  label: '',
  disabled: false,
  id: '',
  class: '',
})

const generatedId = useId()
const fieldId = computed(() => props.id || generatedId)
</script>

<template>
  <div class="inline-flex items-center gap-2">
    <RadioGroupItem
      :id="fieldId"
      :value="value"
      :disabled="disabled"
      :class="
        cn(
          'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-emerald-600',
          props.class,
        )
      "
    >
      <RadioGroupIndicator class="h-2.5 w-2.5 rounded-full bg-emerald-600" />
    </RadioGroupItem>
    <label v-if="label" :for="fieldId" class="text-sm text-slate-800 select-none">
      {{ label }}
    </label>
  </div>
</template>
