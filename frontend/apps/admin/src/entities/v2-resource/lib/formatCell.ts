import { formatDateTime } from '@/shared/lib'

import type { ResourceColumn, ResourceRow } from '../model/types'

/** 값이 없는 칸은 표 전체에서 같은 글자로 보인다. */
const EMPTY = '—'

/**
 * 표 한 칸을 글자로 만든다. 행 모양이 표마다 달라 화면이 설정(`format`)만 보고 그린다.
 *
 * - `datetime` UTC 시각을 한국 시간으로
 * - `list` 문자열 배열을 쉼표로 (지역 별칭)
 */
export function formatResourceCell(column: ResourceColumn, row: ResourceRow): string {
  const value = row[column.key]
  if (value === null || value === undefined || value === '') return EMPTY

  if (column.labels) return column.labels[String(value)] ?? String(value)
  if (column.format === 'datetime') return formatDateTime(String(value))
  if (column.format === 'list') {
    if (!Array.isArray(value)) return String(value)
    return value.length ? value.join(', ') : EMPTY
  }
  return String(value)
}
