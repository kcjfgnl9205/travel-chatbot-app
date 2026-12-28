<script setup lang="ts">
import { storeToRefs } from 'pinia'

import { useDailyQuery, useOverviewQuery } from '@/entities/analytics'
import { PeriodFilter, usePeriodStore } from '@/features/period-filter'
import { useAuthStore } from '@/shared/stores'
import { AsyncContent, Card } from '@/shared/ui'

import BreakdownLists from './BreakdownLists.vue'
import DailyTrend from './DailyTrend.vue'
import OverviewCards from './OverviewCards.vue'

const auth = useAuthStore()
const { query } = storeToRefs(usePeriodStore())

const overview = useOverviewQuery(query)
const daily = useDailyQuery(query)
</script>

<template>
  <section class="space-y-6">
    <div class="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <p class="text-sm font-medium text-emerald-700">{{ auth.user?.email }}</p>
        <h2 class="mt-1 text-2xl font-bold tracking-tight text-slate-900">챗봇 현황</h2>
      </div>
      <PeriodFilter />
    </div>

    <AsyncContent
      v-if="overview.isError.value"
      :error="overview.error.value"
      @retry="overview.refetch()"
    />
    <OverviewCards v-else :overview="overview.data.value" :loading="overview.isPending.value" />

    <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card
        title="일별 추이"
        description="서울 날짜 기준, 빈 날도 0으로 표시"
        class="lg:col-span-2"
      >
        <AsyncContent
          :loading="daily.isPending.value"
          :error="daily.error.value"
          :empty="daily.data.value?.days.length === 0"
          :skeleton-rows="5"
          @retry="daily.refetch()"
        >
          <DailyTrend v-if="daily.data.value" :days="daily.data.value.days" />
        </AsyncContent>
      </Card>

      <Card title="발화 분포" description="챗봇이 어떻게 답했나">
        <AsyncContent
          :loading="overview.isPending.value"
          :error="overview.error.value"
          @retry="overview.refetch()"
        >
          <BreakdownLists v-if="overview.data.value" :overview="overview.data.value" />
        </AsyncContent>
      </Card>
    </div>
  </section>
</template>
