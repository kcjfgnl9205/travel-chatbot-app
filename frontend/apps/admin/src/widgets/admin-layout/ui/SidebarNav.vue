<script setup lang="ts">
import { RouterLink } from 'vue-router'

import HomeIcon from '@/shared/assets/icons/home.svg?component'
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

// 메뉴는 여기에 추가한다. 자식이 없으면 그냥 링크로, 자식이 있으면 펼쳐서
// 하위 페이지를 고르는 아코디언으로 렌더된다.
const navItems: NavItem[] = [
  { label: '홈', to: AppRoute.Dashboard, icon: HomeIcon },
  { label: '유저 관리', to: AppRoute.Users, icon: UsersIcon },
  // 부모 항목 예시 — 하위 페이지가 생기면 주석을 풀고 위에 아이콘도 임포트한다:
  // {
  //   label: '설정',
  //   value: 'settings',
  //   children: [
  //     { label: '일반', to: '/settings' },
  //     { label: '보안', to: '/settings/security' },
  //   ],
  // },
]

const emit = defineEmits<{ navigate: [] }>()

// 아이콘이 `currentColor` 를 상속하므로 아래 활성 색이 아이콘 색까지 바꾼다.
const linkClass =
  'relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none'
const linkActiveClass =
  "bg-emerald-50 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-700 before:absolute before:inset-y-1.5 before:left-0 before:w-1 before:rounded-full before:bg-emerald-600 before:content-['']"
</script>

<template>
  <nav class="flex flex-col gap-1" aria-label="주요 메뉴">
    <p class="px-3 pb-1 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">메뉴</p>

    <template v-for="item in navItems" :key="item.label">
      <!-- 리프: 자식 없음 → 바로 링크 -->
      <RouterLink
        v-if="!item.children"
        :to="item.to!"
        :class="linkClass"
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
  </nav>
</template>
