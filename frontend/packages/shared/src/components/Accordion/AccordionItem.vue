<script setup lang="ts">
import { AccordionContent, AccordionHeader, AccordionItem, AccordionTrigger } from 'reka-ui'
import { type HTMLAttributes } from 'vue'

import { cn } from '../../lib/utils'

interface Props {
  /** 이 항목을 식별하는 값 — Accordion의 v-model과 매칭된다. */
  value: string
  title?: string
  disabled?: boolean
  class?: HTMLAttributes['class']
  /**
   * 헤더 버튼에 병합되는 외부 클래스. 기본은 FAQ 패널용 여백(px-4 py-3)이라,
   * 사이드바 내비처럼 다른 리듬에 맞춰야 할 때 여기로 덮어쓴다.
   */
  triggerClass?: HTMLAttributes['class']
  /** 펼쳐진 본문 여백에 병합되는 외부 클래스. 기본 px-4 py-3 을 덮어쓸 때 쓴다. */
  contentClass?: HTMLAttributes['class']
  /**
   * 오른쪽 끝 표시. 기본은 돌아가는 화살표(`chevron`)이고, FAQ 처럼 '더 보기' 성격이
   * 강한 목록에서는 `plus` 로 바꾼다(닫힘 `+` · 열림 `−`).
   *
   * 둘 다 펼침 상태를 말하지만 읽히는 결이 다르다 — 화살표는 '방향', `+`/`−` 는
   * '늘었다/줄었다'다. 쓰는 곳의 성격에 맞춰 고른다.
   */
  indicator?: 'chevron' | 'plus'
}

const props = withDefaults(defineProps<Props>(), {
  title: '',
  disabled: false,
  class: '',
  triggerClass: '',
  contentClass: '',
  indicator: 'chevron',
})
</script>

<template>
  <AccordionItem :value="value" :disabled="disabled" :class="cn('', props.class)">
    <AccordionHeader class="flex cursor-pointer">
      <AccordionTrigger
        :class="
          cn(
            'group flex flex-1 cursor-pointer items-center justify-between px-4 py-3 text-left text-sm font-medium text-slate-800 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-50',
            props.triggerClass,
          )
        "
      >
        <slot name="title">{{ title }}</slot>

        <!--
          목업과 같은 **글자**(`+`/`−`)다 — 20px/400. 막대 두 개로 그려 봤더니 선이 가늘어
          글자보다 작아 보였다. 상태 전환은 CSS 로만 한다(열리면 `+` 가 숨고 `−` 가 선다) —
          펼침 여부는 트리거의 `aria-expanded` 가 알리므로 표시는 숨긴다.
        -->
        <span
          v-if="indicator === 'plus'"
          class="shrink-0 text-xl leading-none font-normal text-slate-500 select-none"
          aria-hidden="true"
        >
          <span class="group-data-[state=open]:hidden">+</span>
          <span class="hidden group-data-[state=open]:inline">−</span>
        </span>
        <svg
          v-else
          viewBox="0 0 20 20"
          fill="currentColor"
          class="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 group-data-[state=open]:rotate-180"
          aria-hidden="true"
        >
          <path
            fill-rule="evenodd"
            d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.06l3.71-3.83a.75.75 0 1 1 1.08 1.04l-4.25 4.39a.75.75 0 0 1-1.08 0L5.21 8.27a.75.75 0 0 1 .02-1.06Z"
            clip-rule="evenodd"
          />
        </svg>
      </AccordionTrigger>
    </AccordionHeader>
    <AccordionContent
      class="data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down overflow-hidden text-sm text-slate-600"
    >
      <div :class="cn('px-4 py-3', props.contentClass)">
        <slot />
      </div>
    </AccordionContent>
  </AccordionItem>
</template>
