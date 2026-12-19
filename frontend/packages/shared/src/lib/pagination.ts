/**
 * 페이지 매김 계산 — 부수효과가 없는 순수 함수만 둔다(`rules/20`).
 * 쿼리 파라미터 동기화는 `usePaginationQuery`, 그리기는 `Pagination` 이 맡는다.
 */

/** 페이지 번호, 또는 번호가 접힌 자리. */
export type PageItem = number | 'ellipsis'

/** 전체 개수와 쪽당 개수로 전체 페이지 수를 센다. 항목이 없어도 최소 1쪽이다. */
export function getTotalPages(total: number, pageSize: number): number {
  if (!Number.isFinite(total) || !Number.isFinite(pageSize) || pageSize <= 0) return 1
  return Math.max(1, Math.ceil(Math.max(0, total) / pageSize))
}

/**
 * 페이지 번호를 1..totalPages 안으로 가둔다. 주소창의 `?page=` 는 사용자가 아무 값이나
 * 넣을 수 있는 입력이라(`rules/80`), 읽는 쪽에서 반드시 이 함수를 거친다.
 */
export function clampPage(page: number, totalPages: number): number {
  const last = Math.max(1, Math.trunc(totalPages) || 1)
  if (!Number.isFinite(page)) return 1
  return Math.min(Math.max(Math.trunc(page), 1), last)
}

/**
 * 버튼으로 그릴 목록을 만든다 — 첫 쪽과 끝 쪽은 항상 보이고, 현재 쪽 좌우로
 * `siblingCount` 개가 붙으며, 사이가 벌어지면 `'ellipsis'` 로 접는다.
 *
 * 접어 봤자 한 쪽만 숨겨지는 자리에는 생략 기호 대신 그 번호를 그대로 보여 준다 —
 * `1 … 3 4 5` 처럼 `…` 가 2 하나만 가리면 칸만 차지하고 얻는 게 없다.
 */
export function getPageRange(page: number, totalPages: number, siblingCount = 1): PageItem[] {
  const last = Math.max(1, Math.trunc(totalPages) || 1)
  if (last <= 1) return [1]

  const current = clampPage(page, last)
  const siblings = Math.max(0, Math.trunc(siblingCount))

  // 접지 않아도 다 들어가는 길이면 그대로 보여 준다. 칸 수는 첫 쪽 + 끝 쪽 + 현재 쪽 +
  // 양옆 siblings + 생략 기호 자리 둘이다.
  const maxVisible = siblings * 2 + 5
  if (last <= maxVisible) return Array.from({ length: last }, (_, index) => index + 1)

  const start = Math.max(2, current - siblings)
  const end = Math.min(last - 1, current + siblings)

  const items: PageItem[] = [1]

  if (start > 2) items.push(start === 3 ? 2 : 'ellipsis')
  for (let p = start; p <= end; p += 1) items.push(p)
  if (end < last - 1) items.push(end === last - 2 ? last - 1 : 'ellipsis')

  items.push(last)
  return items
}
