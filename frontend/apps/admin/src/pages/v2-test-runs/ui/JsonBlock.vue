<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  title: string
  value: unknown
  /** 처음부터 펼쳐 둘까 */
  open?: boolean
}

const props = withDefaults(defineProps<Props>(), { open: false })

const text = computed(() => JSON.stringify(props.value ?? null, null, 2))
</script>

<template>
  <!-- 접기·펼치기는 <details> 가 키보드까지 알아서 한다 — 직접 상태를 들지 않는다. -->
  <details :open="open" class="rounded-xl border border-slate-200/70">
    <summary
      class="cursor-pointer rounded-xl px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
    >
      {{ title }}
    </summary>
    <pre
      class="overflow-x-auto border-t border-slate-200/70 px-4 py-3 font-mono text-xs text-slate-600"
      >{{ text }}</pre
    >
  </details>
</template>
