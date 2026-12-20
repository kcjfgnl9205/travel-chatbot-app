import { describe, expect, it } from 'vitest'

import { isSameOrder, moveItem, slotAt } from './order'

describe('moveItem', () => {
  it('moves an item up and down without touching the input', () => {
    const list = [1, 2, 3, 4]
    expect(moveItem(list, 2, 1)).toEqual([1, 3, 2, 4])
    expect(moveItem(list, 0, 3)).toEqual([2, 3, 4, 1])
    expect(list).toEqual([1, 2, 3, 4])
  })

  it('returns a copy unchanged when out of range', () => {
    expect(moveItem([1, 2], 0, -1)).toEqual([1, 2])
    expect(moveItem([1, 2], 1, 2)).toEqual([1, 2])
  })
})

describe('slotAt', () => {
  it('places items on cards of pageSize rows', () => {
    expect(slotAt(0, 10, 5)).toEqual({ shown: true, position: 1, cardPage: 1 })
    expect(slotAt(4, 10, 5)).toEqual({ shown: true, position: 5, cardPage: 1 })
    expect(slotAt(5, 10, 5)).toEqual({ shown: true, position: 6, cardPage: 2 })
  })

  it('hides items past the card limit', () => {
    expect(slotAt(10, 10, 5)).toEqual({ shown: false, position: null, cardPage: null })
  })
})

describe('isSameOrder', () => {
  it('compares order, not just membership', () => {
    expect(isSameOrder([1, 2, 3], [1, 2, 3])).toBe(true)
    expect(isSameOrder([1, 2, 3], [1, 3, 2])).toBe(false)
    expect(isSameOrder([1, 2], [1, 2, 3])).toBe(false)
  })
})
