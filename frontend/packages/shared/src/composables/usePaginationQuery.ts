import { computed, toValue } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { clampPage, getTotalPages } from '../lib/pagination'

import type { ComputedRef, MaybeRefOrGetter } from 'vue'

export interface UsePaginationQueryOptions {
  /** 전체 항목 수. 서버가 준 total 을 ref/getter 로 넘겨도 된다. */
  total: MaybeRefOrGetter<number>
  /** 주소에 `size` 가 없을 때 쓰는 쪽당 개수. 기본 10. */
  defaultPageSize?: number
  /**
   * 주소로 받아들일 쪽당 개수 목록. 기본 `[10, 20, 50, 100]`.
   * 목록 밖 값(`?size=99999`)은 기본값으로 떨어진다 — 주소는 사용자가 아무 값이나 넣을 수
   * 있는 입력이라, 그대로 믿고 서버에 넘기면 한 번에 전부 긁는 요청이 된다(`rules/80`).
   */
  pageSizeOptions?: number[]
  /** 쪽 번호 파라미터 이름. 기본 `page` — 한 화면에 목록이 둘이면 서로 다르게 준다. */
  pageKey?: string
  /** 쪽당 개수 파라미터 이름. 기본 `size`. */
  sizeKey?: string
  /**
   * 기록 방식. 기본 `push` 라 뒤로가기로 직전 페이지로 돌아간다.
   * 목록이 화면의 곁다리라 히스토리를 더럽히고 싶지 않으면 `replace`.
   */
  mode?: 'push' | 'replace'
}

export interface UsePaginationQueryReturn {
  /** 현재 쪽. **1부터 시작**하고 항상 1..totalPages 안이다. */
  page: ComputedRef<number>
  /** 쪽당 개수. 주소의 `size` 를 따르고, 없거나 이상하면 기본값이다. */
  pageSize: ComputedRef<number>
  /** 주소로 받아들이는 쪽당 개수 목록 — 선택 UI 를 그릴 때 그대로 쓴다. */
  pageSizeOptions: number[]
  totalPages: ComputedRef<number>
  /** 0-based 시작 위치. 클라이언트 slice 나 서버 offset 에 그대로 쓴다. */
  offset: ComputedRef<number>
  setPage: (page: number) => void
  /** 쪽당 개수를 바꾼다. 보던 쪽 번호는 다른 자리를 가리키게 되므로 1쪽으로 되돌린다. */
  setPageSize: (size: number) => void
}

/** 같은 키가 여러 번 오면(`?page=2&page=5`) vue-router 가 배열로 준다 — 첫 값만 본다. */
function firstValue(raw: unknown): string | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw
  return typeof value === 'string' ? value : undefined
}

/**
 * 페이지 상태를 **주소(쿼리 파라미터)에 둔다** — 새로고침·뒤로가기·링크 공유가 그대로
 * 되고, 같은 값을 컴포넌트 ref 와 URL 두 곳에 두어 어긋나는 일이 없다.
 *
 * 주소는 `?page=2&size=20` 모양이다. **기본값일 때는 파라미터를 지운다** — `?page=1` 과
 * 아무것도 없는 주소가 같은 화면인데 둘 다 돌아다니면 링크가 두 벌이 된다.
 *
 * ```ts
 * const { page, pageSize, offset, totalPages, setPage, setPageSize } =
 *   usePaginationQuery({ total })
 * ```
 *
 * `?page=`·`?size=` 는 사용자가 아무 값이나 넣을 수 있는 입력이라 읽을 때마다 걸러 낸다
 * (`abc`·`0` → 1쪽, `999` → 마지막 쪽, 목록에 없는 `size` → 기본값).
 *
 * 주의: 목록이 줄어 현재 쪽이 범위를 넘으면 읽는 값은 마지막 쪽으로 당겨지지만 **주소는
 * 그대로 남는다.** 다음 `setPage` 때 정리된다 — 읽기만으로 주소를 고치면 사용자가 누르지
 * 않은 이동이 히스토리에 쌓인다.
 */
export function usePaginationQuery(options: UsePaginationQueryOptions): UsePaginationQueryReturn {
  const {
    total,
    defaultPageSize = 10,
    pageSizeOptions: sizeOptions = [10, 20, 50, 100],
    pageKey = 'page',
    sizeKey = 'size',
    mode = 'push',
  } = options

  // 기본값은 주소에 적히지 않아도 쓸 수 있어야 하므로 목록에 함께 둔다.
  const pageSizeOptions = [...new Set([defaultPageSize, ...sizeOptions])].sort((a, b) => a - b)

  const route = useRoute()
  const router = useRouter()

  const pageSize = computed(() => {
    const value = Math.trunc(Number(firstValue(route.query[sizeKey])))
    return pageSizeOptions.includes(value) ? value : defaultPageSize
  })

  const totalPages = computed(() => getTotalPages(toValue(total), pageSize.value))

  const page = computed(() => clampPage(Number(firstValue(route.query[pageKey])), totalPages.value))

  const offset = computed(() => (page.value - 1) * pageSize.value)

  function setPage(next: number) {
    const target = clampPage(next, totalPages.value)
    if (target === page.value) return

    const query = { ...route.query }
    if (target === 1) delete query[pageKey]
    else query[pageKey] = String(target)

    void router[mode]({ query })
  }

  function setPageSize(next: number) {
    const wanted = Math.trunc(next)
    const target = pageSizeOptions.includes(wanted) ? wanted : defaultPageSize
    if (target === pageSize.value) return

    const query = { ...route.query }
    if (target === defaultPageSize) delete query[sizeKey]
    else query[sizeKey] = String(target)

    // 쪽당 개수가 바뀌면 보던 쪽 번호는 다른 자리를 가리킨다 — 1쪽으로 되돌린다.
    delete query[pageKey]

    void router[mode]({ query })
  }

  return { page, pageSize, pageSizeOptions, totalPages, offset, setPage, setPageSize }
}
