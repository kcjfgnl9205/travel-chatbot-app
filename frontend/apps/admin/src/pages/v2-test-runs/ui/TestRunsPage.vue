<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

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
import { AppRouteName } from '@/shared/config/routes'
import { formatDateTime } from '@/shared/lib'
import {
  AsyncContent,
  Badge,
  Card,
  DataTable,
  PaginationBar,
  usePaginationQuery,
  type DataTableColumn,
} from '@/shared/ui'

const router = useRouter()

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
  // 묶음을 고르면 말한 차례대로(`order`), 아니면 최근 것부터 본다.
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

const columns: DataTableColumn[] = [
  { key: 'utterance', label: '발화' },
  { key: 'intent', label: '의도', class: 'whitespace-nowrap' },
  { key: 'stage', label: '끝난 곳', class: 'whitespace-nowrap' },
  { key: 'places', label: '추천', align: 'right' },
  { key: 'totalMs', label: '시간', align: 'right', class: 'whitespace-nowrap' },
  { key: 'createdAt', label: '실행', class: 'whitespace-nowrap' },
]

const stageOf = (run: TestRun) => traceOf(run)?.stage ?? null

function openRun(run: TestRun) {
  void router.push({ name: AppRouteName.V2TestRunDetail, params: { id: String(run.id) } })
}

/** 새로 돌린 결과는 바로 상세로 — 과정을 보려고 돌리는 화면이다. */
const onRan = (run: TestRun) => openRun(run)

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
      <TestRunForm @ran="onRan" />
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
          <DataTable
            v-if="data"
            :columns="columns"
            :rows="data.items"
            row-key="id"
            caption="발화 테스트 실행 기록"
            clickable-rows
            @row-click="openRun"
          >
            <template #utterance="{ row }">
              <p class="font-medium text-slate-900">{{ row.utterance }}</p>
              <p class="truncate text-xs text-slate-400">{{ row.replyText }}</p>
            </template>
            <template #intent="{ row }">{{ labelOf(INTENT_LABELS, row.intent) }}</template>
            <template #stage="{ row }">
              <Badge size="sm" :variant="isProblemStage(stageOf(row)) ? 'warning' : 'neutral'">
                {{ labelOf(STAGE_LABELS, stageOf(row)) }}
              </Badge>
            </template>
            <template #places="{ row }">{{ row.placeIds?.length ?? 0 }}</template>
            <template #totalMs="{ row }">{{ row.totalMs }}ms</template>
            <template #createdAt="{ row }">
              <span class="text-slate-500">{{ formatDateTime(row.createdAt) }}</span>
            </template>
          </DataTable>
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
