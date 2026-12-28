<script setup lang="ts">
import {
  TooltipArrow,
  TooltipContent,
  TooltipPortal,
  TooltipProvider,
  TooltipRoot,
  TooltipTrigger,
} from 'reka-ui'
import { type HTMLAttributes } from 'vue'

import { cn } from '../../lib/utils'

interface Props {
  /** Tooltip text; omit and use the `content` slot for rich content. */
  text?: string
  side?: 'top' | 'right' | 'bottom' | 'left'
  /** Delay in ms before the tooltip opens. */
  delayDuration?: number
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  text: '',
  side: 'top',
  delayDuration: 200,
  class: '',
})
</script>

<template>
  <TooltipProvider :delay-duration="delayDuration">
    <TooltipRoot>
      <TooltipTrigger as-child>
        <slot />
      </TooltipTrigger>
      <TooltipPortal>
        <TooltipContent
          :side="side"
          :side-offset="6"
          :class="
            cn(
              'data-[state=closed]:animate-pop-out data-[state=open]:animate-pop-in z-50 origin-[var(--reka-popper-transform-origin)] rounded-md bg-slate-900 px-2.5 py-1.5 text-xs text-white shadow-md select-none',
              props.class,
            )
          "
        >
          <slot name="content">{{ text }}</slot>
          <TooltipArrow class="fill-slate-900" />
        </TooltipContent>
      </TooltipPortal>
    </TooltipRoot>
  </TooltipProvider>
</template>
