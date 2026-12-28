<script setup lang="ts">
import { computed } from 'vue'

import {
  ResourceCell,
  V2_RESOURCES,
  useV2ResourceListQuery,
  type ResourceRow,
} from '@/entities/v2-resource'
import { ResourceFormModal, useV2ResourceMutations } from '@/features/v2-resource-edit'
import {
  AsyncContent,
  Button,
  Card,
  DataTable,
  useModal,
  useToast,
  type DataTableColumn,
} from '@/shared/ui'

interface Props {
  placeId: number
  /** 장소 아래에 여러 줄로 붙는 표. */
  resourceKey: 'room-types' | 'place-links'
  /** 아직 등록할 수 없는 이유. 있으면 등록을 막고 이 말을 보여 준다. */
  blocked?: string
}

const props = withDefaults(defineProps<Props>(), { blocked: '' })

const config = computed(() => V2_RESOURCES[props.resourceKey])
const { data, isPending, error, refetch } = useV2ResourceListQuery(config, () => ({
  placeId: String(props.placeId),
  sort: 'id',
  pageSize: '100',
}))

const HIDDEN = new Set(['id', 'placeId'])
const shown = computed(() => config.value.columns.filter((column) => !HIDDEN.has(column.key)))
const columns = computed<DataTableColumn[]>(() => [
  ...shown.value,
  { key: 'actions', label: '관리', align: 'right', class: 'whitespace-nowrap' },
])

const modal = useModal()
const toast = useToast()
const { remove } = useV2ResourceMutations(config)

const openForm = (row: ResourceRow | null) =>
  modal.open(
    ResourceFormModal,
    { config: config.value, row, preset: { placeId: String(props.placeId) } },
    { once: false },
  )

async function removeRow(row: ResourceRow) {
  const name = String(row[config.value.titleKey] ?? row.id)
  const ok = await modal.confirm({
    title: `'${name}'을(를) 지울까요?`,
    confirmText: '지우기',
    variant: 'danger',
  })
  if (!ok) return
  try {
    await remove.mutateAsync(String(row.id))
    toast.success(`'${name}'을(를) 지웠습니다.`)
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}
</script>

<template>
  <Card :title="config.label" :description="blocked || config.description">
    <template #actions>
      <Button size="sm" variant="ghost" :disabled="Boolean(blocked)" @click="openForm(null)">
        등록
      </Button>
    </template>
    <AsyncContent
      :loading="isPending"
      :error="error"
      :empty="data?.items.length === 0"
      empty-text="아직 없습니다."
      :skeleton-rows="2"
      @retry="refetch()"
    >
      <DataTable
        v-if="data"
        :columns="columns"
        :rows="data.items"
        row-key="id"
        :caption="`${config.label} 목록`"
      >
        <template v-for="column in shown" :key="column.key" #[column.key]="{ row }">
          <ResourceCell :column="column" :row="row" />
        </template>
        <template #actions="{ row }">
          <Button size="sm" variant="ghost" @click="openForm(row)">고치기</Button>
          <Button
            size="sm"
            variant="ghost"
            :disabled="remove.isPending.value"
            @click="removeRow(row)"
          >
            지우기
          </Button>
        </template>
      </DataTable>
    </AsyncContent>
  </Card>
</template>
