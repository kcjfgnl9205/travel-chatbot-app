<script setup lang="ts">
import { computed } from 'vue'

import botAvatar from '@/shared/assets/gajago.png'

import { isBubbleFormat } from '../lib/botMessage'

const BOT_NAME = '가자고'

export interface KakaoPreviewPart {
  /** 예시 값으로 채운 문구. 줄바꿈(\n)은 그대로 보인다 */
  text: string
  /** 문구가 들어가는 자리 — 말풍선이면 말풍선, 카드·목록이면 카드로 그린다 */
  format: string
}

interface Props {
  /** 한 메시지를 이루는 문구들. 카드는 제목 → 본문 순서로 넘긴다 */
  parts: KakaoPreviewPart[]
  /** 새 미리보기를 기다리는 중이면 흐리게 */
  pending?: boolean
}

const props = withDefaults(defineProps<Props>(), { pending: false })

const bubble = computed(() => {
  const [only, ...rest] = props.parts
  return !!only && rest.length === 0 && isBubbleFormat(only.format)
})
// 카톡 채팅방처럼 보이게 하는 장식일 뿐이라 지금 시각을 쓴다.
const time = new Intl.DateTimeFormat('ko-KR', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Seoul',
}).format(new Date())
</script>

<template>
  <div class="bg-kakao-room overflow-hidden rounded-2xl border border-slate-200">
    <div class="flex items-center gap-2 border-b border-black/5 px-4 py-3">
      <span class="text-lg leading-none text-slate-600" aria-hidden="true">‹</span>
      <span class="text-sm font-semibold text-slate-800">{{ BOT_NAME }}</span>
    </div>

    <div class="flex gap-2 px-4 pt-4 pb-6">
      <!-- 바로 옆에 봇 이름이 있어 장식 이미지로 둔다. -->
      <img :src="botAvatar" alt="" class="size-9 shrink-0 rounded-xl object-cover" />
      <div class="min-w-0 flex-1">
        <p class="text-xs text-slate-700">{{ BOT_NAME }}</p>
        <div class="mt-1 flex items-end gap-1.5">
          <div
            data-testid="kakao-message"
            :class="[
              'max-w-xs space-y-1.5 bg-white text-sm break-words whitespace-pre-line text-slate-900 shadow-sm transition-opacity duration-150',
              bubble ? 'rounded-xl rounded-tl-none px-3 py-2' : 'w-60 rounded-lg px-4 py-3',
              { 'opacity-50': pending },
            ]"
          >
            <p
              v-for="(part, i) in parts"
              :key="i"
              :class="{ 'font-semibold': part.format.includes('제목') }"
            >
              {{ part.text }}
            </p>
          </div>
          <span class="shrink-0 text-xs text-slate-600">{{ time }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
