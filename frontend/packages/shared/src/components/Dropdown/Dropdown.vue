<script setup lang="ts">
import {
  DropdownMenuContent,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from 'reka-ui'
import { type HTMLAttributes } from 'vue'

import { cn } from '../../lib/utils'

interface Props {
  /** menu alignment relative to the trigger. */
  align?: 'start' | 'center' | 'end'
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), { align: 'start', class: '' })
</script>

<template>
  <DropdownMenuRoot>
    <DropdownMenuTrigger as-child>
      <slot name="trigger" />
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent
        :align="align"
        :side-offset="6"
        :class="
          cn(
            'data-[state=closed]:animate-pop-out data-[state=open]:animate-pop-in z-50 min-w-[10rem] origin-[var(--reka-popper-transform-origin)] rounded-md border border-slate-200 bg-white p-1 shadow-lg focus:outline-none',
            props.class,
          )
        "
      >
        <slot />
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
