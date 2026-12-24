<script setup lang="ts">
import type { KakaoBubble } from '@/entities/v2-scenario'

interface Props {
  bubble: KakaoBubble
}

defineProps<Props>()

const panel = 'rounded-2xl rounded-tl-md bg-white shadow-sm ring-1 ring-black/5'

/**
 * 카드 밑 단추. 누를 수 있는 것이 아니라 **카카오에서 어떻게 보이는지 그린 것**이라
 * `<button>` 이 아니다 — 스크린리더에 누를 것이 있다고 알리면 거짓말이 된다.
 */
const buttonShape =
  'rounded-lg border border-slate-200 bg-slate-50 py-2 text-center text-sm font-medium text-slate-700 shadow-[0_1px_0_rgb(0_0_0/0.03)]'
</script>

<template>
  <!-- simpleText — 되묻기·못 찾음 안내가 이 꼴로 나간다 -->
  <div
    v-if="bubble.kind === 'text'"
    :class="[panel, 'max-w-[85%] px-3.5 py-2.5 text-sm whitespace-pre-line text-slate-800']"
  >
    {{ bubble.text }}
  </div>

  <!-- textCard — 항공권 답은 전부 이 한 장이다 -->
  <div v-else-if="bubble.kind === 'textCard'" :class="[panel, 'w-[19rem] overflow-hidden']">
    <div class="px-4 py-3">
      <p v-if="bubble.title" class="text-[15px] font-semibold text-slate-900">
        {{ bubble.title }}
      </p>
      <p class="mt-1 text-sm whitespace-pre-line text-slate-700">{{ bubble.description }}</p>
    </div>
    <div
      v-if="bubble.buttons?.length"
      class="flex flex-col gap-1.5 border-t border-slate-100 bg-slate-50/40 px-3 py-3"
    >
      <p v-for="button in bubble.buttons" :key="button.label" :class="buttonShape">
        {{ button.label }}
      </p>
    </div>
  </div>

  <!-- listCard — 도착지를 안 말했을 때 둘러보기 -->
  <div v-else-if="bubble.kind === 'listCard'" :class="[panel, 'w-[19rem] overflow-hidden']">
    <p class="px-4 py-3 text-[15px] font-semibold text-slate-900">{{ bubble.header }}</p>
    <ul class="divide-y divide-slate-100 border-t border-slate-100">
      <li v-for="item in bubble.items" :key="item.title" class="flex gap-3 px-4 py-2.5">
        <span class="flex-1 text-sm text-slate-800">{{ item.title }}</span>
        <span v-if="item.description" class="text-sm text-slate-500">{{ item.description }}</span>
      </li>
    </ul>
  </div>

  <!-- 봇 멘션 카드. 말풍선 셋 중 한 자리를 늘 차지한다 -->
  <div v-else :class="[panel, 'w-[19rem] overflow-hidden']">
    <p class="px-4 py-3 text-sm text-slate-700">가자고에게 이어서 말하기</p>
    <div class="border-t border-slate-100 bg-slate-50/40 px-3 py-3">
      <p :class="buttonShape">@가자고</p>
    </div>
  </div>
</template>
