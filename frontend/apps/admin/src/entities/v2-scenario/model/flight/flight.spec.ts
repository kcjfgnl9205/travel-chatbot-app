import { describe, expect, it } from 'vitest'

import { FLIGHT_SCENARIOS } from '@/entities/v2-scenario'

const cases = FLIGHT_SCENARIOS.flatMap((group) => group.cases)

describe('FLIGHT_SCENARIOS', () => {
  it('id 가 겹치지 않는다 — 앵커로 쓴다', () => {
    const ids = [...FLIGHT_SCENARIOS.map((g) => g.id), ...cases.map((c) => c.id)]
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('모든 사례에 발화와 답이 있다', () => {
    for (const one of cases) {
      expect(one.utterance.length, one.id).toBeGreaterThan(0)
      expect(one.reply.length, one.id).toBeGreaterThan(0)
    }
  })

  // 카카오는 한 번에 말풍선 세 개까지다 (MAX_OUTPUTS).
  it('말풍선이 세 개를 넘지 않는다', () => {
    for (const one of cases) expect(one.reply.length, one.id).toBeLessThanOrEqual(3)
  })

  // 둘러보기 카드는 다섯 줄까지다 (MAX_LIST_ITEMS).
  it('목록 카드가 다섯 줄을 넘지 않는다', () => {
    const lists = cases.flatMap((one) => one.reply.filter((b) => b.kind === 'listCard'))
    expect(lists.length).toBeGreaterThan(0)
    for (const list of lists) expect(list.items.length).toBeLessThanOrEqual(5)
  })

  // 판매처가 셋이라 평소에는 잘리지 않는다 (MAX_TEXT_CARD_BUTTONS).
  it('카드 단추가 세 개를 넘지 않는다', () => {
    const cards = cases.flatMap((one) => one.reply.filter((b) => b.kind === 'textCard'))
    for (const card of cards) expect(card.buttons?.length ?? 0).toBeLessThanOrEqual(3)
  })

  // 넘으면 서버가 값을 떼고 이름만 단다 (MAX_BUTTON_LABEL).
  it('단추 글자가 14자를 넘지 않는다', () => {
    const buttons = cases
      .flatMap((one) => one.reply.filter((b) => b.kind === 'textCard'))
      .flatMap((card) => card.buttons ?? [])
    for (const button of buttons) expect(button.label.length, button.label).toBeLessThanOrEqual(14)
  })

  // 모든 답은 멘션 카드로 끝난다.
  it('멘션 카드가 마지막이다', () => {
    for (const one of cases) expect(one.reply.at(-1)?.kind, one.id).toBe('mention')
  })

  // 누르면 그 문장이 발화로 다시 들어온다 — 비어 있으면 목록이 쓸모없다.
  it('목록 줄마다 다시 들어갈 문장이 있다', () => {
    const items = cases
      .flatMap((one) => one.reply.filter((b) => b.kind === 'listCard'))
      .flatMap((list) => list.items)
    for (const item of items) expect(item.messageText, item.title).toBeTruthy()
  })
})
