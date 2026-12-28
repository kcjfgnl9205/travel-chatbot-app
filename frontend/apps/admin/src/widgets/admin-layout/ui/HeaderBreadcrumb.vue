<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import ChevronRightIcon from '@/shared/assets/icons/chevron-right.svg?component'

const route = useRoute()

// 경로는 매칭된 라우트 체인에서 나온다. 그래서 페이지는 자기 라우트 레코드에
// `meta: { title }` 만 선언하면 여기에 올라온다.
//
// 레이아웃 라우트와 대시보드가 둘 다 `/` 라 같은 목적지가 두 번 찍히는데,
// 마지막 필터가 '다음 크럼과 경로가 같은 크럼' 을 떨어뜨려 이를 막는다.
const crumbs = computed(() =>
  route.matched
    .flatMap((record) =>
      record.meta.title ? [{ path: record.path, title: record.meta.title }] : [],
    )
    .filter((crumb, index, all) => all[index + 1]?.path !== crumb.path),
)
</script>

<template>
  <nav aria-label="현재 위치">
    <ol class="flex items-center gap-1.5">
      <li v-for="(crumb, index) in crumbs" :key="crumb.path" class="flex items-center gap-1.5">
        <ChevronRightIcon v-if="index > 0" class="h-4 w-4 shrink-0 text-slate-300" />

        <!-- 마지막 크럼이 페이지 제목이다: 페이지당 h1 하나를 셸이 들고 있는다. -->
        <h1
          v-if="index === crumbs.length - 1"
          class="truncate text-base font-semibold tracking-tight text-slate-900"
          aria-current="page"
        >
          {{ crumb.title }}
        </h1>
        <RouterLink
          v-else
          :to="crumb.path"
          class="truncate text-sm text-slate-500 transition-colors hover:text-slate-900"
        >
          {{ crumb.title }}
        </RouterLink>
      </li>
    </ol>
  </nav>
</template>
