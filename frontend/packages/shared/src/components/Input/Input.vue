<script setup lang="ts">
import { cva, type VariantProps } from 'class-variance-authority'
import { computed, useId, type HTMLAttributes } from 'vue'

import { cn } from '../../lib/utils'

const inputVariants = cva(
  'block w-full rounded-md border bg-white text-slate-900 transition placeholder:text-slate-400 focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-50',
  {
    variants: {
      size: {
        sm: 'h-9 px-3 text-sm',
        md: 'h-10 px-3',
        lg: 'h-11 px-4 text-lg',
      },
      invalid: {
        true: 'border-red-500 focus:ring-red-500/40',
        false: 'border-slate-300 focus:ring-emerald-500/40',
      },
    },
    defaultVariants: {
      size: 'md',
      invalid: false,
    },
  },
)

type InputVariants = VariantProps<typeof inputVariants>

interface Props {
  /** v-model value. */
  modelValue?: string
  /** Visible label; also wired to the input via `for`/`id` for a11y. */
  label?: string
  /** Error message; sets `aria-invalid` and links via `aria-describedby`. */
  error?: string
  type?: string
  placeholder?: string
  size?: InputVariants['size']
  disabled?: boolean
  /** Optional explicit id; falls back to a generated (SSR-safe) one. */
  id?: string
  /** Extra classes merged via `cn` (tailwind-merge resolves conflicts). */
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: '',
  label: '',
  error: '',
  type: 'text',
  placeholder: '',
  size: 'md',
  disabled: false,
  id: '',
  class: '',
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const generatedId = useId()
const inputId = computed(() => props.id || generatedId)
const errorId = computed(() => `${inputId.value}-error`)

const classes = computed(() =>
  cn(inputVariants({ size: props.size, invalid: Boolean(props.error) }), props.class),
)

function onInput(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement).value)
}
</script>

<template>
  <div>
    <label v-if="label" :for="inputId" class="mb-1 block text-sm font-medium text-slate-700">
      {{ label }}
    </label>
    <input
      :id="inputId"
      :type="type"
      :value="modelValue"
      :placeholder="placeholder"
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
