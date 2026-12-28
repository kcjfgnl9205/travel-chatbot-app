<script setup lang="ts">
import { cva } from 'class-variance-authority'
import {
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastRoot,
  ToastTitle,
  ToastViewport,
} from 'reka-ui'
import { onBeforeUnmount, ref, type HTMLAttributes } from 'vue'

import { useToast } from '../../composables/useToast'
import XMarkIcon from '../../icons/x-mark.svg?component'
import { cn } from '../../lib/utils'

const toastVariants = cva(
  'pointer-events-auto flex w-full items-start gap-3 rounded-lg border p-4 shadow-lg data-[state=closed]:animate-slide-out-right data-[state=open]:animate-slide-in-right data-[swipe=end]:translate-x-[var(--reka-toast-swipe-end-x)]',
  {
    variants: {
      variant: {
        success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
        error: 'border-red-200 bg-red-50 text-red-900',
        warning: 'border-amber-200 bg-amber-50 text-amber-900',
        info: 'border-slate-200 bg-white text-slate-900',
      },
    },
    defaultVariants: { variant: 'info' },
  },
)

interface Props {
  /** 스크린리더가 각 알림 앞에 읽어 주는 이름. */
  label?: string
  /** 닫기 버튼의 접근성 이름. */
  closeLabel?: string
  /** 뷰포트에 병합되는 외부 클래스 — 위치를 바꿀 때 쓴다. */
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  label: '알림',
  closeLabel: '닫기',
  class: '',
})

const { items, dismiss } = useToast()

/** `duration: 0` 은 "사용자가 닫을 때까지" 라는 뜻이라 무한대로 바꿔 넘긴다. */
function toDuration(duration: number | undefined): number | undefined {
  return duration === 0 ? Number.POSITIVE_INFINITY : duration
}

/**
 * 퇴장 각본(`animate-slide-out-right`, 150ms)이 끝나기를 기다렸다가 큐에서 지운다.
 * 큐에서 먼저 지우면 `v-for` 가 DOM 을 즉시 떼어 내 reka 의 Presence 가 끼어들 틈이 없고,
 * 그러면 퇴장 애니메이션은 **한 프레임도 재생되지 않는다**. 토큰(150ms)보다 조금 넉넉히 잡는다.
 */
const EXIT_MS = 200

/** 닫히는 중인 토스트 — `open=false` 로 내려가 퇴장 각본을 재생하는 동안만 들어 있다. */
const closing = ref<number[]>([])
const timers = new Map<number, ReturnType<typeof setTimeout>>()

function close(id: number): void {
  // reka 가 같은 토스트의 닫힘을 두 번 알릴 수 있어(타임아웃 + 클릭) 한 번만 받는다.
  if (timers.has(id)) return

  closing.value = [...closing.value, id]
  timers.set(
    id,
    setTimeout(() => {
      timers.delete(id)
      closing.value = closing.value.filter((closingId) => closingId !== id)
      dismiss(id)
    }, EXIT_MS),
  )
}

onBeforeUnmount(() => {
  timers.forEach((timer) => clearTimeout(timer))
  timers.clear()
})
</script>

<template>
  <ToastProvider :label="label" swipe-direction="right">
    <ToastRoot
      v-for="item in items"
      :key="item.id"
      :open="!closing.includes(item.id)"
      :duration="toDuration(item.duration)"
      :class="toastVariants({ variant: item.variant })"
      @update:open="(open: boolean) => !open && close(item.id)"
    >
      <div class="min-w-0 flex-1">
        <ToastTitle class="text-sm font-semibold">{{ item.title }}</ToastTitle>
        <ToastDescription v-if="item.description" class="mt-0.5 text-sm opacity-80">
          {{ item.description }}
        </ToastDescription>
      </div>

      <ToastClose
        :aria-label="closeLabel"
        class="shrink-0 rounded p-1 opacity-60 transition hover:bg-black/5 hover:opacity-100 focus-visible:ring-2 focus-visible:ring-slate-400/40 focus-visible:outline-none"
      >
        <XMarkIcon class="h-4 w-4" />
      </ToastClose>
    </ToastRoot>

    <!-- 우하단. 드로어(z-50)·헤더(z-30) 위에 떠야 하므로 z 를 그보다 높게 잡는다. -->
    <ToastViewport
      :class="
        cn(
          'pointer-events-none fixed right-0 bottom-0 z-60 flex w-full max-w-sm flex-col gap-2 p-4 outline-none',
          props.class,
        )
      "
    />
  </ToastProvider>
</template>
