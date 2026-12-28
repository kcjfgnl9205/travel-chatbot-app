import type { ResourceField } from '../model/types'

/**
 * 다른 필터 값에 기대는 칸(`optionsFrom.queryFrom`)의 선택지 조회 조건을 지금 값으로 채운다.
 * 기대는 필터가 비어 있으면 그 조건은 넣지 않는다 — 고르기 전에는 전부 보여 준다.
 */
export function resolveFilterField(field: ResourceField, values: Record<string, string>) {
  const source = field.optionsFrom
  if (!source?.queryFrom) return field

  const query = { ...source.query }
  for (const [param, from] of Object.entries(source.queryFrom)) {
    if (values[from]) query[param] = values[from]
  }
  return { ...field, optionsFrom: { ...source, query } }
}

/**
 * 필터 하나를 바꾼 다음 값. 그 필터에 기대던 칸은 고른 값이 이제 선택지에 없을 수 있어 비운다.
 */
export function setFilterValue(
  fields: ResourceField[],
  values: Record<string, string>,
  change: { key: string; value: string },
): Record<string, string> {
  const next = { ...values, [change.key]: change.value }
  for (const field of fields) {
    const from = Object.values(field.optionsFrom?.queryFrom ?? {})
    if (from.includes(change.key)) next[field.key] = ''
  }
  return next
}

/** 서버로 보낼 조건. 빈 칸과 화면에서만 쓰는 필터(`localOnly`)는 뺀다. */
export function toServerFilters(
  fields: ResourceField[],
  values: Record<string, string>,
): Record<string, string> {
  const local = new Set(fields.filter((field) => field.localOnly).map((field) => field.key))
  return Object.fromEntries(
    Object.entries(values).filter(([key, value]) => value && !local.has(key)),
  )
}
