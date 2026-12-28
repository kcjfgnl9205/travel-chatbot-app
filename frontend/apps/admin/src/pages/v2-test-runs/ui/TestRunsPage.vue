<script setup lang="ts">
import { computed, ref } from 'vue'

import { useTestRunsQuery, useTestSessionsQuery, type TestRun } from '@/entities/v2-test-run'
import { TestRunForm } from '@/features/v2-test-run'
import { Button, Card, useModal } from '@/shared/ui'
import { KakaoRoom, fromKakaoResponse, type KakaoTurn } from '@/widgets/kakao-chat'

import TestRunDetailModal from './TestRunDetailModal.vue'

/** 채팅방에 불러올 최근 대화 수. 서버 한 쪽 상한이 100 이다. */
const ROOM_SIZE = 100

const modal = useModal()

/**
 * 채팅방은 하나다 — 가장 최근에 말한 세션에 이어서 말한다. 같은 세션의 앞 대화가 봇의
 * "이전 대화" 가 되므로 "거기 근처 맛집" 도 그대로 시험된다. 세션이 없으면 처음 보낼 때 생긴다.
 */
const { data: sessions, isPending: sessionsPending } = useTestSessionsQuery({
  pageSize: 1,
  sort: 'recent',
})
const joined = ref<number | null>(null)
const roomId = computed(() => joined.value ?? sessions.value?.items[0]?.id ?? null)

const { data, isPending, error, refetch } = useTestRunsQuery(
  () => ({ sessionId: roomId.value, sort: 'recent', page: 1, pageSize: ROOM_SIZE }),
  { enabled: () => roomId.value !== null },
)

const pending = ref<string | null>(null)
const composer = ref<InstanceType<typeof TestRunForm> | null>(null)
// 목록을 다시 받기 전에도 방금 받은 답이 바로 보이게 붙잡아 둔다.
const sent = ref<TestRun[]>([])

const runs = computed(() => {
  const loaded = [...(data.value?.items ?? [])].reverse()
  const ids = new Set(loaded.map((run) => run.id))
  return [...loaded, ...sent.value.filter((run) => !ids.has(run.id))]
})

const timeFormat = new Intl.DateTimeFormat('ko-KR', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Seoul',
})

/** 카카오 응답이 비었으면(분석 실패 등) 봇이 한 말이라도 보여 준다. */
function replyOf(run: TestRun) {
  const bubbles = fromKakaoResponse(run.response)
  if (bubbles.length || !run.replyText) return bubbles
  return [{ kind: 'text' as const, text: run.replyText }]
}

const turns = computed<KakaoTurn[]>(() =>
  runs.value.map((run) => ({
    key: run.id,
    utterance: run.utterance,
    reply: replyOf(run),
    time: timeFormat.format(new Date(run.createdAt)),
  })),
)

const loading = computed(() => sessionsPending.value || (roomId.value !== null && isPending.value))

function onRan(run: TestRun) {
  joined.value = run.sessionId
  sent.value = [...sent.value, run]
  pending.value = null
}

function openDetail(id: number) {
  const run = runs.value.find((one) => one.id === id)
  if (run) modal.open(TestRunDetailModal, { run }, { once: false })
}
</script>

<template>
  <Card
    title="발화 테스트"
    description="카카오와 같은 코드로 답을 만듭니다. 한 채팅방에서 이어서 말하므로 앞 대화가 봇의 이전 대화가 됩니다. 카카오 대화·링크 기록에는 남지 않습니다."
  >
    <KakaoRoom
      :turns="turns"
      :pending="pending"
      class="mx-auto max-w-3xl"
      @say="composer?.send($event)"
    >
      <template #empty>
        <p v-if="loading">대화를 불러오는 중…</p>
        <p v-else-if="error" role="alert" class="flex items-center gap-2">
          대화를 불러오지 못했습니다.
          <Button size="sm" variant="secondary" @click="refetch()">다시 시도</Button>
        </p>
        <p v-else>가자고에게 말을 걸어 보세요. 예) 강릉 2박3일 가족끼리 갈만한 호텔</p>
      </template>

      <template #meta="{ turn }">
        <span class="flex items-center gap-0.5">
          #{{ turn.key }}
          <button
            type="button"
            class="rounded-full p-0.5 text-slate-600 transition-colors duration-150 hover:bg-black/5 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
            :aria-label="`실행 #${turn.key} 상세보기`"
            @click="openDetail(turn.key)"
          >
            <svg viewBox="0 0 20 20" fill="currentColor" class="size-3.5" aria-hidden="true">
              <path
                fill-rule="evenodd"
                clip-rule="evenodd"
                d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-7-4a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM9 9a.75.75 0 0 0 0 1.5h.253a.25.25 0 0 1 .244.304l-.459 2.066A1.75 1.75 0 0 0 10.747 15H11a.75.75 0 0 0 0-1.5h-.253a.25.25 0 0 1-.244-.304l.459-2.066A1.75 1.75 0 0 0 9.253 9H9Z"
              />
            </svg>
          </button>
        </span>
      </template>

      <template #composer>
        <TestRunForm
          ref="composer"
          :session-id="roomId"
          @sending="pending = $event"
          @ran="onRan"
          @failed="pending = null"
        />
      </template>
    </KakaoRoom>
  </Card>
</template>
