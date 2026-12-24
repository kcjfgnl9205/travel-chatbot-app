<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import {
  INTENT_LABELS,
  STAGE_LABELS,
  isProblemStage,
  labelOf,
  traceOf,
  useTestRunsQuery,
  useTestSessionsQuery,
  type TestRun,
} from '@/entities/v2-test-run'
import { TestRunForm } from '@/features/v2-test-run'
import { formatDateTime } from '@/shared/lib'
import {
  AsyncContent,
  Badge,
  Button,
  Card,
  PaginationBar,
  usePaginationQuery,
  useModal,
} from '@/shared/ui'
import { KakaoChat, fromKakaoResponse } from '@/widgets/kakao-chat'

import TestRunDetailModal from './TestRunDetailModal.vue'

const modal = useModal()

const sessionId = ref('')
const total = ref(0)
const { page, pageSize, pageSizeOptions, totalPages, setPage, setPageSize } = usePaginationQuery({
  total,
  defaultPageSize: 20,
  pageSizeOptions: [20, 50, 100],
})

const { data: sessions } = useTestSessionsQuery({ pageSize: 50, sort: 'recent' })

const { data, isPending, error, refetch } = useTestRunsQuery(() => ({
  page: String(page.value),
  pageSize: String(pageSize.value),
  // 묶음을 고르면 말한 차례대로(`order`) — 위에서 아래로 대화처럼 읽힌다. 아니면 최근 것부터.
  sort: sessionId.value ? 'order' : 'recent',
  ...(sessionId.value ? { sessionId: sessionId.value } : {}),
}))

watch(
  () => data.value?.pagination.total,
  (value) => {
    if (value !== undefined) total.value = value
  },
  { immediate: true },
)
watch(sessionId, () => setPage(1))

const stageOf = (run: TestRun) => traceOf(run)?.stage ?? null

/** 카카오 응답이 비었으면(분석 실패 등) 봇이 한 말이라도 보여 준다. */
function replyOf(run: TestRun) {
  const bubbles = fromKakaoResponse(run.response)
  if (bubbles.length || !run.replyText) return bubbles
  return [{ kind: 'text' as const, text: run.replyText }]
}

const openDetail = (run: TestRun) => modal.open(TestRunDetailModal, { run }, { once: false })

const sessionTitle = computed(
  () => sessions.value?.items.find((s) => String(s.id) === sessionId.value)?.title ?? null,
)
</script>

<template>
  <div class="space-y-5">
    <Card
      title="발화 테스트"
      description="카카오와 같은 코드로 분석·검색·카드를 만들고 과정을 돌려줍니다. 카카오 대화·링크 기록에는 남지 않습니다."
    >
      <TestRunForm />
    </Card>

    <Card title="실행 기록" :description="sessionTitle ? `묶음: ${sessionTitle}` : '최근 것부터'">
      <template #actions>
        <label class="sr-only" for="run-session">묶음</label>
        <select
          id="run-session"
          v-model="sessionId"
          class="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-900 transition focus:ring-2 focus:ring-emerald-500/40 focus:outline-none"
        >
          <option value="">묶음 전체</option>
          <option v-for="session in sessions?.items ?? []" :key="session.id" :value="session.id">
            #{{ session.id }} {{ session.title ?? '(이름 없음)' }}
          </option>
        </select>
      </template>

      <div class="space-y-5">
        <AsyncContent
          :loading="isPending"
          :error="error"
          :empty="data?.items.length === 0"
          empty-text="아직 돌려 본 발화가 없습니다."
          :skeleton-rows="6"
          @retry="refetch()"
        >
          <ul v-if="data" class="divide-y divide-slate-100">
            <li
              v-for="run in data.items"
              :key="run.id"
              class="flex flex-col gap-3 py-5 first:pt-0 last:pb-0 lg:flex-row lg:items-start lg:gap-6"
            >
              <KakaoChat
                :utterance="run.utterance"
                :reply="replyOf(run)"
                class="lg:w-[26rem] lg:shrink-0"
              />

              <div class="flex flex-1 flex-col items-start gap-2 text-sm text-slate-500">
                <div class="flex flex-wrap items-center gap-1.5">
                  <Badge size="sm" variant="primary">{{
                    labelOf(INTENT_LABELS, run.intent)
                  }}</Badge>
                  <Badge size="sm" :variant="isProblemStage(stageOf(run)) ? 'warning' : 'neutral'">
                    {{ labelOf(STAGE_LABELS, stageOf(run)) }}
                  </Badge>
                </div>
                <p>추천 {{ run.placeIds?.length ?? 0 }}곳 · {{ run.totalMs }}ms</p>
                <p>#{{ run.sessionId }} 묶음 · {{ formatDateTime(run.createdAt) }}</p>
                <p v-if="run.error" role="alert" class="text-rose-600">
                  분석 실패: {{ run.error }}
                </p>
                <Button size="sm" variant="ghost" @click="openDetail(run)">상세보기</Button>
              </div>
            </li>
          </ul>
        </AsyncContent>

        <PaginationBar
          :page="page"
          :total-pages="totalPages"
          :page-size="pageSize"
          :page-size-options="pageSizeOptions"
          :total="total"
          @update:page="setPage"
          @update:page-size="setPageSize"
        />
      </div>
    </Card>
  </div>
</template>
