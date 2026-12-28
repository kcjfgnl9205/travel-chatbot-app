<script setup lang="ts">
import { SwitchRoot, SwitchThumb } from 'reka-ui'
import { computed, useId, type HTMLAttributes } from 'vue'

import { cn } from '../../lib/utils'

interface Props {
  /** v-model on/off state. */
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
    <SwitchRoot
      :id="fieldId"
      :model-value="modelValue"
      :disabled="disabled"
      :class="
        cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-transparent bg-slate-300 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-emerald-600',
          props.class,
        )
      "
      @update:model-value="(v) => emit('update:modelValue', v === true)"
    >
      <SwitchThumb
        class="pointer-events-none block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]"
      />
    </SwitchRoot>
    <label v-if="label" :for="fieldId" class="text-sm text-slate-800 select-none">
      {{ label }}
    </label>
  </div>
</template>
