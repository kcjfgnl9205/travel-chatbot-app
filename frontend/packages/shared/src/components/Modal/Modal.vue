<script setup lang="ts">
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
} from 'reka-ui'
import { type HTMLAttributes } from 'vue'

import { cn } from '../../lib/utils'

interface Props {
  /** v-model:open — controlled open state. Omit to use the `trigger` slot instead. */
  open?: boolean
  title?: string
  description?: string
  /** Extra classes for the dialog panel. */
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  open: undefined,
  title: '',
  description: '',
  class: '',
})

const emit = defineEmits<{ 'update:open': [value: boolean] }>()
</script>

<template>
  <DialogRoot :open="open" @update:open="(v) => emit('update:open', v)">
    <DialogTrigger v-if="$slots.trigger" as-child>
      <slot name="trigger" />
    </DialogTrigger>

    <DialogPortal>
      <DialogOverlay
        class="data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in fixed inset-0 z-50 bg-black/40"
      />
      <DialogContent
        :class="
          cn(
            'fixed top-1/2 left-1/2 z-50 w-[90vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg bg-white p-6 shadow-xl focus:outline-none',
            'data-[state=closed]:animate-dialog-out data-[state=open]:animate-dialog-in',
            props.class,
          )
        "
      >
        <div class="mb-4 flex items-start justify-between gap-4">
          <div v-if="title || description">
            <DialogTitle v-if="title" class="text-lg font-semibold text-slate-900">
              {{ title }}
            </DialogTitle>
            <DialogDescription v-if="description" class="mt-1 text-sm text-slate-500">
              {{ description }}
            </DialogDescription>
          </div>
          <DialogClose
            class="ml-auto rounded p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
            aria-label="Close"
          >
            <svg viewBox="0 0 20 20" fill="currentColor" class="h-5 w-5" aria-hidden="true">
              <path
                d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z"
              />
            </svg>
          </DialogClose>
        </div>

        <!-- 내용은 소비자가 커스텀 -->
        <slot />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
