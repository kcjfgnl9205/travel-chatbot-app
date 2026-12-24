<script setup lang="ts">
import { RouterLink } from 'vue-router'

import {
  V2_RESOURCE_GROUPS,
  V2_RESOURCE_ROUTES,
  resourcesOfGroup,
  type V2ResourceGroup,
  type V2ResourceKey,
} from '@/entities/v2-resource'
import BeakerIcon from '@/shared/assets/icons/beaker.svg?component'
import ChartBarIcon from '@/shared/assets/icons/chart-bar.svg?component'
import ChatEditIcon from '@/shared/assets/icons/chat-edit.svg?component'
import ChatIcon from '@/shared/assets/icons/chat.svg?component'
import GlobeIcon from '@/shared/assets/icons/globe.svg?component'
import HomeIcon from '@/shared/assets/icons/home.svg?component'
import MapPinIcon from '@/shared/assets/icons/map-pin.svg?component'
import QueueListIcon from '@/shared/assets/icons/queue-list.svg?component'
import UsersIcon from '@/shared/assets/icons/users.svg?component'
import { AppRoute } from '@/shared/config/routes'
import { Accordion, AccordionItem } from '@/shared/ui'

import type { FunctionalComponent, SVGAttributes } from 'vue'

interface NavChild {
  label: string
  to: string
}

interface NavItem {
  label: string
  /**
   * 아이콘 컴포넌트. `shared/assets/icons/` 에 20x20 `fill="currentColor"` svg 를 넣고
   * `?component` 로 임포트한다(vite-svg-loader).
   */
  icon?: FunctionalComponent<SVGAttributes>
  /** 리프 항목: 자식 없이 바로 이동한다. */
  to?: string
  /** 부모 항목: 아코디언 섹션 id + 자식들(펼칠 수 있게 렌더된다). */
  value?: string
  children?: NavChild[]
}

interface NavGroup {
  /** 묶음 제목. 두 번째 묶음부터는 위에 구분선이 그어진다. */
  title: string
  items: NavItem[]
}

/**
 * 표만으로는 안 되는 갈래에 전용 화면을 끼운다 — 장소는 딸린 것(영업시간·태그·시설)이
 * 많아서, 항공권은 배치가 도는지를 표 하나로는 알 수 없어서다.
 * `after` 가 있으면 그 표 바로 뒤에, 없으면 맨 앞에 둔다.
 */
const LEADS: Partial<Record<V2ResourceGroup, NavChild & { after?: V2ResourceKey }>> = {
  장소: { label: '장소', to: AppRoute.V2Places },
  // 도시 → 공항 → 배치 노선을 채운 다음에 보는 화면이라 그 뒤에 둔다
  항공권: { label: '배치 현황', to: AppRoute.V2Flights, after: 'flight-batch-routes' },
}

function childrenOf(group: V2ResourceGroup): NavChild[] {
  const configs = resourcesOfGroup(group)
  const rows: NavChild[] = configs.map((config) => ({
    label: config.label,
    to: V2_RESOURCE_ROUTES[config.key].path,
  }))
  const lead = LEADS[group]
  if (!lead) return rows
  const at = lead.after ? configs.findIndex((config) => config.key === lead.after) + 1 : 0
  rows.splice(at, 0, { label: lead.label, to: lead.to })
  return rows
}

// 메뉴는 여기에 추가한다. 자식이 없으면 그냥 링크로, 자식이 있으면 펼쳐서
// 하위 페이지를 고르는 아코디언으로 렌더된다.
//
// v2 는 아직 운영에 쓰는 v1 과 데이터가 따로라, 섞이지 않게 아래쪽에 따로 묶는다.
const navGroups: NavGroup[] = [
  {
    title: '메뉴',
    items: [
      { label: '대시보드', to: AppRoute.Dashboard, icon: HomeIcon },
      { label: '사용자', to: AppRoute.Users, icon: UsersIcon },
      { label: '대화 로그', to: AppRoute.Messages, icon: ChatIcon },
      { label: '인기 순위', to: AppRoute.Rankings, icon: ChartBarIcon },
      { label: '줄 위치별 CTR', to: AppRoute.Positions, icon: QueueListIcon },
      { label: '관광지', to: AppRoute.Attractions, icon: MapPinIcon },
      { label: '도시 관리', to: AppRoute.Places, icon: GlobeIcon },
      { label: '봇 문구', to: AppRoute.BotMessages, icon: ChatEditIcon },
    ],
  },
  {
    title: 'V2 (새 추천 엔진)',
    items: [
      { label: '발화 사례', to: AppRoute.V2Scenarios, icon: ChatIcon },
      { label: '발화 테스트', to: AppRoute.V2TestRuns, icon: BeakerIcon },
      // 표가 열아홉이라 갈래로 접어 둔다. 갈래는 설정이 정한다(`entities/v2-resource`).
      ...V2_RESOURCE_GROUPS.map((group, index) => ({
        label: group,
        value: `v2-group-${index}`,
        children: childrenOf(group),
      })),
    ],
  },
]

const emit = defineEmits<{ navigate: [] }>()

// 아이콘이 `currentColor` 를 상속하므로 아래 활성 색이 아이콘 색까지 바꾼다.
const linkClass =
  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-500 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none'
const linkActiveClass =
  'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/10 ring-inset hover:bg-emerald-50 hover:text-emerald-700'
</script>

<template>
  <nav class="flex flex-col gap-1" aria-label="주요 메뉴">
    <template v-for="(group, groupIndex) in navGroups" :key="group.title">
      <p
        :class="[
          'px-3 pb-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase',
          groupIndex > 0 && 'mt-5 border-t border-slate-200/80 pt-5',
        ]"
      >
        {{ group.title }}
      </p>

      <template v-for="item in group.items" :key="item.label">
        <!-- 리프: 자식 없음 → 바로 링크 -->
        <RouterLink
          v-if="!item.children"
          :to="item.to!"
          :class="linkClass"
          :active-class="item.to === AppRoute.Dashboard ? '' : linkActiveClass"
          :exact-active-class="linkActiveClass"
          @click="emit('navigate')"
        >
          <component :is="item.icon" v-if="item.icon" class="h-5 w-5 shrink-0" aria-hidden="true" />
          {{ item.label }}
        </RouterLink>

        <!-- 부모: 자식 있음 → 아코디언 섹션 -->
        <!-- 공용 Accordion 은 기본이 테두리 있는 카드라, 사이드바에 맞게 평평하게 눌러 준다. -->
        <Accordion
          v-else
          type="single"
          collapsible
          class="divide-y-0 rounded-none border-0 [&_button]:rounded-lg [&_button]:px-3 [&_button]:py-2.5 [&_button]:text-slate-600"
        >
          <AccordionItem :value="item.value!" :title="item.label">
            <!-- 아코디언 내용에는 이미 여백(px-4 py-3)이 있어, 여기서는 세로 구분선만 더한다. -->
            <div class="flex flex-col gap-1 border-l border-slate-200 pl-3">
              <RouterLink
                v-for="child in item.children"
                :key="child.to"
                :to="child.to"
                :class="linkClass"
                :exact-active-class="linkActiveClass"
                @click="emit('navigate')"
              >
                {{ child.label }}
              </RouterLink>
            </div>
          </AccordionItem>
        </Accordion>
      </template>
    </template>
  </nav>
</template>
