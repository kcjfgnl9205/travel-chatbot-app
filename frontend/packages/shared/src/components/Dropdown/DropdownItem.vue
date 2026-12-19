<script setup lang="ts">
import { DropdownMenuItem } from 'reka-ui'
import { type HTMLAttributes } from 'vue'

import { cn } from '../../lib/utils'

interface Props {
  disabled?: boolean
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), { disabled: false, class: '' })

const emit = defineEmits<{ select: [] }>()
</script>

<template>
  <DropdownMenuItem
    :disabled="disabled"
    :class="
      cn(
        'flex cursor-pointer items-center rounded px-3 py-1.5 text-sm text-slate-700 outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[highlighted]:bg-slate-100',
        props.class,
      )
    "
    @select="emit('select')"
  >
    <slot />
  </DropdownMenuItem>
</template>
