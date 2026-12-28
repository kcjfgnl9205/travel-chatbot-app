<script setup lang="ts">
import { cva, type VariantProps } from 'class-variance-authority'
import { computed, type HTMLAttributes } from 'vue'

import ChevronLeftIcon from '../../icons/chevron-left.svg?component'
import ChevronRightIcon from '../../icons/chevron-right.svg?component'
import { getPageRange } from '../../lib/pagination'
import { cn } from '../../lib/utils'

const itemVariants = cva(
  'inline-flex items-center justify-center rounded-md font-medium transition select-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40',
  {
    variants: {
      size: {
        sm: 'h-8 min-w-8 px-2 text-sm',
        md: 'h-10 min-w-10 px-3 text-sm',
      },
      active: {
        true: 'bg-emerald-600 text-white hover:bg-emerald-700',
        false: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
      },
    },
    defaultVariants: { size: 'md', active: false },
  },
)

type ItemVariants = VariantProps<typeof itemVariants>

interface Props {
  /** 현재 쪽(1부터). 범위를 벗어난 값은 그려질 때 끝으로 당겨진다. */
  page: number
  totalPages: number
  /** 현재 쪽 양옆에 몇 개를 펼쳐 둘지. 기본 1. */
  siblingCount?: number
  size?: ItemVariants['size']
  disabled?: boolean
  /**
   * 화살표 버튼의 접근성 이름. 이 패키지는 i18n 을 쓰지 않으므로(admin 은 한글 전용)
   * 한국어가 기본이고, service 처럼 번역이 필요한 앱은 `t('...')` 를 넘긴다.
   */
  previousLabel?: string
  nextLabel?: string
  /** 목록 전체의 접근성 이름. 한 화면에 목록이 둘이면 서로 다르게 준다. */
  label?: string
  /** cn 으로 병합되는 외부 클래스 */
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  siblingCount: 1,
  size: 'md',
  disabled: false,
  previousLabel: '이전 페이지',
  nextLabel: '다음 페이지',
  label: '페이지 매김',
  class: '',
})

const emit = defineEmits<{ 'update:page': [page: number] }>()

const items = computed(() => getPageRange(props.page, props.totalPages, props.siblingCount))
const isFirst = computed(() => props.page <= 1)
const isLast = computed(() => props.page >= props.totalPages)

function go(page: number) {
  if (props.disabled || page === props.page) return
  emit('update:page', page)
}

const arrowClass = computed(() => itemVariants({ size: props.size, active: false }))
</script>

<template>
  <!-- 한 쪽뿐이면 그릴 게 없다 — 아무것도 할 수 없는 화살표 두 개만 남는다. -->
  <nav v-if="totalPages > 1" :aria-label="label" :class="cn('flex', props.class)">
    <ul class="flex items-center gap-1">
      <li>
        <button
          type="button"
          :class="arrowClass"
          :disabled="disabled || isFirst"
          :aria-label="previousLabel"
          @click="go(page - 1)"
        >
          <ChevronLeftIcon class="h-5 w-5" />
        </button>
      </li>

      <li v-for="(item, index) in items" :key="`${item}-${index}`">
        <!-- 접힌 자리는 버튼이 아니다 — Tab 으로 잡히면 누를 수 없는 칸에 멈춘다. -->
        <span
          v-if="item === 'ellipsis'"
          class="inline-flex h-10 min-w-10 items-center justify-center text-slate-400"
          aria-hidden="true"
        >
          …
        </span>
        <button
          v-else
          type="button"
          :class="itemVariants({ size, active: item === page })"
          :disabled="disabled"
          :aria-current="item === page ? 'page' : undefined"
          @click="go(item)"
        >
          {{ item }}
        </button>
      </li>

      <li>
        <button
          type="button"
          :class="arrowClass"
          :disabled="disabled || isLast"
          :aria-label="nextLabel"
          @click="go(page + 1)"
        >
          <ChevronRightIcon class="h-5 w-5" />
        </button>
      </li>
    </ul>
  </nav>
</template>
