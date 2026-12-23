import type { ResourceBody, ResourceField, ResourceRow } from '@/entities/v2-resource'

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
      if (field.type !== 'number') body[field.key] = null
      continue
    }
    if (field.type === 'number') body[field.key] = Number(raw)
    else if (field.type === 'tags') body[field.key] = toList(raw)
    else body[field.key] = raw
  }
  return body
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

    const raw = (values[field.key] ?? '').trim()
    if (field.required && !raw) errors[field.key] = '꼭 적어야 합니다.'
    else if (raw && field.type === 'number' && !Number.isFinite(Number(raw))) {
      errors[field.key] = '숫자만 적습니다.'
    }
  }
  return errors
}
