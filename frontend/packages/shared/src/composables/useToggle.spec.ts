import { describe, expect, it } from 'vitest'

import { useToggle } from './useToggle'

describe('useToggle', () => {
  it('defaults to false and flips', () => {
    const { state, toggle } = useToggle()
    expect(state.value).toBe(false)
    toggle()
    expect(state.value).toBe(true)
  })

  it('honours an initial value', () => {
    expect(useToggle(true).state.value).toBe(true)
  })

  it('sets an explicit value when passed', () => {
    const { state, toggle } = useToggle()
    toggle(true)
    expect(state.value).toBe(true)
    toggle(true)
    expect(state.value).toBe(true)
  })

  it('setTrue / setFalse', () => {
    const { state, setTrue, setFalse } = useToggle()
    setTrue()
    expect(state.value).toBe(true)
    setFalse()
    expect(state.value).toBe(false)
  })
})
