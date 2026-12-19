<script setup lang="ts">
import { type HTMLAttributes } from 'vue'

import { cn } from '../../lib/utils'

interface Props {
  title?: string
  description?: string
  /** cn 으로 병합되는 외부 클래스 */
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), { title: '', description: '', class: '' })

const slots = defineSlots<{ default?: () => unknown; actions?: () => unknown }>()
</script>

<template>
  <section
    :class="cn('rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6', props.class)"
  >
    <!-- 페이지 h1 은 레이아웃 헤더가 들고 있어서 카드 제목은 h2 다. -->
    <header
      v-if="title || slots.actions"
      class="mb-5 flex flex-wrap items-start justify-between gap-3"
    >
      <div class="min-w-0">
        <h2 v-if="title" class="text-base font-semibold text-slate-900">{{ title }}</h2>
        <p v-if="description" class="mt-0.5 text-sm text-slate-500">{{ description }}</p>
      </div>
      <div v-if="slots.actions" class="flex flex-wrap items-center gap-2">
        <slot name="actions" />
      </div>
    </header>
    <slot />
  </section>
</template>
