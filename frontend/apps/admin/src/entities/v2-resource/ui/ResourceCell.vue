<script setup lang="ts">
import { computed } from 'vue'

import { formatResourceCell } from '../lib/formatCell'

import type { ResourceColumn, ResourceRow } from '../model/types'

interface Props {
  column: ResourceColumn
  row: ResourceRow
}

const props = defineProps<Props>()

const text = computed(() => {
  const { nameKey, withValue, key } = props.column
  const name = nameKey ? props.row[nameKey] : null
  if (typeof name !== 'string' || !name) return formatResourceCell(props.column, props.row)
  return withValue ? `${name} (${String(props.row[key])})` : name
})
</script>

<template>
  <span :class="column.format === 'code' ? 'font-mono text-xs text-slate-600' : ''">
    {{ text }}
  </span>
</template>
