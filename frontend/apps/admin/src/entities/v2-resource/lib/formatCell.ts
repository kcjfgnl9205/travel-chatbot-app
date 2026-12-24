import { formatDateTime } from '@/shared/lib'

import type { ResourceColumn, ResourceRow } from '../model/types'

/** 값이 없는 칸은 표 전체에서 같은 글자로 보인다. */
const EMPTY = '—'

function formatList(value: unknown): string {
  if (!Array.isArray(value)) return String(value)
  return value.length ? value.join(', ') : EMPTY
}

const countryNames = new Intl.DisplayNames(['ko'], { type: 'region' })

/** 나라 코드(ISO 3166-1)를 한글 이름으로. 코드 꼴이 아니면 받은 글자를 그대로 둔다. */
export function formatCountry(value: unknown): string {
  try {
    return countryNames.of(String(value).toUpperCase()) ?? String(value)
  } catch {
    return String(value)
  }
}

/**
 * 칸 서식마다의 변환. `code` 는 글자는 그대로고 글꼴만 다르다(화면이 입힌다).
 */
const FORMATTERS: Record<NonNullable<ResourceColumn['format']>, (value: unknown) => string> = {
  datetime: (value) => formatDateTime(String(value)),
  list: formatList,
  code: (value) => String(value),
  bool: (value) => (value ? '예' : '아니오'),
  json: (value) => JSON.stringify(value),
  country: formatCountry,
}

/**
 * 표 한 칸을 글자로 만든다. 행 모양이 표마다 달라 화면이 설정만 보고 그린다.
 *
 * `false` 는 빈 값이 아니라서 걸러지지 않는다 — "아니오" 로 보여야 한다.
 */
export function formatResourceCell(column: ResourceColumn, row: ResourceRow): string {
  const value = row[column.key]
  if (value === null || value === undefined || value === '') return EMPTY

  if (column.labels) return column.labels[String(value)] ?? String(value)

  const format = column.format && FORMATTERS[column.format]
  return format ? format(value) : String(value)
}
