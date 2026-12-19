import { toApiError, type ApiError } from './errors'

import type { Middleware } from 'openapi-fetch'

/**
 * Central request/response interceptor for the typed API client (`rules/60`).
 *
 * The middleware owns *how* the token is attached and *when* a session ends, but
 * not *where* those come from — the app wires that in `app/providers`, so this
 * module stays free of any store/router import and works in every app.
 *
 * 에러 토스트도 **여기 한 곳**이 소유한다(`rules/60`). 호출부는 비즈니스 분기만 하고
 * 토스트 코드를 베끼지 않는다. 다만 띄우는 방법은 앱이 정하므로(디자인시스템 import 금지)
 * `setApiErrorHandler` 로 주입받는다.
 */

type TokenProvider = () => string | null | undefined
type UnauthorizedHandler = () => void | Promise<void>
type ApiErrorHandler = (error: ApiError) => void

/**
 * 이 헤더가 붙은 요청은 중앙 토스트를 건너뛴다 — 에러를 화면 안에 인라인으로
 * 보여 주는 경우. `apiClient.GET('/users', { headers: skipErrorToast })` 처럼 쓴다.
 */
export const SKIP_ERROR_TOAST_HEADER = 'x-skip-error-toast'
export const skipErrorToast: Readonly<Record<string, string>> = Object.freeze({
  [SKIP_ERROR_TOAST_HEADER]: '1',
})

const noToken: TokenProvider = () => null
const noop: UnauthorizedHandler = () => {}
const noErrorHandler: ApiErrorHandler = () => {}

let getToken: TokenProvider = noToken
let handleUnauthorized: UnauthorizedHandler = noop
let handleApiError: ApiErrorHandler = noErrorHandler

/** Tell the client how to read the current session token (e.g. from the auth store). */
export function setAuthTokenProvider(provider: TokenProvider): void {
  getToken = provider
}

/** React to a 401 — typically: end the session and send the user to the login page. */
export function setUnauthorizedHandler(handler: UnauthorizedHandler): void {
  handleUnauthorized = handler
}

/**
 * 실패 응답을 사용자에게 알리는 방법을 정한다 — 보통 `app/providers` 에서 토스트를 연결한다.
 * 연결하지 않으면 아무것도 띄우지 않는다.
 */
export function setApiErrorHandler(handler: ApiErrorHandler): void {
  handleApiError = handler
}

/** 모든 연결을 끊는다. 주로 테스트와 정리용. */
export function resetApiInterceptors(): void {
  getToken = noToken
  handleUnauthorized = noop
  handleApiError = noErrorHandler
}

export const authMiddleware: Middleware = {
  onRequest({ request }) {
    const token = getToken()
    if (token) request.headers.set('Authorization', `Bearer ${token}`)
    return request
  },

  async onResponse({ request, response }) {
    if (response.status === 401) await handleUnauthorized()

    if (!response.ok && request.headers.get(SKIP_ERROR_TOAST_HEADER) !== '1') {
      // 본문은 한 번만 읽을 수 있다. 원본을 소비하면 openapi-fetch 가 `error` 를
      // 파싱하지 못하므로 복제본에서 읽는다.
      const body: unknown = await response
        .clone()
        .json()
        .catch(() => undefined)
      handleApiError(toApiError(body, response.status))
    }

    // 아무것도 반환하지 않는다: 응답은 그대로 통과시킨다.
    return undefined
  },
}
