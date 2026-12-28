import { describe, expect, it } from 'vitest'

import { clampPage, getPageRange, getTotalPages } from './pagination'

describe('getTotalPages', () => {
  it('나머지가 있으면 한 쪽을 더 센다', () => {
    expect(getTotalPages(25, 10)).toBe(3)
    expect(getTotalPages(30, 10)).toBe(3)
  })

  // 목록이 비어도 "1 / 1" 로 보여야 한다 — 0쪽은 화면에서 표현할 수 없다.
  it('항목이 없어도 최소 1쪽이다', () => {
    expect(getTotalPages(0, 10)).toBe(1)
  })

  it('쪽당 개수가 이상하면 1쪽으로 떨어진다', () => {
    expect(getTotalPages(100, 0)).toBe(1)
    expect(getTotalPages(100, -5)).toBe(1)
    expect(getTotalPages(Number.NaN, 10)).toBe(1)
  })
})

describe('clampPage', () => {
  it('범위를 벗어나면 끝으로 당긴다', () => {
    expect(clampPage(0, 5)).toBe(1)
    expect(clampPage(-3, 5)).toBe(1)
    expect(clampPage(99, 5)).toBe(5)
  })

  // 주소창은 사용자가 아무 값이나 넣을 수 있는 입력이다.
  it('숫자가 아니면 1쪽이다', () => {
    expect(clampPage(Number.NaN, 5)).toBe(1)
    expect(clampPage(Number.POSITIVE_INFINITY, 5)).toBe(1)
  })

  it('소수점은 버린다', () => {
    expect(clampPage(2.9, 5)).toBe(2)
  })
})

describe('getPageRange', () => {
  it('짧으면 전부 그대로 보여 준다', () => {
    expect(getPageRange(1, 5)).toEqual([1, 2, 3, 4, 5])
  })

  it('생략 없이 다 들어가는 경계까지는 그대로 보여 준다', () => {
    // siblingCount 1 → 최대 7칸. 7쪽까지는 접지 않는다.
    expect(getPageRange(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(getPageRange(4, 8)).toEqual([1, 2, 3, 4, 5, 'ellipsis', 8])
  })

  it('한 쪽뿐이면 1만 준다', () => {
    expect(getPageRange(1, 1)).toEqual([1])
    expect(getPageRange(1, 0)).toEqual([1])
  })

  it('가운데 있으면 양쪽을 접는다', () => {
    expect(getPageRange(5, 10)).toEqual([1, 'ellipsis', 4, 5, 6, 'ellipsis', 10])
  })

  it('앞쪽에 있으면 뒤만 접는다', () => {
    expect(getPageRange(1, 10)).toEqual([1, 2, 'ellipsis', 10])
  })

  it('뒤쪽에 있으면 앞만 접는다', () => {
    expect(getPageRange(10, 10)).toEqual([1, 'ellipsis', 9, 10])
  })

  // `…` 가 한 쪽만 가리면 칸만 차지하고 얻는 게 없다.
  it('한 쪽만 숨겨질 자리에는 생략 기호 대신 번호를 쓴다', () => {
    expect(getPageRange(4, 10)).toEqual([1, 2, 3, 4, 5, 'ellipsis', 10])
    expect(getPageRange(7, 10)).toEqual([1, 'ellipsis', 6, 7, 8, 9, 10])
  })

  it('siblingCount 를 늘리면 양옆이 넓어진다', () => {
    expect(getPageRange(5, 20, 2)).toEqual([1, 2, 3, 4, 5, 6, 7, 'ellipsis', 20])
  })

  it('범위를 벗어난 현재 쪽도 끝으로 당겨 계산한다', () => {
    expect(getPageRange(99, 10)).toEqual([1, 'ellipsis', 9, 10])
  })
})
