<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'

import botAvatar from '@/shared/assets/gajago.png'

import KakaoBubbleView from './KakaoBubble.vue'

import type { KakaoTurn } from '../model/types'

const BOT_NAME = '가자고'

interface Props {
  /** 오래된 것부터 */
  turns: KakaoTurn[]
  /** 보냈지만 아직 답이 안 온 말. 있으면 봇 자리에 입력 중 표시를 그린다. */
  pending?: string | null
}

const props = withDefaults(defineProps<Props>(), { pending: null })

defineEmits<{
  /** 말풍선의 단추·목록 줄을 눌러 보낸 말 */
  say: [text: string]
}>()

defineSlots<{
  /** 마지막 말풍선 옆, 시각 위에 붙는 것 */
  meta?: (props: { turn: KakaoTurn }) => unknown
  /** 대화가 하나도 없을 때 */
  empty?: () => unknown
  /** 맨 아래 입력창 */
  composer?: () => unknown
}>()

const scroller = ref<HTMLElement | null>(null)

// 카톡처럼 새 말이 오면 맨 아래로 내린다.
watch(
  () => [props.turns.length, props.pending],
  async () => {
    await nextTick()
    if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight
  },
  { immediate: true },
)

const userBubble =
  'max-w-[75%] rounded-2xl rounded-tr-md bg-[#fee500] px-3.5 py-2.5 text-sm break-words whitespace-pre-line text-slate-900'
</script>

<template>
  <section
    class="bg-kakao-room flex h-[70vh] min-h-[28rem] flex-col overflow-hidden rounded-2xl border border-slate-200"
    :aria-label="`${BOT_NAME} 채팅방`"
  >
    <header class="flex items-center gap-2 border-b border-black/5 px-4 py-3">
      <span class="text-lg leading-none text-slate-600" aria-hidden="true">‹</span>
      <span class="text-sm font-semibold text-slate-800">{{ BOT_NAME }}</span>
    </header>

    <div ref="scroller" class="flex-1 space-y-4 overflow-y-auto px-4 py-4" role="log">
      <div
        v-if="!turns.length && !pending"
        class="flex h-full items-center justify-center text-sm text-slate-600"
      >
        <slot name="empty" />
      </div>

      <template v-for="turn in turns" :key="turn.key">
        <div class="flex justify-end">
          <p :class="userBubble">{{ turn.utterance }}</p>
        </div>

        <div class="flex gap-2">
          <!-- 바로 옆에 봇 이름이 있어 장식 이미지로 둔다. -->
          <img :src="botAvatar" alt="" class="size-9 shrink-0 rounded-xl object-cover" />
          <div class="min-w-0 flex-1 space-y-1.5">
            <p class="text-xs text-slate-700">{{ BOT_NAME }}</p>
            <div v-for="(bubble, index) in turn.reply" :key="index" class="flex items-end gap-1.5">
              <KakaoBubbleView :bubble="bubble" :sayable="!pending" @say="$emit('say', $event)" />
              <div
                v-if="index === turn.reply.length - 1"
                class="flex shrink-0 flex-col items-start text-[11px] text-slate-600"
              >
                <slot name="meta" :turn="turn" />
                <span>{{ turn.time }}</span>
              </div>
            </div>
            <div v-if="!turn.reply.length" class="text-[11px] text-slate-600">
              <slot name="meta" :turn="turn" />
            </div>
          </div>
        </div>
      </template>

      <template v-if="pending">
        <div class="flex justify-end">
          <p :class="userBubble">{{ pending }}</p>
        </div>
        <div class="flex gap-2" role="status">
          <img :src="botAvatar" alt="" class="size-9 shrink-0 rounded-xl object-cover" />
          <div class="space-y-1.5">
            <p class="text-xs text-slate-700">{{ BOT_NAME }}</p>
            <p
              class="animate-pulse rounded-2xl rounded-tl-md bg-white px-3.5 py-2.5 text-sm text-slate-500 shadow-sm"
            >
              <span aria-hidden="true">•••</span>
              <span class="sr-only">답을 만드는 중</span>
            </p>
          </div>
        </div>
      </template>
    </div>

    <div v-if="$slots.composer" class="border-t border-black/5 bg-white p-2">
      <slot name="composer" />
    </div>
  </section>
</template>
