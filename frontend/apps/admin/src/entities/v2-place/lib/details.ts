/** 표시용 정보(`v2_places.details`)에서 뜻이 정해진 칸과 그 나머지. */
export interface PlaceDetailsParts {
  area: string
  menu: string[]
  breakTime: string
  rest: Record<string, unknown>
}

/**
 * JSON 한 덩어리를 칸으로 나눈다. 모양이 예상과 다른 값(글자가 아닌 `area` 등)은
 * 버리지 않고 `rest` 에 그대로 둔다 — 고치고 저장해도 사라지지 않게.
 */
export function splitDetails(details: unknown): PlaceDetailsParts {
  const rest = { ...((details ?? {}) as Record<string, unknown>) }
  const parts: PlaceDetailsParts = { area: '', menu: [], breakTime: '', rest }

  for (const key of ['area', 'breakTime'] as const) {
    const value = rest[key]
    if (typeof value !== 'string') continue
    parts[key] = value
    delete rest[key]
  }
  const menu = rest.menu
  if (Array.isArray(menu) && menu.every((item): item is string => typeof item === 'string')) {
    parts.menu = menu
    delete rest.menu
  }
  return parts
}

/** 나눈 칸을 다시 한 덩어리로. 전부 비었으면 `null` 이다. */
export function mergeDetails(parts: PlaceDetailsParts): Record<string, unknown> | null {
  const merged: Record<string, unknown> = { ...parts.rest }
  if (parts.area) merged.area = parts.area
  if (parts.menu.length) merged.menu = parts.menu
  if (parts.breakTime) merged.breakTime = parts.breakTime
  return Object.keys(merged).length ? merged : null
}
