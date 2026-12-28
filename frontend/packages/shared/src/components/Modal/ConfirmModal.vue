<script setup lang="ts">
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogRoot,
  AlertDialogTitle,
} from 'reka-ui'

import Button from '../Button/Button.vue'

interface Props {
  /** v-model:open */
  open?: boolean
  title?: string
  description?: string
  /** `confirm` = 취소+확인 두 버튼, `alert` = 확인 버튼만. */
  mode?: 'confirm' | 'alert'
  confirmText?: string
  cancelText?: string
  /** 확인 버튼 색상 — 파괴적 동작이면 `danger`. */
  variant?: 'primary' | 'danger'
}

withDefaults(defineProps<Props>(), {
  open: undefined,
  title: '',
  description: '',
  mode: 'confirm',
  confirmText: '확인',
  cancelText: '취소',
  variant: 'primary',
})

const emit = defineEmits<{
  'update:open': [value: boolean]
  confirm: []
  cancel: []
}>()
</script>

<template>
  <AlertDialogRoot :open="open" @update:open="(v) => emit('update:open', v)">
    <AlertDialogPortal>
      <AlertDialogOverlay class="fixed inset-0 z-50 bg-black/40" />
      <AlertDialogContent
        class="fixed top-1/2 left-1/2 z-50 w-[90vw] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg bg-white p-6 shadow-xl focus:outline-none"
      >
        <AlertDialogTitle class="text-lg font-semibold text-slate-900">
          {{ title || '확인' }}
        </AlertDialogTitle>
        <AlertDialogDescription v-if="description" class="mt-2 text-sm text-slate-500">
          {{ description }}
        </AlertDialogDescription>

        <div class="mt-6 flex justify-end gap-2">
          <AlertDialogCancel v-if="mode === 'confirm'" as-child>
            <Button variant="ghost" @click="emit('cancel')">{{ cancelText }}</Button>
          </AlertDialogCancel>
          <AlertDialogAction as-child>
            <Button :variant="variant" @click="emit('confirm')">{{ confirmText }}</Button>
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialogPortal>
  </AlertDialogRoot>
</template>
