import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  authMiddleware,
  resetApiInterceptors,
  setApiErrorHandler,
  setAuthTokenProvider,
  setUnauthorizedHandler,
  skipErrorToast,
} from './middleware'

// The middleware is exercised directly: openapi-fetch only ever calls these two
// hooks, so there is no need to stand up a real client and mock fetch.
function runOnRequest(request: Request) {
  return authMiddleware.onRequest?.({ request } as never)
}

function runOnResponse(status: number, body?: unknown, headers?: HeadersInit) {
  const response =
    body === undefined
      ? new Response(null, { status })
      : new Response(JSON.stringify(body), {
          status,
          headers: { 'content-type': 'application/json' },
        })
  const request = new Request('https://example.test/users', { headers })
  return authMiddleware.onResponse?.({ request, response } as never)
}

describe('authMiddleware', () => {
  afterEach(() => {
    resetApiInterceptors()
  })

  it('sends no Authorization header until a provider is wired', async () => {
    const request = new Request('https://example.test/users')
    await runOnRequest(request)
    expect(request.headers.get('Authorization')).toBeNull()
  })

  it('attaches the token from the registered provider', async () => {
    setAuthTokenProvider(() => 'abc123')
    const request = new Request('https://example.test/users')
    await runOnRequest(request)
    expect(request.headers.get('Authorization')).toBe('Bearer abc123')
  })

  it('omits the header while the provider returns nothing', async () => {
    setAuthTokenProvider(() => null)
    const request = new Request('https://example.test/users')
    await runOnRequest(request)
    expect(request.headers.get('Authorization')).toBeNull()
  })

  it('calls the unauthorized handler on 401', async () => {
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    await runOnResponse(401)
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })

  it('leaves other statuses alone', async () => {
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    await runOnResponse(500)
    await runOnResponse(200)
    expect(onUnauthorized).not.toHaveBeenCalled()
  })
})

describe('에러 토스트 소유', () => {
  afterEach(() => {
    resetApiInterceptors()
  })

  it('핸들러를 연결하기 전에는 아무것도 하지 않는다', async () => {
    await expect(runOnResponse(500, { message: '서버 오류' })).resolves.toBeUndefined()
  })

  it('실패 응답의 메시지를 핸들러에 넘긴다', async () => {
    const onError = vi.fn()
    setApiErrorHandler(onError)

    await runOnResponse(422, { message: '이름을 입력하세요' })

    expect(onError).toHaveBeenCalledTimes(1)
    const error = onError.mock.calls[0]![0]
    expect(error.status).toBe(422)
    expect(error.messages).toEqual(['이름을 입력하세요'])
  })

  it('성공 응답에는 토스트를 띄우지 않는다', async () => {
    const onError = vi.fn()
    setApiErrorHandler(onError)

    await runOnResponse(200, { id: 1 })

    expect(onError).not.toHaveBeenCalled()
  })

  it('skipErrorToast 헤더가 붙으면 건너뛴다', async () => {
    const onError = vi.fn()
    setApiErrorHandler(onError)

    await runOnResponse(500, { message: '서버 오류' }, skipErrorToast)

    expect(onError).not.toHaveBeenCalled()
  })

  it('본문을 소비하지 않는다 — 호출부가 에러를 그대로 읽을 수 있다', async () => {
    setApiErrorHandler(() => {})
    const response = new Response(JSON.stringify({ message: '서버 오류' }), {
      status: 500,
      headers: { 'content-type': 'application/json' },
    })
    const request = new Request('https://example.test/users')

    await authMiddleware.onResponse?.({ request, response } as never)

    await expect(response.json()).resolves.toEqual({ message: '서버 오류' })
  })

  it('본문이 JSON 이 아니어도 상태 코드로 메시지를 만든다', async () => {
    const onError = vi.fn()
    setApiErrorHandler(onError)

    const response = new Response('<html>502</html>', { status: 502 })
    const request = new Request('https://example.test/users')
    await authMiddleware.onResponse?.({ request, response } as never)

    expect(onError).toHaveBeenCalledTimes(1)
    expect(onError.mock.calls[0]![0].status).toBe(502)
  })
})
