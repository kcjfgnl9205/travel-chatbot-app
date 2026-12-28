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

export class ApiError extends Error implements ApiErrorInfo {
  readonly status: number
  readonly code?: string
  readonly messages: string[]

  constructor({ status, code, messages }: ApiErrorInfo) {
    super(messages[0] ?? `Request failed with status ${status}`)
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
      messages: messages.length > 0 ? messages : [`Request failed with status ${status}`],
    })
  }

  return new ApiError({ status, messages: asMessages(error) })
}
