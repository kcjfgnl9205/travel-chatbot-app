<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { Tabs } from '@/shared/ui'

import AttractionManageTab from './AttractionManageTab.vue'
import AttractionOrderTab from './AttractionOrderTab.vue'
import AttractionStatsTab from './AttractionStatsTab.vue'

const route = useRoute()
const router = useRouter()

const tabs = [
  { value: 'manage', label: '관리', component: AttractionManageTab },
  { value: 'order', label: '노출 순서', component: AttractionOrderTab },
  { value: 'stats', label: '많이 눌린 곳', component: AttractionStatsTab },
]

// 탭을 주소(`?tab=`)에 두어 새로고침·뒤로가기에도 보던 탭이 유지되게 한다.
const active = computed(() => {
  const tab = route.query.tab
  return tabs.find((item) => item.value === tab) ?? tabs[0]!
})

function selectTab(value: string) {
  // 다른 탭의 쪽 번호·필터가 따라오지 않게 쿼리를 비우고 탭만 남긴다.
  void router.replace({ query: value === 'manage' ? {} : { tab: value } })
}
</script>

<template>
  <section class="space-y-6">
    <Tabs
      :model-value="active.value"
      :items="tabs"
      size="sm"
      label="관광지 화면"
      class="border border-slate-200/80 shadow-sm"
      @update:model-value="selectTab"
    />
    <component :is="active.component" :key="active.value" />
  </section>
</template>
