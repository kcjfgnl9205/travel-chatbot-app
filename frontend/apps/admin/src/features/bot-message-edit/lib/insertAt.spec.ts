import { describe, expect, it } from 'vitest'

import { insertAt } from './insertAt'

describe('insertAt', () => {
  it('커서 자리에 넣고 커서를 넣은 글 뒤로 옮긴다', () => {
    expect(insertAt('찾고 있어요', '{대상을} ', { start: 0, end: 0 })).toEqual({
      text: '{대상을} 찾고 있어요',
      caret: 6,
    })
  })

  it('선택 영역은 넣은 글로 바뀐다', () => {
    expect(insertAt('오사카 호텔을 찾아요', '{대상을}', { start: 0, end: 7 })).toEqual({
      text: '{대상을} 찾아요',
      caret: 5,
    })
  })

  it('끝에 덧붙일 수 있다', () => {
    expect(insertAt('안녕', '{멘션}', { start: 2, end: 2 }).text).toBe('안녕{멘션}')
  })
})
