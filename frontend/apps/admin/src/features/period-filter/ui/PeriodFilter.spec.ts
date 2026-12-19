import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { usePeriodStore } from '../model/usePeriodStore'

import PeriodFilter from './PeriodFilter.vue'

describe('PeriodFilter', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('marks the active preset with aria-pressed', async () => {
    const wrapper = mount(PeriodFilter)
    const buttons = wrapper.findAll('button')
    expect(buttons.map((b) => b.text())).toEqual(['오늘', '7일', '14일', '30일'])
    expect(buttons[1]!.attributes('aria-pressed')).toBe('true')

    await buttons[3]!.trigger('click')
    expect(buttons[3]!.attributes('aria-pressed')).toBe('true')
    expect(buttons[1]!.attributes('aria-pressed')).toBe('false')
  })

  it('selects only today for the today preset', async () => {
    const wrapper = mount(PeriodFilter)
    const period = usePeriodStore()
    await wrapper.findAll('button')[0]!.trigger('click')
    expect(period.preset).toBe(1)
    expect(period.from).toBe(period.to)
  })

  it('labels both date inputs', () => {
    const wrapper = mount(PeriodFilter)
    for (const input of wrapper.findAll('input[type="date"]')) {
      expect(wrapper.find(`label[for="${input.attributes('id')}"]`).exists()).toBe(true)
    }
  })

  it('switches to a custom range and swaps reversed dates', async () => {
    const wrapper = mount(PeriodFilter)
    const period = usePeriodStore()
    await wrapper.findAll('input')[0]!.setValue('2099-01-01')
    expect(period.preset).toBeNull()
    expect(period.to).toBe('2099-01-01')
    expect(period.from <= period.to).toBe(true)
  })
})
