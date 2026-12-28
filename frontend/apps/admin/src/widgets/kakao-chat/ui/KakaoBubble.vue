<script setup lang="ts">
import type { KakaoBubble, KakaoListItem } from '@/entities/v2-scenario'

interface Props {
  bubble: KakaoBubble
  /**
   * 눌러서 말을 보낼 수 있는 채팅방인가. 발화 사례처럼 그림일 뿐인 곳에서는 끈다 —
   * 누를 수 없는 것을 `<button>` 으로 그리면 스크린리더에 거짓말이 된다.
   */
  sayable?: boolean
}

const props = withDefaults(defineProps<Props>(), { sayable: false })

defineEmits<{
  /** 카톡에서 그 단추·줄을 누르면 사용자 말로 들어가는 문장 */
  say: [text: string]
}>()

const panel = 'rounded-2xl rounded-tl-md bg-white shadow-sm ring-1 ring-black/5'

/**
 * 카드 밑 단추. 주소가 없으면 **카카오에서 어떻게 보이는지 그린 것**일 뿐이라 `<button>` 이
 * 아니다 — 스크린리더에 누를 것이 있다고 알리면 거짓말이 된다. 주소가 있으면 링크다.
 */
const buttonShape =
  'block rounded-lg border border-slate-200 bg-slate-50 py-2 text-center text-sm font-medium text-slate-700 shadow-[0_1px_0_rgb(0_0_0/0.03)]'
/** 목록 줄 — 주소가 있으면 링크, 말을 보낼 수 있으면 단추, 아니면 그림. */
function rowTag(item: KakaoListItem) {
  if (item.url) return 'a'
  return props.sayable && item.messageText ? 'button' : 'div'
}
function rowAttrs(item: KakaoListItem) {
  if (item.url) return { href: item.url, target: '_blank', rel: 'noopener noreferrer' }
  return rowTag(item) === 'button' ? { type: 'button' } : {}
}

const linkHover =
  'transition-colors duration-150 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none'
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
      <template v-for="button in bubble.buttons" :key="button.label">
        <a
          v-if="button.url"
          :href="button.url"
          target="_blank"
          rel="noopener noreferrer"
          :class="[buttonShape, linkHover]"
        >
          {{ button.label }}
          <span class="sr-only">(새 탭)</span>
        </a>
        <button
          v-else-if="sayable && button.messageText"
          type="button"
          :class="[buttonShape, linkHover, 'w-full']"
          @click="$emit('say', button.messageText)"
        >
          {{ button.label }}
        </button>
        <p v-else :class="buttonShape">{{ button.label }}</p>
      </template>
    </div>
  </div>

  <!-- listCard — 장소 추천, 항공권 둘러보기. 카톡처럼 글은 왼쪽에 두 줄, 사진은 오른쪽이다 -->
  <div v-else-if="bubble.kind === 'listCard'" :class="[panel, 'w-[19rem] overflow-hidden']">
    <p class="px-4 py-3 text-[15px] font-semibold text-slate-900">{{ bubble.header }}</p>
    <ul class="divide-y divide-slate-100 border-t border-slate-100">
      <li v-for="(item, index) in bubble.items" :key="index">
        <component
          :is="rowTag(item)"
          v-bind="rowAttrs(item)"
          :class="[
            'flex w-full items-center gap-3 px-4 py-2.5 text-left',
            rowTag(item) !== 'div' && linkHover,
          ]"
          @click="rowTag(item) === 'button' && $emit('say', item.messageText!)"
        >
          <span class="min-w-0 flex-1">
            <span class="line-clamp-2 text-sm text-slate-800">{{ item.title }}</span>
            <span v-if="item.description" class="mt-0.5 block truncate text-xs text-slate-500">
              {{ item.description }}
            </span>
          </span>
          <!-- 이름이 바로 옆에 있어 사진은 장식이다(alt=""). -->
          <img
            v-if="item.imageUrl"
            :src="item.imageUrl"
            alt=""
            loading="lazy"
            class="size-12 shrink-0 rounded-lg bg-slate-100 object-cover"
          />
          <span v-if="item.url" class="sr-only">(새 탭)</span>
        </component>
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
