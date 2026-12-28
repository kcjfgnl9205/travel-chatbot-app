<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import { DOMAIN_LABELS, labelOf } from '@/entities/analytics'
import { useUserQuery } from '@/entities/user'
import { AppRoute } from '@/shared/config/routes'
import { formatDateTime, formatNumber } from '@/shared/lib'
import { AsyncContent, BarList, Card, type BarListItem } from '@/shared/ui'

const route = useRoute()
const id = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))

const { data: user, isPending, error, refetch } = useUserQuery(id)

const stats = computed(() => {
  const u = user.value
  if (!u) return []
  return [
    { label: '메시지', value: formatNumber(u.messageCount) },
    { label: '받은 추천 카드', value: formatNumber(u.recommendations) },
    { label: '카드에서 누른 횟수', value: formatNumber(u.clicks) },
    { label: '처음 대화', value: formatDateTime(u.firstSeenAt) },
    { label: '마지막 대화', value: formatDateTime(u.lastSeenAt) },
  ]
})

// 0건 종류는 빼고 많은 순으로 — 이 사람이 주로 무엇을 묻는지가 요점이다.
const domains = computed<BarListItem[]>(() =>
  Object.entries(user.value?.domains ?? {})
    .filter(([, value]) => value > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([key, value]) => ({
      label: labelOf(DOMAIN_LABELS, key),
      value,
      display: formatNumber(value),
    })),
)
</script>

<template>
  <section class="space-y-6">
    <RouterLink
      :to="AppRoute.Users"
      class="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-900"
    >
      <span aria-hidden="true">←</span> 사용자 목록으로
    </RouterLink>

    <AsyncContent :loading="isPending" :error="error" :skeleton-rows="6" @retry="refetch()">
      <div v-if="user" class="space-y-6">
        <Card>
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="text-xs font-medium text-slate-400">사용자 id</p>
              <p class="font-mono text-base font-semibold break-all text-slate-900">
                {{ user.id }}
              </p>
            </div>
            <RouterLink
              :to="{ path: AppRoute.Messages, query: { userId: user.id } }"
              class="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
            >
              이 사용자의 대화 보기
            </RouterLink>
          </div>

          <dl class="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 lg:grid-cols-5">
            <div v-for="stat in stats" :key="stat.label" class="min-w-0">
              <dt class="text-xs font-medium text-slate-400">{{ stat.label }}</dt>
              <dd class="mt-1 truncate text-sm font-semibold text-slate-800 tabular-nums">
                {{ stat.value }}
              </dd>
            </div>
          </dl>
          <!-- 관광지 목록에서 누른 건 사람별로 남지 않아 클릭 수에 들어가지 않는다(서버 집계 기준). -->
          <p class="mt-4 text-xs text-slate-400">
            누른 횟수는 호텔·항공권 줄 클릭의 합입니다. 관광지 클릭은 사람별로 남지 않아 빠집니다.
          </p>
        </Card>

        <Card
          title="무엇을 물었나"
          description="보낸 메시지를 종류별로 셌습니다. 해당없음은 여행과 무관하거나 알아듣지 못한 말입니다."
        >
          <BarList v-if="domains.length" :items="domains" />
          <p v-else class="text-sm text-slate-400">보낸 메시지가 없습니다.</p>
        </Card>
      </div>
    </AsyncContent>
  </section>
</template>
