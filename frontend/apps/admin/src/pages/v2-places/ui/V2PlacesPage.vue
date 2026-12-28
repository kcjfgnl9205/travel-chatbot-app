<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import {
  VERIFY_STATUS_LABELS,
  kakaoPlaceUrl,
  usePlacesQuery,
  verifyTone,
  type Place,
  type PlacesQuery,
} from '@/entities/v2-place'
import {
  FILL_LIMIT,
  PlaceFormModal,
  useEmbeddingMutations,
  useFillPlaceImages,
} from '@/features/v2-place-edit'
import { AppRoute } from '@/shared/config/routes'
import { formatNumber } from '@/shared/lib'
import {
  AsyncContent,
  Badge,
  Button,
  Card,
  DataTable,
  PaginationBar,
  useModal,
  usePaginationQuery,
  useToast,
  type DataTableColumn,
} from '@/shared/ui'

import PlaceFilters, { type PlaceFilterValue } from './PlaceFilters.vue'

const columns: DataTableColumn[] = [
  { key: 'id', label: 'id', align: 'right' },
  { key: 'imageUrl', label: '썸네일', class: 'whitespace-nowrap' },
  { key: 'name', label: '이름' },
  { key: 'category', label: '종류', class: 'whitespace-nowrap' },
  { key: 'regionName', label: '지역', class: 'whitespace-nowrap' },
  { key: 'priceLevel', label: '가격대', align: 'right' },
  { key: 'popularity', label: '인기도', align: 'right' },
  { key: 'verifyStatus', label: '검수', class: 'whitespace-nowrap' },
  { key: 'isActive', label: '추천', class: 'whitespace-nowrap' },
  { key: 'kakaoMap', label: '카카오맵', class: 'whitespace-nowrap' },
]

const filters = ref<PlaceFilterValue>({})
const total = ref(0)
const { page, pageSize, pageSizeOptions, totalPages, setPage, setPageSize } = usePaginationQuery({
  total,
  defaultPageSize: 20,
  pageSizeOptions: [20, 50, 100],
})

/** 빈 칸은 보내지 않는다 — `?category=` 는 서버에서 "없는 종류" 가 된다. */
const query = computed<PlacesQuery>(() => {
  const picked: Record<string, string> = {}
  for (const [key, value] of Object.entries(filters.value)) {
    if (value) picked[key] = value
  }
  return { ...picked, page: String(page.value), pageSize: String(pageSize.value) } as PlacesQuery
})

const { data, isPending, error, refetch } = usePlacesQuery(query)

watch(
  () => data.value?.pagination.total,
  (value) => {
    if (value !== undefined) total.value = value
  },
  { immediate: true },
)
watch(filters, () => setPage(1), { deep: true })

const router = useRouter()
const modal = useModal()
const toast = useToast()
const { fillEmbeddings } = useEmbeddingMutations()

const images = useFillPlaceImages()

/** 지역을 골라 뒀으면 그 지역만 찾는다. 다시 누르면 지금 묶음까지만 하고 멈춘다. */
async function fillImages() {
  if (images.running.value) return images.stop()
  try {
    await images.run(filters.value.regionId)
    const missed = images.missing.value
      ? ` 못 찾은 ${images.missing.value}곳은 "썸네일이 있나 → 아니오"로 모아 볼 수 있습니다.`
      : ''
    toast.success(`사진 ${images.filled.value}개를 찾았습니다.${missed}`)
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}

const openForm = () => modal.open(PlaceFormModal, { place: null }, { once: false })

const openDetail = (place: Place) =>
  router.push({ path: AppRoute.V2PlaceDetail.replace(':id', String(place.id)) })

async function fill() {
  try {
    const result = await fillEmbeddings.mutateAsync()
    const failed = result.failed.length ? `, 실패 ${result.failed.length}개` : ''
    toast.success(
      `임베딩 ${result.done.length}개를 만들었습니다 (남은 ${result.remaining}개${failed}).`,
    )
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}

const description = computed(
  () => `추천 대상 장소 (총 ${formatNumber(total.value)}개). 줄을 누르면 상세로 갑니다.`,
)
</script>

<template>
  <Card title="장소" :description="description">
    <template #actions>
      <Button size="sm" variant="secondary" @click="fillImages">
        {{
          images.running.value
            ? `멈추기 (찾음 ${images.filled.value} · 없음 ${images.missing.value})`
            : filters.regionId
              ? '이 지역 사진 채우기'
              : '사진 채우기'
        }}
      </Button>
      <Button
        size="sm"
        variant="secondary"
        :disabled="fillEmbeddings.isPending.value"
        @click="fill"
      >
        {{ fillEmbeddings.isPending.value ? '만드는 중…' : `임베딩 채우기 (${FILL_LIMIT}개씩)` }}
      </Button>
      <Button size="sm" @click="openForm">등록</Button>
    </template>

    <div class="space-y-5">
      <PlaceFilters v-model="filters" />

      <AsyncContent
        :loading="isPending"
        :error="error"
        :empty="data?.items.length === 0"
        empty-text="조건에 맞는 장소가 없습니다."
        :skeleton-rows="8"
        @retry="refetch()"
      >
        <DataTable
          v-if="data"
          :columns="columns"
          :rows="data.items"
          row-key="id"
          caption="장소 목록"
          clickable-rows
          @row-click="openDetail"
        >
          <template #imageUrl="{ row }">
            <!-- 이름이 바로 옆에 있어 사진은 장식이다(alt=""). -->
            <img
              v-if="row.imageUrl"
              :src="row.imageUrl"
              alt=""
              loading="lazy"
              class="h-10 w-10 rounded-lg bg-slate-100 object-cover"
            />
            <span v-else class="text-xs text-slate-400">없음</span>
          </template>
          <template #category="{ row }">
            {{ row.categoryName ?? row.category }}
          </template>
          <template #regionName="{ row }">{{ row.regionName ?? `#${row.regionId}` }}</template>
          <template #kakaoMap="{ row }">
            <!-- 줄을 누르면 우리 상세로 가므로, 링크를 누른 것은 줄까지 번지지 않게 막는다. -->
            <a
              v-if="kakaoPlaceUrl(row)"
              :href="kakaoPlaceUrl(row) ?? undefined"
              target="_blank"
              rel="noopener noreferrer"
              :aria-label="`${row.name} 카카오맵에서 보기`"
              class="text-sm text-slate-700 underline"
              @click.stop
              @keydown.stop
            >
              보기
            </a>
            <span v-else class="text-slate-400">—</span>
          </template>
          <template #popularity="{ row }">{{ row.popularity.toFixed(2) }}</template>
          <template #verifyStatus="{ row }">
            <Badge size="sm" :variant="verifyTone(row.verifyStatus)">
              {{ VERIFY_STATUS_LABELS[row.verifyStatus] ?? row.verifyStatus }}
            </Badge>
          </template>
          <template #isActive="{ row }">
            <span :class="row.isActive ? 'text-slate-700' : 'text-rose-600'">
              {{ row.isActive ? '쓴다' : '뺐다' }}
            </span>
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
