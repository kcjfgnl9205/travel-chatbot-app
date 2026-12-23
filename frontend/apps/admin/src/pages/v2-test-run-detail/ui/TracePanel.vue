<script setup lang="ts">
import { computed } from 'vue'

import {
  EMBEDDING_LABELS,
  labelOf,
  type AnswerTrace,
  type ParsedQuery,
} from '@/entities/v2-test-run'
import { Badge } from '@/shared/ui'

interface Props {
  trace: AnswerTrace | null
  parsed: ParsedQuery | null
}

const props = defineProps<Props>()

const search = computed(() => props.trace?.search ?? null)

/** 원한 태그와 가중치 — 말한 느낌은 1.0, 짐작한 느낌은 0.3 이다. */
const wanted = computed(() => Object.entries(search.value?.wantedTags ?? {}))

const dl = 'grid grid-cols-[7rem_1fr] gap-x-4 gap-y-2 text-sm'
const dt = 'text-slate-500'
const dd = 'text-slate-900'
</script>

<template>
  <div class="space-y-6">
    <section v-if="parsed">
      <h3 class="mb-3 text-sm font-semibold text-slate-900">분석 결과</h3>
      <dl :class="dl">
        <dt :class="dt">다시 쓴 질의</dt>
        <dd :class="dd">{{ parsed.rewrittenQuery || '—' }}</dd>
        <dt :class="dt">지역</dt>
        <dd :class="dd">
          {{ parsed.region ?? '—' }} {{ parsed.country ? `(${parsed.country})` : '' }}
        </dd>
        <dt :class="dt">종류</dt>
        <dd :class="dd">{{ parsed.categories.join(', ') || '—' }}</dd>
        <dt :class="dt">동행</dt>
        <dd :class="dd">{{ parsed.companion ?? '—' }}</dd>
        <dt :class="dt">말한 느낌</dt>
        <dd :class="dd">{{ parsed.explicitTags.join(', ') || '—' }}</dd>
        <dt :class="dt">짐작한 느낌</dt>
        <dd :class="dd">{{ parsed.inferredTags.join(', ') || '—' }}</dd>
        <dt :class="dt">필수 시설</dt>
        <dd :class="dd">{{ parsed.requiredFacilities.join(', ') || '—' }}</dd>
        <dt :class="dt">되물을 것</dt>
        <dd :class="dd">{{ parsed.missing.join(', ') || '—' }}</dd>
      </dl>
    </section>

    <section v-if="search">
      <h3 class="mb-3 text-sm font-semibold text-slate-900">후보 찾기</h3>
      <dl :class="dl">
        <dt :class="dt">방식</dt>
        <dd :class="dd">{{ search.mode === 'nearby' ? '근처 검색' : '지역 검색' }}</dd>
        <dt :class="dt">지역 id</dt>
        <dd :class="dd">{{ search.regionIds.join(', ') || '—' }}</dd>
        <dt :class="dt">기준 장소</dt>
        <dd :class="dd">
          {{ trace?.center ? `${trace.center.name} (#${trace.center.id})` : '—' }}
          {{ trace?.radiusM ? `· 반경 ${trace.radiusM}m` : '' }}
        </dd>
        <dt :class="dt">임베딩</dt>
        <dd :class="dd">{{ labelOf(EMBEDDING_LABELS, search.embedding) }}</dd>
        <dt :class="dt">후보 수</dt>
        <dd :class="dd">{{ search.candidateCount }}곳 (시설로 거르기 전)</dd>
        <dt :class="dt">원한 태그</dt>
        <dd :class="dd">
          <span v-if="!wanted.length" class="text-slate-400">—</span>
          <span v-else class="flex flex-wrap gap-1">
            <Badge v-for="[tag, weight] in wanted" :key="tag" size="sm">
              {{ tag }} {{ weight }}
            </Badge>
          </span>
        </dd>
      </dl>

      <p v-if="search.excludedByFacility.length" class="mt-3 text-sm text-amber-700">
        시설이 없어 뺀 곳:
        {{ search.excludedByFacility.map((place) => place.name).join(', ') }}
      </p>
    </section>

    <section v-if="trace?.links?.length">
      <h3 class="mb-3 text-sm font-semibold text-slate-900">카드에 건 링크</h3>
      <ul class="space-y-1.5 text-sm">
        <li v-for="(link, index) in trace.links" :key="index" class="flex flex-wrap gap-2">
          <Badge size="sm">{{ link.merchant ?? link.kind }}</Badge>
          <a
            :href="link.sourceUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="min-w-0 truncate text-emerald-700 underline-offset-2 hover:underline"
          >
            {{ link.sourceUrl }}
          </a>
        </li>
      </ul>
    </section>

    <section v-if="trace?.history?.length">
      <h3 class="mb-3 text-sm font-semibold text-slate-900">분석기에 넘긴 이전 대화</h3>
      <ul class="space-y-1.5 text-sm">
        <li v-for="(turn, index) in trace.history" :key="index">
          <span class="text-slate-400">{{ turn.role === 'USER' ? '사용자' : '봇' }}</span>
          <span class="ml-2 text-slate-700">{{ turn.content }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>
