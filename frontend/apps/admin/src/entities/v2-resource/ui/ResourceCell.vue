<script setup lang="ts">
import { computed } from 'vue'

import { useV2ResourceOptionsQuery } from '../api/useV2ResourceQueries'
import { formatResourceCell } from '../lib/formatCell'

import type { ResourceColumn, ResourceRow } from '../model/types'

interface Props {
  column: ResourceColumn
  row: ResourceRow
}

const props = defineProps<Props>()

// 다른 표에서 이름을 찾는 칸만 그 표를 부른다. 같은 표는 쿼리 키가 같아 줄마다 다시 받지 않는다.
const { data: options } = useV2ResourceOptionsQuery(() => props.column.labelsFrom ?? null)

const text = computed(() => {
  const value = props.row[props.column.key]
  const found = props.column.labelsFrom
    ? options.value?.find((option) => option.value === String(value))
    : undefined
  if (!found) return formatResourceCell(props.column, props.row)
  return props.column.withValue ? `${found.label} (${found.value})` : found.label
})
</script>

<template>
  <span :class="column.format === 'code' ? 'font-mono text-xs text-slate-600' : ''">
    {{ text }}
  </span>
</template>
