<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import {
  DOMAIN_LABELS,
  OUTCOME_LABELS,
  labelOf,
  outcomeTone,
  useMessageQuery,
} from '@/entities/analytics'
import { AppRoute } from '@/shared/config/routes'
import { formatDateTime } from '@/shared/lib'
import { AsyncContent, Badge, Card } from '@/shared/ui'

import RecommendationCard from './RecommendationCard.vue'

const route = useRoute()
const id = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))

const { data: message, isPending, error, refetch } = useMessageQuery(id)

const facts = computed(() => {
  const m = message.value
  if (!m) return []
  return [
    { label: '시각', value: formatDateTime(m.createdAt) },
    { label: '도메인', value: labelOf(DOMAIN_LABELS, m.domain) },
    { label: '지역', value: m.place ?? '—' },
    { label: '카카오 키', value: m.userKey ?? '—' },
  ]
})
</script>

<template>
  <section class="space-y-6">
    <RouterLink
      :to="AppRoute.Messages"
      class="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-900"
    >
      <span aria-hidden="true">←</span> 대화 로그로
    </RouterLink>

    <AsyncContent :loading="isPending" :error="error" :skeleton-rows="6" @retry="refetch()">
      <div v-if="message" class="space-y-6">
        <Card>
          <div class="flex flex-wrap items-start justify-between gap-3">
            <blockquote class="min-w-0 text-lg font-semibold text-slate-900">
              “{{ message.utterance || '(멘션만 보냄)' }}”
            </blockquote>
            <Badge :variant="outcomeTone(message.outcome)">
              {{ labelOf(OUTCOME_LABELS, message.outcome) }}
            </Badge>
          </div>

          <dl class="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 lg:grid-cols-5">
            <div v-for="fact in facts" :key="fact.label" class="min-w-0">
              <dt class="text-xs font-medium text-slate-400">{{ fact.label }}</dt>
              <dd class="mt-1 truncate text-sm text-slate-800">{{ fact.value }}</dd>
            </div>
            <div class="min-w-0">
              <dt class="text-xs font-medium text-slate-400">사용자</dt>
              <dd class="mt-1 truncate text-sm">
                <RouterLink
                  v-if="message.userId"
                  :to="{ path: AppRoute.Messages, query: { userId: message.userId } }"
                  class="font-medium text-emerald-700 hover:underline"
                >
                  이 사용자의 발화 보기
                </RouterLink>
                <span v-else class="text-slate-800">—</span>
              </dd>
            </div>
          </dl>
        </Card>

        <h2 class="text-base font-semibold text-slate-900">
          나간 추천 카드 <span class="text-slate-400">{{ message.recommendations.length }}</span>
        </h2>
        <p v-if="message.recommendations.length === 0" class="text-sm text-slate-400">
          이 발화에는 추천 카드가 나가지 않았습니다.
        </p>
        <RecommendationCard
          v-for="recommendation in message.recommendations"
          :key="recommendation.id"
          :recommendation="recommendation"
        />
      </div>
    </AsyncContent>
  </section>
</template>
