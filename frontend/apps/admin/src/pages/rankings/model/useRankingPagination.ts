import { computed, ref, watch } from 'vue'

import type { PeriodQuery } from '@/entities/analytics'
import { usePaginationQuery } from '@/shared/ui'

/**
 * 순위 표 네 개가 같은 방식으로 쪽을 넘긴다: 쪽·개수는 주소에, 전체 개수는 응답에서 받는다.
 * 전체 개수를 ref 로 따로 두는 이유는 다음 쪽을 받는 동안 0 이 되어 1쪽으로 튀지 않게 하려는 것.
 */
export function useRankingPagination(period: () => PeriodQuery) {
  const total = ref(0)
  const { page, pageSize, pageSizeOptions, totalPages, offset, setPage, setPageSize } =
    usePaginationQuery({ total, defaultPageSize: 20, pageSizeOptions: [20, 50, 100] })

  const query = computed(() => ({
    ...period(),
    page: String(page.value),
    pageSize: String(pageSize.value),
  }))

  // 기간이 바뀌면 보던 쪽 번호는 다른 결과를 가리키므로 첫 쪽으로 돌린다.
  watch(period, () => setPage(1), { deep: true })

  function syncTotal(value: number | undefined) {
    if (value !== undefined) total.value = value
  }

  const bar = computed(() => ({
    page: page.value,
    totalPages: totalPages.value,
    pageSize: pageSize.value,
    pageSizeOptions,
    total: total.value,
  }))

  const rankOf = (index: number) => offset.value + index + 1

  return { query, bar, rankOf, syncTotal, setPage, setPageSize }
}
