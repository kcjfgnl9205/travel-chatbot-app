<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { SCENARIO_DOMAINS } from '@/entities/v2-scenario'
import { AppRoute } from '@/shared/config/routes'
import { Card, Tabs } from '@/shared/ui'

import ScenarioCase from './ScenarioCase.vue'

const route = useRoute()
const router = useRouter()

// 분야를 주소(`?tab=`)에 두어 새로고침·뒤로가기·링크 공유에도 보던 분야가 유지되게 한다.
const active = computed(
  () => SCENARIO_DOMAINS.find((d) => d.value === route.query.tab) ?? SCENARIO_DOMAINS[0]!,
)

function selectTab(value: string) {
  void router.replace({ query: value === SCENARIO_DOMAINS[0]!.value ? {} : { tab: value } })
}
</script>

<template>
  <div class="space-y-5">
    <Tabs
      :model-value="active.value"
      :items="SCENARIO_DOMAINS"
      size="sm"
      label="발화 사례 분야"
      class="border border-slate-200/80 shadow-sm"
      @update:model-value="selectTab"
    />

    <Card v-if="active.groups.length === 0" :title="`${active.label} 발화 사례`">
      <p class="py-10 text-center text-sm text-slate-500">준비 중입니다.</p>
    </Card>

    <template v-else>
      <Card :title="`${active.label} 발화 사례`" :description="active.description">
        <template #actions>
          <RouterLink
            :to="AppRoute.V2TestRuns"
            class="rounded-md px-2 py-1 text-sm font-medium text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
          >
            실제로 돌려 보기
          </RouterLink>
        </template>

        <ul class="flex flex-wrap gap-2">
          <li v-for="group in active.groups" :key="group.id">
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
        v-for="group in active.groups"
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
    </template>
  </div>
</template>
