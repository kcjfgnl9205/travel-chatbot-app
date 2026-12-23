import { describe, expect, it } from 'vitest'

import { formatResourceCell } from './formatCell'

describe('formatResourceCell', () => {
  const row = {
    name: '강릉',
    aliases: ['강능'],
    empty: [],
    parentId: null,
    createdAt: '2026-12-23T01:00:00Z',
  }

  it('없는 값은 가로줄로 보인다', () => {
    expect(formatResourceCell({ key: 'parentId', label: '상위' }, row)).toBe('—')
    expect(formatResourceCell({ key: 'nope', label: '없음' }, row)).toBe('—')
  })

  it('빈 배열도 가로줄로 보인다 — "[]" 가 보이면 안 된다', () => {
    expect(formatResourceCell({ key: 'empty', label: '없음', format: 'list' }, row)).toBe('—')
  })

  it('배열은 쉼표로 잇는다', () => {
    expect(formatResourceCell({ key: 'aliases', label: '별칭', format: 'list' }, row)).toBe('강능')
  })

  it('이름표가 있으면 코드 대신 그 이름을 보여 준다', () => {
    const column = { key: 'name', label: '단계', labels: { 강릉: '도시' } }
    expect(formatResourceCell(column, row)).toBe('도시')
  })

  it('이름표에 없는 값은 그대로 보여 준다 — 서버가 값을 늘려도 칸이 비지 않는다', () => {
    const column = { key: 'name', label: '단계', labels: { OTHER: '그 밖' } }
    expect(formatResourceCell(column, row)).toBe('강릉')
  })
})
