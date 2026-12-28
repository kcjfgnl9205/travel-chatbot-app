<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import { PeriodFilter, usePeriodStore } from '@/features/period-filter'
import { Card, Tabs } from '@/shared/ui'

import TopItemsTable from './TopItemsTable.vue'
import TopPlacesTable from './TopPlacesTable.vue'
import TopUsersTable from './TopUsersTable.vue'
import TopUtterancesTable from './TopUtterancesTable.vue'

const { query: period } = storeToRefs(usePeriodStore())

// 탭마다 표를 따로 두어 고른 탭의 요청만 나가게 한다.
const tabs = [
  {
    value: 'items',
    label: '인기 항목',
    description: '많이 눌린 호텔·항공권',
    component: TopItemsTable,
  },
  {
    value: 'places',
    label: '인기 지역',
    description: '많이 검색한 지역',
    component: TopPlacesTable,
  },
  {
    value: 'utterances',
    label: '자주 나온 문장',
    description: '반복되는 질문과 응답',
    component: TopUtterancesTable,
  },
  {
    value: 'users',
    label: '활발한 사용자',
    description: '많이 말한 사용자 — 누르면 그 사람의 대화',
    component: TopUsersTable,
  },
]

const active = ref('items')
// 표마다 전체 개수가 달라 앞 표의 쪽 번호·개수를 이어 쓰면 엉뚱한 쪽이 열린다.
const router = useRouter()
watch(active, () => void router.replace({ query: {} }))
const current = computed(() => tabs.find((tab) => tab.value === active.value) ?? tabs[0]!)
</script>

<template>
  <section class="space-y-6">
    <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <Tabs
        v-model="active"
        :items="tabs"
        size="sm"
        label="순위 종류"
        class="border border-slate-200/80 shadow-sm"
      />
      <PeriodFilter />
    </div>

    <Card :title="current.label" :description="current.description">
      <component :is="current.component" :key="current.value" :period="period" />
    </Card>
  </section>
</template>
