import { ApiError } from '@/shared/api'

import type { QueryClientConfig } from '@tanstack/vue-query'

/** 한 번 받은 값을 "새것" 으로 보는 시간. 등록·수정·삭제는 무효화로 바로 새로 받는다. */
const STALE_TIME = 30_000

/**
 * 실패한 조회를 다시 부를지. 4xx 는 다시 불러도 같은 답이다(권한·잘못된 조건) —
 * 기본값(3번)이면 실패 한 번이 요청 네 번이 된다. 네트워크·5xx 만 한 번 더 부른다.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false
  return failureCount < 1
}

/**
 * 앱 전체 조회 기본값. TanStack Query 기본값은 "받자마자 묵은 값" 이라
 * 화면을 옮기거나 **창에 돌아올 때마다**(개발자 도구를 눌렀다 돌아와도) 떠 있는 조회를 전부
 * 다시 부른다. 관리 화면은 남이 고친 값을 초 단위로 볼 일이 없어 그 비용이 더 크다.
 */
export const queryClientConfig: QueryClientConfig = {
  defaultOptions: {
    queries: {
      staleTime: STALE_TIME,
      refetchOnWindowFocus: false,
      retry: shouldRetry,
    },
  },
}
