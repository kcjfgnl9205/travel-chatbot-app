<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import {
  V2_RESOURCES,
  ResourceCell,
  toServerFilters,
  useV2ResourceListQuery,
  type ResourceRow,
  type V2ResourceKey,
} from '@/entities/v2-resource'
import { RegionTagsModal } from '@/features/v2-place-edit'
import { ResourceFormModal, useV2ResourceMutations } from '@/features/v2-resource-edit'
import { formatNumber } from '@/shared/lib'
import {
  AsyncContent,
  Button,
  Card,
  DataTable,
  PaginationBar,
  useModal,
  usePaginationQuery,
  useToast,
  type DataTableColumn,
} from '@/shared/ui'

import ResourceFilters, { type ResourceFilterValue } from './ResourceFilters.vue'

interface Props {
  /** 어떤 표인지. 라우트가 넘긴다(`pages/v2-resource/index.ts`). */
  resourceKey: V2ResourceKey
}

const props = defineProps<Props>()
const config = computed(() => V2_RESOURCES[props.resourceKey])

const filters = ref<ResourceFilterValue>({})
// 다른 표로 옮기면 조건이 그 표에 없는 칸일 수 있다 — 비우고 시작한다.
watch(
  () => props.resourceKey,
  () => {
    filters.value = {}
  },
)

const total = ref(0)
const { page, pageSize, pageSizeOptions, totalPages, setPage, setPageSize } = usePaginationQuery({
  total,
  defaultPageSize: 20,
  pageSizeOptions: [20, 50, 100],
})

/** 빈 칸은 보내지 않는다 — `?level=` 는 서버에서 "없는 단계" 가 된다. */
const query = computed(() => ({
  ...toServerFilters(config.value.filters, filters.value),
  page: String(page.value),
  pageSize: String(pageSize.value),
}))

const { data, isPending, error, refetch } = useV2ResourceListQuery(config, query)

watch(
  () => data.value?.pagination.total,
  (value) => {
    if (value !== undefined) total.value = value
  },
  { immediate: true },
)
watch(filters, () => setPage(1), { deep: true })

// 그 표에 열린 동작만 그린다 — 봇이 남긴 기록은 보기만 된다(설계서 17장).
const canEdit = computed(() => config.value.ops === 'full')
const canRemove = computed(() => config.value.ops !== 'read')

const columns = computed<DataTableColumn[]>(() =>
  canRemove.value
    ? [
        ...config.value.columns,
        { key: 'actions', label: '관리', align: 'right', class: 'whitespace-nowrap' },
      ]
    : config.value.columns,
)

const modal = useModal()
const toast = useToast()
const { remove } = useV2ResourceMutations(config)

const openForm = (row: ResourceRow | null) =>
  modal.open(ResourceFormModal, { config: config.value, row }, { once: false })

/** 지역에만 있는 것. 태그는 딴 표(`v2_region_tags`)라 폼이 아니라 창을 따로 연다. */
const openRegionTags = (row: ResourceRow) =>
  modal.open(
    RegionTagsModal,
    { regionId: Number(row.id), regionName: String(row.name) },
    { once: false },
  )

async function removeRow(row: ResourceRow) {
  const idKey = config.value.idKey
  if (!idKey) return
  const name = String(row[config.value.titleKey] ?? row[idKey])
  const ok = await modal.confirm({
    title: `'${name}'을(를) 지울까요?`,
    description: '장소나 태그가 이 줄을 가리키고 있으면 서버가 막습니다.',
    confirmText: '지우기',
    variant: 'danger',
  })
  if (!ok) return
  try {
    await remove.mutateAsync(String(row[idKey]))
    toast.success(`'${name}'을(를) 지웠습니다.`)
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}

const description = computed(
  () => `${config.value.description} (총 ${formatNumber(total.value)}개)`,
)
const actionClass =
  'rounded-md px-2 py-1 text-sm font-medium text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none'
</script>

<template>
  <Card :title="config.label" :description="description">
    <template v-if="canEdit" #actions>
      <Button size="sm" @click="openForm(null)">등록</Button>
    </template>

    <div class="space-y-5">
      <ResourceFilters v-model="filters" :config="config" />

      <AsyncContent
        :loading="isPending"
        :error="error"
        :empty="data?.items.length === 0"
        empty-text="조건에 맞는 줄이 없습니다."
        :skeleton-rows="8"
        @retry="refetch()"
      >
        <DataTable
          v-if="data"
          :columns="columns"
          :rows="data.items"
          :row-key="config.idKey ?? undefined"
          :caption="`${config.label} 목록`"
        >
          <template v-for="column in config.columns" :key="column.key" #[column.key]="{ row }">
            <ResourceCell :column="column" :row="row" />
          </template>

          <template #actions="{ row }">
            <button
              v-if="resourceKey === 'regions'"
              type="button"
              :class="actionClass"
              @click="openRegionTags(row)"
            >
              태그
            </button>
            <button v-if="canEdit" type="button" :class="actionClass" @click="openForm(row)">
              고치기
            </button>
            <button
              type="button"
              :class="actionClass"
              :disabled="remove.isPending.value"
              @click="removeRow(row)"
            >
              지우기
            </button>
          </template>
        </DataTable>
      </AsyncContent>

      <PaginationBar
        :page="page"
        :total-pages="totalPages"
        :page-size="pageSize"
        :page-size-options="pageSizeOptions"
        :total="total"
        @update:page="setPage"
        @update:page-size="setPageSize"
      />
    </div>
  </Card>
</template>
