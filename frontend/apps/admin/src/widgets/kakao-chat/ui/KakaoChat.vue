<script setup lang="ts">
import type { KakaoBubble } from '@/entities/v2-scenario'

import KakaoBubbleView from './KakaoBubble.vue'

interface Props {
  /** 사용자가 한 말 */
  utterance: string
  /** 봇이 내보내는 말풍선들. 카카오는 한 번에 세 개까지다. */
  reply: KakaoBubble[]
}

defineProps<Props>()
</script>

<template>
  <div class="space-y-3 rounded-xl bg-[#b2c7d9] p-4">
    <!-- 사용자 — 오른쪽 노란 말풍선 -->
    <div class="flex justify-end">
      <p
        class="max-w-[85%] rounded-2xl rounded-tr-md bg-[#fee500] px-3.5 py-2.5 text-sm text-slate-900"
      >
        {{ utterance }}
      </p>
    </div>

    <!-- 봇 — 왼쪽. 이름은 첫 말풍선 위에만 -->
    <div class="flex flex-col items-start gap-1.5">
      <p class="text-xs font-medium text-slate-700">가자고</p>
      <KakaoBubbleView v-for="(bubble, index) in reply" :key="index" :bubble="bubble" />
    </div>
  </div>
</template>
