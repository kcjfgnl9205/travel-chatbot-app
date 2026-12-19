/**
 * Single place that turns a backend error payload into something the UI can use.
 *
 * `openapi-fetch` hands the parsed response body back as `error`, so its shape is
 * whatever envelope the backend sends. Per `rules/60` that envelope is parsed
 * **here only** — components never read the raw body.
 *
 * The parser is deliberately defensive: the backend error catalogue is not fixed
 * yet, so it accepts the shapes teams usually ship and degrades to a plain string.
 * Narrow it down once the envelope is agreed.
 */

export interface ApiErrorInfo {
  /** HTTP status; `0` when the request never got a response (network/abort). */
  status: number
  /** Backend error code, when the envelope carries one. */
  code?: string
  /** Always an array — validation failures commonly return several messages. */
  messages: string[]
}

// 명세에 본문 없이 상태 코드만 선언된 실패가 많아서, 서버 문구가 없을 때 보여 줄 문장.
const STATUS_MESSAGES: Record<number, string> = {
  401: '로그인이 필요합니다.',
  403: '이 작업을 할 권한이 없습니다.',
  404: '찾는 데이터가 없습니다.',
  429: '요청이 너무 많습니다. 잠시 뒤 다시 시도해 주세요.',
  503: '서버를 잠시 쓸 수 없습니다. 잠시 뒤 다시 시도해 주세요.',
}

function fallbackMessage(status: number): string {
  return STATUS_MESSAGES[status] ?? `요청을 처리하지 못했습니다. (${status})`
}

export class ApiError extends Error implements ApiErrorInfo {
  readonly status: number
  readonly code?: string
  readonly messages: string[]

  constructor({ status, code, messages }: ApiErrorInfo) {
    super(messages[0] ?? fallbackMessage(status))
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.messages = messages
  }
}

function asMessages(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(asMessages)
  if (isRecord(value) && typeof value.message === 'string') return [value.message]
  return []
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * Normalize anything a failed request produced into an `ApiError`.
 * Pass the `error` from `openapi-fetch` plus the HTTP status when you have it.
 */
export function toApiError(error: unknown, status = 0): ApiError {
  if (error instanceof ApiError) return error

  if (error instanceof Error) {
    return new ApiError({ status, messages: [error.message] })
  }

  if (isRecord(error)) {
    const messages = [
      ...asMessages(error.message),
      ...asMessages(error.messages),
      ...asMessages(error.errors),
      ...asMessages(error.detail),
    ]
    const code = typeof error.code === 'string' ? error.code : undefined

    return new ApiError({
      status,
      code,
      messages: messages.length > 0 ? messages : [fallbackMessage(status)],
    })
  }

  const messages = asMessages(error)
  return new ApiError({
    status,
    messages: messages.length > 0 ? messages : [fallbackMessage(status)],
  })
}
