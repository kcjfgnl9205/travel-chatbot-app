import { useMutation } from '@tanstack/vue-query'

import { ApiError, apiClient, skipErrorToast, toApiError } from '@/shared/api'
import type { components } from '@/shared/api'
import { useAuthStore } from '@/shared/stores'

export type LoginBody = components['schemas']['LoginBody']

// 명세가 401·429 에 본문을 선언하지 않아 서버 문구가 없다 — 상태 코드로 문구를 고른다.
const STATUS_MESSAGES: Record<number, string> = {
  401: '이메일 또는 비밀번호가 올바르지 않습니다.',
  429: '로그인 시도가 너무 많습니다. 잠시 뒤 다시 시도해 주세요.',
}

/**
 * 관리자 로그인. 성공하면 토큰과 계정을 세션 스토어에 넣는다 — 이후 요청은
 * 미들웨어가 `Authorization: Bearer` 로 붙인다.
 */
export function useLoginMutation() {
  const auth = useAuthStore()

  return useMutation({
    mutationFn: async (body: LoginBody) => {
      // 실패 문구를 폼 안에 보여 주므로 중앙 토스트는 건너뛴다.
      const { data, error, response } = await apiClient.POST('/api/v1/auth/login', {
        body,
        headers: skipErrorToast,
      })
      if (!data) {
        const message = STATUS_MESSAGES[response.status]
        throw message
          ? new ApiError({ status: response.status, messages: [message] })
          : toApiError(error, response.status)
      }
      // user 계정도 토큰은 받지만 관리 API 는 전부 403 이다 — 들여보내지 않는다.
      if (data.account.role !== 'admin') {
        throw new ApiError({ status: 403, messages: ['관리자 계정만 로그인할 수 있습니다.'] })
      }
      auth.setSession({ token: data.accessToken, user: data.account })
      return data
    },
  })
}
