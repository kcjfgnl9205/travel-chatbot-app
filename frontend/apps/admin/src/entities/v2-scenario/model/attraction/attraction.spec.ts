import { describe, expect, it } from 'vitest'

import { ATTRACTION_SCENARIOS, SCENARIO_DOMAINS } from '@/entities/v2-scenario'

const cases = ATTRACTION_SCENARIOS.flatMap((group) => group.cases)
const lists = cases.flatMap((one) => one.reply.filter((bubble) => bubble.kind === 'listCard'))

describe('ATTRACTION_SCENARIOS', () => {
  it('모든 분야를 통틀어 id 가 겹치지 않는다 — 앵커로 쓴다', () => {
    const groups = SCENARIO_DOMAINS.flatMap((domain) => domain.groups)
    const ids = groups.flatMap((group) => [group.id, ...group.cases.map((one) => one.id)])
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('말풍선은 세 개까지고 멘션 카드로 끝난다', () => {
    for (const one of cases) {
      expect(one.reply.length, one.id).toBeLessThanOrEqual(3)
      expect(one.reply.at(-1)?.kind, one.id).toBe('mention')
    }
  })

  // 서버 한도 — MAX_LIST_ITEMS, MAX_LIST_ITEM_TITLE, MAX_LIST_ITEM_DESC
  it('목록 카드가 다섯 줄, 줄마다 40자를 넘지 않는다', () => {
    expect(lists.length).toBeGreaterThan(0)
    for (const { items } of lists) {
      expect(items.length).toBeLessThanOrEqual(5)
      for (const item of items) {
        expect(item.title.length, item.title).toBeLessThanOrEqual(40)
        expect(item.description?.length ?? 0, item.title).toBeLessThanOrEqual(40)
      }
    }
  })

  // 서버는 해당하는 줄이 있을 때만 안내를 붙인다.
  it('"확인 필요" 인 곳이 있을 때만 그 안내가 붙는다', () => {
    for (const one of cases) {
      const card = one.reply.find((bubble) => bubble.kind === 'listCard')
      if (!card) continue
      const notice = one.reply.find((bubble) => bubble.kind === 'text')?.text ?? ''
      const { items } = card
      const has = (test: (item: (typeof items)[number]) => boolean) => items.some(test)
      expect(notice.includes('"확인 필요"'), one.id).toBe(
        has((item) => Boolean(item.description?.includes('확인 필요'))),
      )
    }
  })
})
