<script setup lang="ts">
import { cva, type VariantProps } from 'class-variance-authority'
import { TabsList, TabsRoot, TabsTrigger } from 'reka-ui'
import { computed, type HTMLAttributes } from 'vue'

import { cn } from '../../lib/utils'

/**
 * 알약 모양으로 늘어선 탭. 고른 값에 따라 아래 내용이 바뀌는 자리에 쓴다.
 *
 * ```vue
 * <Tabs v-model="category" :items="[{ value: 'all', label: '전체' }, …]">
 *   <!-- 고른 값에 맞춘 내용 -->
 * </Tabs>
 * ```
 *
 * 직접 버튼을 늘어놓지 않고 reka-ui 를 쓰는 이유는 **키보드** 때문이다 — 좌우 화살표로
 * 항목을 옮기고, Tab 키는 탭 묶음을 통째로 지나간다(`rules/35`). 스크린리더에도
 * `tablist`/`tab` 으로 읽힌다.
 *
 * 내용(panel)은 기본 슬롯에 그대로 둔다. 탭마다 DOM 을 따로 두는 `TabsContent` 는 쓰지
 * 않는다 — 목록을 거르는 쓰임이 많아, 고를 때마다 같은 목록을 다시 그리는 편이 간단하다.
 */
const listVariants = cva('inline-flex flex-wrap items-center gap-1 rounded-2xl bg-white', {
  variants: {
    size: {
      sm: 'p-1',
      md: 'p-1',
    },
  },
  defaultVariants: { size: 'md' },
})

const triggerVariants = cva(
  'cursor-pointer rounded-xl font-semibold transition focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
  {
    variants: {
      size: {
        sm: 'px-3 py-2 text-sm',
        md: 'px-4 py-2.5 text-[15px]',
      },
      active: {
        true: 'bg-emerald-600 text-white',
        false: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
      },
    },
    defaultVariants: { size: 'md', active: false },
  },
)

type TabsVariants = VariantProps<typeof triggerVariants>

export interface TabItem {
  /** 주소나 상태에 남는 값. 한글 라벨 대신 짧은 영문 코드를 권한다. */
  value: string
  label: string
  disabled?: boolean
}

interface Props {
  /** v-model — 지금 고른 값. */
  modelValue: string
  items: TabItem[]
  size?: TabsVariants['size']
  /** 탭 묶음의 접근성 이름. 한 화면에 묶음이 둘이면 서로 다르게 준다. */
  label?: string
  /** cn 으로 병합되는 외부 클래스(탭 줄에 붙는다) */
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), { size: 'md', label: '분류', class: '' })

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const listClass = computed(() => cn(listVariants({ size: props.size }), props.class))
</script>

<template>
  <TabsRoot
    :model-value="modelValue"
    @update:model-value="(value) => emit('update:modelValue', String(value))"
  >
    <TabsList :class="listClass" :aria-label="label">
      <TabsTrigger
        v-for="item in items"
        :key="item.value"
        :value="item.value"
        :disabled="item.disabled"
        :class="triggerVariants({ size, active: item.value === modelValue })"
      >
        {{ item.label }}
      </TabsTrigger>
    </TabsList>

    <slot />
  </TabsRoot>
</template>
