/** 배열에서 한 칸을 옮긴 새 배열. 범위를 벗어나면 그대로 돌려준다. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) {
    return [...list]
  }
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item as T)
  return next
}

export interface OrderSlot {
  /** 카드에 나가는가 — 최대 개수를 넘으면 false */
  shown: boolean
  /** 카드에서 몇 번째인가 (1부터). 안 나가면 null */
  position: number | null
  /** 몇 번째 카드 장인가 (1부터). 안 나가면 null */
  cardPage: number | null
}

/**
 * 저장 전에 바뀐 순서가 카드에 어떻게 나갈지 미리 계산한다. 서버(`GET /order`)와
 * 같은 규칙이다: 앞에서부터 `cardLimit` 개만 나가고, 한 장에 `pageSize` 줄씩 들어간다.
 */
export function slotAt(index: number, cardLimit: number, pageSize: number): OrderSlot {
  if (index >= cardLimit) return { shown: false, position: null, cardPage: null }
  const position = index + 1
  return { shown: true, position, cardPage: Math.ceil(position / Math.max(1, pageSize)) }
}

/** 두 id 배열이 같은 순서인가 — 저장할 변경이 있는지 판단한다. */
export function isSameOrder(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index])
}
