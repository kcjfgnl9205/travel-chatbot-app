<script setup lang="ts">
import { FLIGHT_SCENARIOS } from '@/entities/v2-scenario'
import { AppRoute } from '@/shared/config/routes'
import { Card } from '@/shared/ui'

import ScenarioCase from './ScenarioCase.vue'
</script>

<template>
  <div class="space-y-5">
    <Card
      title="항공권 발화 사례"
      description="사용자가 이렇게 말하면 봇이 이렇게 답한다. 설계서 18-1장과 서버 응답 문구를 옮긴 것이라 실제로 돌린 결과는 아니다."
    >
      <template #actions>
        <RouterLink
          :to="AppRoute.V2TestRuns"
          class="rounded-md px-2 py-1 text-sm font-medium text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
        >
          실제로 돌려 보기
        </RouterLink>
      </template>

      <ul class="flex flex-wrap gap-2">
        <li v-for="group in FLIGHT_SCENARIOS" :key="group.id">
          <a
            :href="`#${group.id}`"
            class="inline-block rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700 transition-colors duration-150 hover:bg-slate-200 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
          >
            {{ group.label }} ({{ group.cases.length }})
          </a>
        </li>
      </ul>
    </Card>

    <Card
      v-for="group in FLIGHT_SCENARIOS"
      :id="group.id"
      :key="group.id"
      :title="group.label"
      :description="group.description"
      class="scroll-mt-20"
    >
      <div class="grid gap-6 lg:grid-cols-2 2xl:grid-cols-3">
        <ScenarioCase v-for="scenario in group.cases" :key="scenario.id" :scenario="scenario" />
      </div>
    </Card>
  </div>
</template>
