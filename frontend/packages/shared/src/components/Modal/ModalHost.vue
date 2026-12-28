<script setup lang="ts">
import { useModal } from '../../composables/useModal'

// 코드로 연 모달을 그리는 자리. 앱 루트에 하나만 둔다(`Toaster` 와 같은 자리).
//
// 배경·Esc·포커스 가둠·스크롤 잠금은 각 모달 안의 reka-ui 가 이미 처리한다.
// 그래서 여기서는 스택을 늘어놓고 닫힘만 받아 준다 — 직접 만든 키 리스너나
// inert 토글이 없다.
const { items, handleClosed } = useModal()
</script>

<template>
  <component
    :is="item.component"
    v-for="item in items"
    :key="item.id"
    v-bind="item.props"
    :open="true"
    @update:open="(open: boolean) => !open && handleClosed(item.id)"
    @close="() => handleClosed(item.id)"
  />
</template>
