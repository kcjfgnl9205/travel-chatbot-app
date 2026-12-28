import type { ResourceBody, ResourceField, ResourceRow } from '../model/types'

/** 폼은 모든 칸을 글자로 들고 있다 — `<input>`·`<Select>` 가 주는 값이 글자라서다. */
export type FormValues = Record<string, string>

/** 칸마다의 잘못된 이유. 비어 있으면 보낼 수 있다. */
export type FormErrors = Record<string, string>

/** 수정 폼의 처음 값. 없는 칸은 빈 글자가 된다. */
export function toFormValues(fields: ResourceField[], row: ResourceRow | null): FormValues {
  const values: FormValues = {}
  for (const field of fields) {
    const value = row?.[field.key]
    if (value === null || value === undefined) values[field.key] = ''
    else if (Array.isArray(value)) values[field.key] = value.join(', ')
    else if (field.type === 'json') values[field.key] = JSON.stringify(value, null, 2)
    else values[field.key] = String(value)
  }
  return values
}

/** 쉼표로 나눈 글자 목록 → 배열. 빈 조각은 버린다. */
function toList(raw: string): string[] {
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
}

/** 비우면 `null` 이 아니라 아예 빼고 보내는 칸 종류. */
const KEEPS_EMPTY = new Set(['number', 'boolean', 'enum'])

/** 적은 글자 → 서버가 받는 값. 칸 종류가 모양을 정한다. */
function toBodyValue(field: ResourceField, raw: string): unknown {
  if (field.type === 'number') return Number(raw)
  if (field.type === 'boolean') return raw === 'true'
  if (field.type === 'tags') return toList(raw)
  if (field.type === 'json') return JSON.parse(raw)
  return raw
}

/**
 * 폼 값 → 서버 본문.
 *
 * - 수정일 때 **바꿀 수 없는 칸은 아예 보내지 않는다** — 서버가 모르는 칸이라며 400 을 준다.
 * - 비운 칸은 `null` 로 보내 지운다. 다만 **숫자 칸은 빼고 보낸다** — 기본값이 있는
 *   `sortOrder` 를 `null` 로 보내면 거절당한다.
 */
export function toResourceBody(
  fields: ResourceField[],
  values: FormValues,
  mode: 'create' | 'edit',
): ResourceBody {
  const body: ResourceBody = {}
  for (const field of fields) {
    if (mode === 'edit' && field.immutable) continue

    const raw = (values[field.key] ?? '').trim()
    if (!raw) {
      // 숫자·참거짓·고른 값은 서버에 기본값이 있거나 꼭 있어야 하는 칸이다 —
      // `null` 로 보내면 거절당한다. 비워 둔다는 뜻으로 아예 빼고 보낸다.
      // 다만 서버가 null 을 받는 칸(`clearable`)을 고치다 비웠으면 지운다는 뜻이다.
      const cleared = mode === 'edit' && field.clearable
      if (cleared || !KEEPS_EMPTY.has(field.type)) body[field.key] = null
      continue
    }
    body[field.key] = toBodyValue(field, raw)
  }
  return body
}

/** 적은 글자가 JSON 으로 읽히나. `toResourceBody` 가 파싱하기 전에 여기서 걸러 낸다. */
function isJson(raw: string): boolean {
  try {
    JSON.parse(raw)
    return true
  } catch {
    return false
  }
}

/** 이 칸이 잘못됐다면 그 이유. 괜찮으면 빈 글자. */
function problemOf(field: ResourceField, raw: string): string {
  if (field.required && !raw) return '꼭 적어야 합니다.'
  if (!raw) return ''
  if (field.type === 'number' && !Number.isFinite(Number(raw))) return '숫자만 적습니다.'
  if (field.type === 'json' && !isJson(raw)) return 'JSON 모양이 아닙니다.'
  return ''
}

/** 보내기 전 확인. 서버도 칸마다 이유를 주지만, 먼저 알려 주는 쪽이 빠르다. */
export function validateResourceForm(
  fields: ResourceField[],
  values: FormValues,
  mode: 'create' | 'edit',
): FormErrors {
  const errors: FormErrors = {}
  for (const field of fields) {
    if (mode === 'edit' && field.immutable) continue

    const problem = problemOf(field, (values[field.key] ?? '').trim())
    if (problem) errors[field.key] = problem
  }
  return errors
}
